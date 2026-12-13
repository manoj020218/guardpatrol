# Jenix Guard Patrol — Development Plan

**Product:** Jenix Guard Patrol · by IOTSoft.in · multi-tenant SaaS
**Date:** 12 Dec 2026 · **Status:** UI kit v0.1 **approved by client** (12 Dec 2026) → M1 next
**Tagline:** Every Guard. Every Round. Every Checkpoint. Verified.

The source brief is `Guard Patrolling system.txt` (requirements). This file says **how and in what
order** we build it. The other files: `PROJECT_SPEC.md` (acceptance criteria), `ARCHITECTURE.md`
(tech, data, APIs), `TASKS.md` (checklist), `PROGRESS.md`, `TEST_STATUS.md`, `AGENTS.md`.

---

## 1. Decisions already made (by owner)

| Topic | Decision | Note |
|---|---|---|
| Mobile app | **Capacitor 7 + React + TS** (one Android APK for guard + supervisor) | Brief said React Native; overridden to reuse EdgeFolio plugins |
| Backend | **Node + Express + TS + MongoDB (Mongoose)** | Brief said PostgreSQL; overridden to match FireGuard + billing platform |
| Web | React + Vite + Tailwind, built from the approved **ui-kit** components | Agency admin, supervisor web, client, super admin |
| Brand | Navy `#16233F` + amber `#F5A623`; green / amber / red / blue / purple only for status | See ui-kit Components page |
| Languages | English + Hindi (guard app); web English first | |
| Subscription | **Same as FireGuard**: iotsoft.in billing platform, bridge provisioning, **90-day free trial**, 15-day grace | Prices never hard-coded |
| Marketing | Product page + **live demo** like fireguard.iotsoft.in (`/demo/` = real app in demo mode) | §6 |
| UI rule | What the client approves in the ui-kit is what gets coded — same components, same screens | Kit v0.1 approved 12 Dec 2026 |
| Hosting | `guardpatrol.iotsoft.in` (marketing, /demo, /app, /api) | Approved |
| Play id | `in.iotsoft.guardpatrol` | Approved |
| Trial limits | 90 days · 10 guards · 2 sites | Approved |
| SOS backup alert | **WhatsApp** (billing `whatsapp-service`) when push SOS not acknowledged | Approved |
| Hindi | Claude writes, owner checks (`HINDI_STRINGS.md`) | Approved 13 Dec 2026 |
| Emergency numbers | **No fixed 112** — numbers differ by state; agency admin sets defaults in Settings and per site in Sites & map (name, number, show on SOS). Up to 4 shown as call buttons on guard SOS screen | Approved |

## 2. What we reuse (do not rebuild)

| Need | Reuse from | How |
|---|---|---|
| Face enrol + liveness + match | **EdgeFolio** `@jenix/cap-face-liveness` (MobileFaceNet 192-d, 2 blinks or ≥5° head turn, live score bar) + `faceStore.ts`, cosine match in TS | Copy plugin into `Capacitor-Plugins` workspace link; same error codes |
| GPS, geofence, location permission | EMS `cap-location` (getCurrentLocation, accuracy, permissions) | Add mock-location flag (see §5 M4) |
| Offline queue + network state | EdgeFolio `mobile/src/lib/offlineQueue.ts`, `network.tsx` | Generalise to typed events with UUIDs |
| Push (FCM) | `cap-push`, `push.ts` | Topics per tenant / supervisor |
| SOS alarm that rings when app is closed | **Nurse Call** `NurseAlertService` (foreground service, USAGE_ALARM, Attend/Silence actions, BootReceiver) | Supervisor phone SOS alarm |
| Device id / health / lifecycle | `cap-device-health`, `cap-lifecycle`, `cap-core` | Device binding, battery, app restart |
| QR label generation + print sheets | **HotelQR-Lite / QRunlock** label printing | A4 sheet of 8 labels, PDF |
| Subscriptions, invoices, UPI / Razorpay, salesman commission | **iotsoft.in billing platform** (`Billing at IOT soft`) + FireGuard bridge pattern (`BILLING_WIRING_PLAN.md`) | New product id `guardpatrol` |
| Attendance rules, late/OT, payroll export | EdgeFolio `ATTENDANCE_RULES_PLAN.md`, `LEAVE_AND_LATE_PLAN.md`, payroll Excel format | Same column format for import |
| Marketing page + live demo build | FireGuard `PWA/marketing/` + `vite build --mode demo` swap pattern + `marketing.sh` deploy | §6 |
| Signing key pattern | `Jenix-Signing-Keys/` (as Nurse Call) | New key `guardpatrol` |

**New modules (not available anywhere yet):** live QR scanner (camera only, no gallery), patrol
scheduling engine (incl. overnight + random rounds), checkpoint validation + fraud scoring,
incident lifecycle, SOS escalation engine, report generator for this domain.

## 3. Repository layout (one git repo, pnpm workspace)

