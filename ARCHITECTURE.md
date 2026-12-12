# Architecture — Jenix Guard Patrol

Plan and order of work: `PROJECT_PLAN.md`. Requirements: `PROJECT_SPEC.md`.

## 1. Components

```
Android app (Capacitor 7, React)          Web app (React, Vite)            Marketing (static)
 guard + supervisor screens                agency admin / supervisor /       index.html + /demo/
 plugins: face-liveness, location,         client; demo mode = in-browser    (web app in demo mode)
 push, device-health, lifecycle,           simulator
 alarm service, mlkit barcode
        │ HTTPS JSON + FCM push                   │ HTTPS JSON + Socket.IO
        └──────────────────────┬──────────────────┘
                     API server (Node 20, Express, TS)
                     Mongoose · zod · JWT · Socket.IO · Agenda jobs (Mongo-backed)
                     PDF (headless Chrome) · Excel (exceljs) · media on disk (/var/lib/guardpatrol)
                               │                      ▲ bridge (X-Bridge-Secret)
                         MongoDB `guardpatrol`        │
                                              iotsoft.in billing platform
                                              (plans, invoices, UPI/Razorpay, signup, usage)
```

## 2. Key decisions

| # | Decision | Why |
|---|---|---|
| D1 | MongoDB, not PostgreSQL | Same stack/ops as FireGuard and billing; owner decision |
| D2 | Tenant isolation by a Mongoose plugin: every schema has `tenantId`; queries without it throw; compound indexes start with `tenantId` | Strict isolation without relying on each route |
| D3 | Schema changes through `migrate-mongo` scripts, never by hand on production | Brief §22 |
| D4 | Face matching **on the phone** (EdgeFolio): template downloaded encrypted for the guard's bound device; server stores AES-256-GCM encrypted template, key from env; never in normal API responses | Works offline, proven code |
| D5 | QR holds only an opaque random token; phone stores SHA-256 of tokens of its assigned site for offline checks; server is the final judge | Labels leak nothing; offline validation |
| D6 | Every event created on the phone gets a UUID (`clientEventId`); server upserts on `(tenantId, clientEventId)` | Idempotent sync, no duplicates |
| D7 | Server time is truth; phone sends both its clock and monotonic elapsed time; difference > 2 min → `TIME_CHANGED` | Clock tampering |
| D8 | Patrol instances are generated per shift by a job (Agenda), not computed on read | Missed detection, reports, overnight shifts |
| D9 | Times stored UTC, shown in the site timezone; a shift belongs to its start date | Overnight shifts |
| D10 | Billing via bridge exactly like FireGuard (provision, subscription state, daily usage) | One billing platform for all products |
| D11 | Expiry gate blocks only management writes; never SOS, attendance, scans, incidents, reads | Safety + brief §18 |
| D12 | Live QR via ML Kit barcode scanning plugin, camera only | No gallery = no screenshot scans |
| D13 | Supervisor SOS alarm uses the Nurse Call foreground alarm service | Rings when app closed |
| D14 | Demo mode = same web build with api/socket modules swapped by Vite (`--mode demo`) | FireGuard pattern; production has no demo code |

## 3. Collections (MongoDB)

All carry `tenantId` (except `tenants`, `plans_cache`) and `createdAt/updatedAt`.

