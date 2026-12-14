# API

Base: `https://guardpatrol.iotsoft.in/api` · JSON in and out · every answer has `ok`. Errors:
`{ ok: false, code, message }` with the HTTP status (400 VALIDATION, 401, 402 SUBSCRIPTION_EXPIRED,
403, 404, 409, 429 on login). Times are ISO-8601 UTC; shift dates (`YYYY-MM-DD`) and report periods are site time (IST).

**Auth**: `POST /auth/login` → `accessToken` (15 min, `Authorization: Bearer …`) + `refreshToken` (30 days,
rotated by `POST /auth/refresh`; reusing an old one ends every session). Guards log in with phone + PIN and a
`deviceUid`; afterwards every `/mobile` call needs `X-Device-Uid` of the bound phone. Long-poll watchers
(SOS alarm, wake alarm) use their own `X-Watch-Token`. Every record belongs to one agency (tenant); a user of
agency A gets 404 for anything of agency B. Supervisors and clients see only the sites assigned to them.

Roles → permissions: `packages/shared/src/roles.ts`. Admin = all except `duty.perform`; supervisor =
sites/guards/patrols/incidents/attendance view, attendance + incidents manage, reviews, reports, SOS;
client = sites, patrols, incidents, reports (view only, own sites, no guard phones / face data); guard = `duty.perform`.

| Area | Endpoints | Who |
|---|---|---|
| Auth | `POST /auth/login` · `/auth/refresh` · `/auth/logout` · `GET /auth/me` · `POST /auth/password` | all |
| Billing bridge | `POST /bridge/provision` · `/bridge/subscription` (header `X-Bridge-Secret`) | billing platform only |
| Subscription | `GET /subscription` | all staff |
| Agency | `GET/PATCH /tenant` (name, branding, security + SOS + wake settings, default emergency numbers) | admin |
| Brand | `GET /brand` (name, logo, colour, contact line for the header) | all |
| Users | `GET/POST /users` · `PATCH /users/:id` · `GET/POST /users/:id/face` (approve / redo) · `POST /users/:id/device/release` · `GET /users/import-template.xlsx` · `POST /users/import` | admin |
| Sites | `GET /sites` · `POST /sites` · `PATCH /sites/:id` | view: staff + client · change: admin |
| Shifts / holidays | `GET/POST /shifts` · `PATCH/DELETE /shifts/:id` · `GET/POST /holidays` · `DELETE /holidays/:id` | admin (view: staff) |
| Checkpoints | `GET/POST /checkpoints` · `PATCH/DELETE /checkpoints/:id` · `POST /checkpoints/:id/replace` · `/revoke` (QR token only to admin) | admin |
| Routes | `GET/POST /routes` · `PATCH/DELETE /routes/:id` · `POST /routes/preview` | admin (view: staff + client) |
| Rounds | `GET /rounds` · `GET /rounds/:id` · `GET /rounds/scans` | staff + client |
| Alerts | `GET /alerts` · `POST /alerts/:id/ack` | staff |
| Dashboard | `GET /dashboard` (KPIs, patrols, alerts, sites, incidents, months) | staff + client |
| Attendance | `GET /attendance` · `/roster` · `/month` · `/guard-day` · `/export.xlsx` · `/export-edgefolio.txt` · `POST /attendance/manual` · `POST /attendance/:id/wake` | admin, supervisor |
| Corrections | `GET/POST /corrections` · `POST /corrections/:id/decide` | admin, supervisor |
| Incidents | `GET /incidents` · `GET /incidents/:id` · `GET /incidents/:id/media/:n` · `PATCH /incidents/:id` | view: staff + client · change: admin, supervisor |
| SOS | `GET /sos` · `POST /sos/:id/ack` · `/resolve` · `GET /sos/live` · `POST/DELETE /sos/watch` · `GET /sos/wait` (watch token) | admin, supervisor |
| Handovers | `GET /handovers` | admin, supervisor |
| Review queue | `GET /reviews` · `GET /reviews/count` · `POST /reviews/:id/decide` (new-phone requests: admin only) | admin, supervisor |
| Reports | `GET /reports` · `GET /reports/:key?from&to&siteId&format=json\|csv\|xlsx\|pdf` (max 92 days) | admin, supervisor, client (client reports only) |
| Report emails | `GET/POST /report-schedules` · `PATCH/DELETE /report-schedules/:id` · `POST /report-schedules/:id/send` | admin |
| Guard phone | `GET /mobile/bootstrap` · `POST /mobile/face/enrol` · `GET /mobile/face/template` · `POST /mobile/duty/checkin` · `/checkout` · `GET /mobile/duty/history` · `GET/POST /mobile/corrections` · `GET /mobile/patrol` · `POST /mobile/scans` · `POST /mobile/scans/:clientId/face` · `GET/POST /mobile/incidents` · `POST /mobile/incidents/:id/media` · `POST /mobile/sos` · `GET /mobile/sos/:id` · `POST /mobile/sos/:id/location` · `/safe` · `POST /mobile/duty/watch` · `GET/POST /mobile/handover` · `POST /mobile/handover/:id/seen` | guard on the bound phone |
| Duty watch | `GET /duty-watch/wait` · `POST /duty-watch/awake` · `/shutdown` (watch token) | guard phone service |
| Health | `GET /health` | anyone |

Phone uploads are idempotent: every scan, duty punch, incident and SOS carries a `clientId` / `clientEventId`
made on the phone; sending it again returns the first answer (`duplicate: true`) and stores nothing new.
Offline events send the phone time plus `elapsed` (monotonic clock) and the headers `X-Client-Time` /
`X-Client-Elapsed`, so the server can place them correctly even when the phone clock was changed.

Request bodies are validated with zod schemas in each route file (`server/src/routes/*.routes.ts`) — those are the
exact field lists; tests in `server/tests` show working calls for every endpoint.