```
Guard Tour Patroling System/
  PROJECT_PLAN.md  PROJECT_SPEC.md  ARCHITECTURE.md  TASKS.md  PROGRESS.md  TEST_STATUS.md  AGENTS.md
  Guard Patrolling system.txt        (original brief, read-only)
  ui-kit/                            approval kit (kept as the living design reference)
  packages/
    shared/                          types, status + reason codes, zod schemas, i18n strings (en/hi)
    ui/                              components moved out of ui-kit (Button, StatusBadge, MapView, QrLabel…)
  server/                            Node + Express + TS + Mongoose API, jobs, reports
  web/                               React web app: agency admin, supervisor web, client, super admin pages
                                     + demo mode (in-browser simulator) → marketing/demo
  mobile/                            Capacitor 7 Android app (guard + supervisor) + Kotlin bits
  marketing/                         index.html, privacy, terms, data-deletion, user guide, demo/ (built)
  deploy/                            nginx conf, deploy scripts (no secrets in repo)
```

The ui-kit components move into `packages/ui` **unchanged** so web and mobile render exactly the
approved screens; the kit itself then imports from `packages/ui` so it can never drift.

## 4. Hosting (proposal — confirm before any server work)

| URL | What |
|---|---|
| `guardpatrol.iotsoft.in/` | Marketing page |
| `guardpatrol.iotsoft.in/demo/` | Live demo (no server, fake data) |
| `guardpatrol.iotsoft.in/app/` | Web app (admin / supervisor / client) |
| `guardpatrol.iotsoft.in/api/` | API (PM2, own port, own Mongo database `guardpatrol`) |
| `iotsoft.in/superadmin/guard-patrol` | Super admin (inside billing platform) |
| Play Store | `in.iotsoft.guardpatrol` (one APK, guard + supervisor) |

Same VPS as FireGuard / billing. Every deploy to the VPS is done or confirmed by the owner.

## 5. Milestones

Each milestone ends with its acceptance tests (PROJECT_SPEC.md) passing and results in
TEST_STATUS.md. Order follows the brief §24, with billing pulled into M1 so trial signup works
from the first demo to a real agency.

### M0 — Approval (done 12 Dec 2026)
- [x] UI kit: 19 guard + 4 supervisor + 11 admin + client + super admin + signup screens, flows, components
- [x] Client approved the kit
- [x] Owner confirmed domain, Play id, trial limits, WhatsApp fallback, editable emergency numbers
- [x] Owner checked Hindi text (`HINDI_STRINGS.md`) — approved 13 Dec 2026

### M1 — Foundation
- Monorepo, `packages/shared` + `packages/ui` from the kit, lint/tsc/test in CI script
- Server: Express app, config from env, Mongo connection, **tenant-scoping Mongoose plugin**
  (every query must carry `tenantId`; unscoped query throws), audit log, rate limits, zod validation
- Auth: users (agency admin, supervisor, client, guard), bcrypt, JWT access + refresh, device sessions,
  role → permission map, OTP hook for first login on a new phone
- Billing bridge (FireGuard copy): `POST /api/bridge/provision`, subscription state helper
  (trial 90 d → grace 15 d → expired), `GET /api/subscription`, write-blocking gate
  (never blocks SOS / check-in / scans / reading), daily usage reporter (active guards)
- Billing platform side: product `guardpatrol`, public signup `POST /api/guardpatrol/signup`,
  usage ingest, superadmin list / extend / activate / suspend
- Web: app shell, login, empty dashboards per role, subscription page + banners

### M2 — Guards and attendance
- Guard CRUD, Excel import, plan limit check, device binding
- Face enrolment (3 angles, liveness) → **admin approval** → encrypted template (AES-GCM, key in env;
  template never returned by normal APIs; no raw photos kept unless agency turns it on)
- Duty check-in / check-out: face + GPS inside site geofence, offline-capable, manual supervisor
  fallback (recorded as manual, never as face-verified)
- Shifts, shift assignment, overnight shifts (shift date = start date), late / early / OT rules,
  monthly grid, corrections workflow, payroll Excel (EdgeFolio format)

### M3 — Core patrol
- Sites (map, geofence radius, min GPS accuracy, timezone, **emergency numbers** entered by admin per site with agency defaults; ticked ones go to the phone for offline SOS calls)
- Checkpoints: code, radius, critical / indoor flags; **QR token = random opaque string**
  (`JGP1.<code>.<random>`), versioned; replace / revoke; label PDF (A4, 8 per page)
- Routes: fixed or any order, mandatory flags
- Schedule engine: shift window, every N min / custom times, grace, min/max duration, random extra
  rounds, generates patrol instances per shift (job), crosses midnight correctly
- Guard app: home, round list, **live QR scanner** (camera only), validation order
  (QR valid → GPS accuracy → radius → order / speed) with the 4 result screens of the kit
- Missed / late / partial detection job → alerts

### M4 — Reliability and fraud
- Offline store (encrypted SQLite) for checkpoint list + token hashes, events with client UUIDs,
  idempotent `/sync` (duplicates ignored), "offline-synced" marker kept in reports