| Collection | Main fields | Indexes |
|---|---|---|
| tenants | name, city, contact, createdVia, limits{guards,sites,admins,checkpoints}, features[], branding{logo,color,header,contact}, defaultEmergency[{label,number,onSos}], subscription{state,trialEndsAt,periodEnd,graceDays,limits,features}, billingClientId, settings{faceThreshold,randomFaceRate,offlineLoginHours,escalation} | billingClientId uniq |
| users | role(agency_admin\|supervisor\|client\|guard), name, phone, email, passwordHash/pinHash, siteIds[], clientId?, status | (tenantId,phone) uniq, (tenantId,email) uniq |
| clients | name, contacts, logo | |
| sites | clientId, name, address, location{lat,lng}, geofenceM, cpRadiusM, minAccuracyM, timezone, emergency[{label,number,onSos}] (max 4 onSos; copied from tenant defaults on create) | (tenantId,clientId) |
| guards | userId, empId, siteId, shiftId, faceState(none\|pending\|enrolled), deviceId? | (tenantId,empId) uniq |
| faceTemplates | guardId, enc(template), version, approvedBy, approvedAt | guardId uniq — excluded from default projections |
| devices | userId, deviceUid, model, boundAt, revokedAt?, fcmToken | (tenantId,deviceUid) |
| shifts | siteId, name, start, end, days, crossesMidnight | |
| shiftAssignments | guardId, shiftId, from, to | |
| attendance | guardId, siteId, shiftDate, in{at,gps,face,method}, out{…}, status, lateMin, otMin, offline | (tenantId,guardId,shiftDate) uniq |
| checkpoints | siteId, code, name, location, radiusM, critical, indoor, tokenHash, tokenVersion, revokedAt? | (tenantId,code) uniq, tokenHash uniq |
| routes | siteId, name, order(fixed\|any), items[{checkpointId,mandatory}] | |
| schedules | routeId, window, every/customTimes, graceMin, minMax, randomExtra, randomFaceRate, assignees | |
| patrols | scheduleId, routeId, siteId, guardId, shiftDate, plannedStart/End, status, done/total | (tenantId,siteId,plannedStart) |
| checkpointEvents | clientEventId, patrolId, checkpointId, guardId, scannedAt(server/phone), gps{lat,lng,acc}, distanceM, result, reasons[], offline, photoId? | (tenantId,clientEventId) uniq, (tenantId,patrolId) |
| reviews | eventRef, reasons[], status, decidedBy, note | |
| incidents | clientEventId, siteId, guardId, category, severity, gps, media[], status, history[] | |
| sosEvents | clientEventId, guardId, gps, states[], escalationLevel, ackBy, resolvedNote | |
| notifications | to, kind, ref, channel, sentAt, ackAt | |
| escalationRules | kind, steps[{afterSec,role/userIds,channel}] | |
| handovers | fromGuard, toGuard, siteId, notes, checklist, at | |
| auditLogs | actor, action, target, ip, reason? | (tenantId,createdAt) |
| syncBatches | deviceId, received, accepted, duplicates | |

Plans, invoices, payments live in the **billing platform**, not here (tenant keeps a cached copy of limits/features).

## 4. API outline (`/api`)

- `auth/*` login (password or phone+PIN), refresh, logout, otp/verify, device/bind
- `subscription` (GET), `bridge/provision` (bridge secret)
- `sites`, `clients`, `checkpoints` (+ `/:id/replace`, `/:id/revoke`, `/labels.pdf`), `routes`, `schedules`
- `guards` (+ import, face/enrol, face/approve), `devices`, `shifts`, `attendance` (+ corrections, export.xlsx)
- `mobile/bootstrap` (assigned site, checkpoints + token hashes, rounds, face template blob, site emergency numbers for offline SOS calls)
- `mobile/sync` (batch of events: check-in/out, scans, incidents, handover; idempotent)
- `sos` (create — also accepted outside sync, fast path), `sos/:id/ack`, `sos/:id/resolve`
- `incidents`, `reviews`, `patrols`, `dashboard/live`, `reports/:type` (pdf|xlsx|csv), `audit`
- Socket.IO rooms: `tenant:<id>`, `site:<id>`, `user:<id>` for live dashboard and SOS

Errors: `{ ok: false, code, message, errors? }` (FireGuard shape); `SUBSCRIPTION_EXPIRED` → 402, `PLAN_LIMIT` → 403.

## 4a. Implementation notes (M1)

- Tenant context: `runWithTenant(tid, fn)` / `runUnscoped(fn)` await the result **inside** the context (Mongoose queries are lazy). `authenticate` continues the request inside the user's tenant.
- Email and phone are unique across the whole platform (they are login names); phones stored as last 10 digits.
- Refresh tokens: random, stored as SHA-256, rotated on every refresh; re-use of a rotated token revokes all the user's sessions.
- The subscription gate is mounted only on management routers; SOS / duty / scan / incident routers must never mount it.
- Bridge: `POST /api/bridge/provision`, `POST /api/bridge/subscription` (by `billingClientId`); outbound daily `POST {BILLING_BASE}/api/guardpatrol/usage`.
- Tests: vitest + supertest + mongodb-memory-server (MongoDB 7.0.24 binary, cached on the dev PC).
- Server build: tsup bundles `@jgp/shared` (TS source) into `dist/server.js`.

## 5. Mobile app structure

`mobile/src`: `screens/guard/*`, `screens/supervisor/*` (from ui-kit), `lib/api.ts`, `lib/offlineStore.ts`
(encrypted SQLite via @capacitor-community/sqlite + key in Android Keystore), `lib/sync.ts`,
`lib/face.ts` (cap-face-liveness wrapper), `lib/scan.ts` (ML Kit), `lib/geo.ts` (accuracy, distance, mock flag),
`lib/sos.ts`, `i18n` from `packages/shared`.
Kotlin: alarm foreground service (from Nurse Call), mock-location check, boot receiver.
Location only sampled at check-in, scans, incidents, SOS (live tracking off by default — battery + privacy).