- Fraud signals → reason codes (GPS_OUT_OF_RANGE, GPS_WEAK, MOCK_LOCATION, FAST_SCAN,
  IMPOSSIBLE_TRAVEL, WRONG_SITE_QR, REVOKED_QR, OUT_OF_SEQUENCE, TIME_CHANGED, NEW_DEVICE, FACE_FAILED)
  → supervisor review queue (signals, not verdicts; decision needs a note)
- Mock-location detection (Kotlin `Location.isMock` / `isFromMockProvider`), server time vs phone
  time check, device replacement flow
- Random face check during rounds (rate per agency)

### M5 — Security operations
- Incidents: categories, photos (compressed), voice note, severity, GPS; lifecycle
  open → acknowledged → investigating → resolved → closed; client notification option
- **SOS**: 3-second hold, honest delivery states, call buttons work offline, supervisor full-screen
  alarm (Nurse Call alarm service), escalation timers (2 min → agency admin, 5 min → client),
  WhatsApp fallback via billing `whatsapp-service` if push not acknowledged; call buttons use the site's admin-entered emergency numbers (cached on phone)
- Notifications + escalation rules per agency, duty handover (notes, checklist, next guard)

### M6 — Commercial dashboards
- Agency live dashboard, supervisor web, client portal (own sites only, no guard phone / face data)
- 15 reports (PDF via headless Chrome, Excel via exceljs, CSV), scheduled email to clients
- Branding: agency logo / name / report header colour; white-label option kept as Enterprise feature
- Super admin: plans editor (billing model, trial days, grace, limits, feature flags)

### M7 — Production readiness
- Full mandatory test list (spec §T), tenant-isolation test suite, load test to design target
  (100 agencies / 1,000 sites / 10,000 guards — design target, not a claim)
- Battery test (8-hour night shift), Android 10–15 permissions, app kill / restart / reboot
- Backups (mongodump daily + off-server copy) and a **tested restore**, install + deploy docs
- Signed AAB + Play listing, privacy notice for guards (location only on duty, face templates)

### M8 — Marketing page + live demo (can start after M3 for demo, finished after M6)
See §6.

## 6. Marketing page and live demo (same as FireGuard)

**Location:** `marketing/` → deployed to `guardpatrol.iotsoft.in/` (backup of the live page before
each upload, demo uploaded to `demo.new` then swapped — copy of `marketing.sh`).

**Page sections** (single static `index.html`, fast, mobile-first, brand colours):
1. Header — logo, Features · How it works · Industries · Pricing · FAQ · **Live demo** · Login
2. Hero — tagline, one-line value ("Face + GPS + QR proof on ordinary Android phones — no patrol
   hardware to buy"), buttons **Start free trial** and **▶ Try the live demo**, phone + dashboard picture
3. Problem → proof — fake rounds, buddy punching, missed checkpoints vs verified evidence
4. Features — face check-in, QR checkpoints you print, GPS radius, offline, SOS, incidents,
   attendance + payroll export, client portal, reports
5. How it works — 4 steps: add site → print QR labels → assign guards → watch live
6. Industries — factories, housing societies, hospitals, solar plants, warehouses, malls, banks
7. For agencies vs for clients — what each sees
8. Pricing — **"3 months completely free — no card"**, then per-guard plan quoted by IOTSoft
   (no prices on the page, same wording style as FireGuard)
9. FAQ — offline, basements, privacy of face data, phones supported, Hindi, data on expiry
10. Signup form → `iotsoft.in/api/guardpatrol/signup` → shows login + temp password
11. Footer — privacy, terms, data deletion (Play requirement), user guide PDF, contact, IOTSoft.in

**Live demo** (`/demo/`) — the **real web app** built with `vite build --mode demo`:
- API client and socket swapped for an in-browser simulator (`web/src/demo/`, FireGuard pattern);
  fictional agency "Shield Force Security Services", 4 sites, 8 guards; in-memory, resets on reload
- Left: agency dashboard. Right: **guard phone** (the real mobile screens in a phone frame, same
  components) — visitor can scan a checkpoint, report an incident, hold SOS and watch it arrive on
  the dashboard
- Presenter "Demo" button: SOS, missed round, suspicious scan, offline sync burst, auto-play
- Production build verified free of demo code (grep check in deploy script)

**Also:** 1-page product datasheet PDF and a guard user guide PDF (Hindi + English), rendered with
headless Chrome like FireGuard's.

## 7. Subscription rules (FireGuard pattern)

| State | When | What works |
|---|---|---|
| Trial | 90 days from signup, up to 10 guards / 2 sites (configurable) | Everything |
| Active | Invoice paid (UPI proof approved or Razorpay webhook) | Everything within plan limits |
| Grace | 15 days after trial/period end | Everything + red banner |
| Expired | After grace | **Blocked:** add/edit guards, sites, checkpoints, routes, schedules. **Always works:** SOS, check-in/out, scheduled patrols, incidents, all reports and exports. Nothing deleted |
| Suspended | Super admin action | Same as expired + login message |

Usage reported daily = active guards (billing unit "Guard", client label "Agency").

## 8. Open decisions (owner)

All answered (see §1); Hindi approved 13 Dec 2026.
