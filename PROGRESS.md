# Progress

**Current milestone:** M2 Guards and attendance (M1 done except VPS deploy, which waits for owner go-ahead)
**Repo:** https://github.com/manoj020218/guardpatrol (branch `main`)
**Last completed (2026-12-12):**
- pnpm workspace: `packages/shared` (status, i18n en/hi, roles, subscription rules), `packages/ui` (approved kit components), kit builds from them
- `server/`: tenant isolation plugin, auth (password / guard PIN, rotating refresh), billing bridge (provision 90-day trial, subscription update), subscription gate, users API with plan limits, usage reporter — 27 tests pass
- `web/`: login, forced password change, role menus, overview, guards, team & clients, subscription page + banners — checked end to end in Chrome against a local API + MongoDB (trial, add guard, expired block, supervisor first login)

- Billing platform (`D:\IOT Device\Billing at IOT soft`, branch `feature/guardpatrol-bridge`): `/api/guardpatrol/signup`, `/api/guardpatrol/usage`, `/superadmin/guardpatrol/*` — tested, plus a live run against this API (signup → agency created, extend / suspend / unsuspend / activate reach the agency)

- M2 API (commit 2aae317): sites + emergency numbers, agency settings, one phone per guard, face enrolment + approval (AES-GCM), duty check-in/out with GPS + face rules and offline flags, supervisor manual check-in — 38 server tests pass

- M2 web screens: Sites, Guards face approval / allow new phone / site, Team sites, Settings, Attendance — checked in Chrome with a simulated guard phone (enrol → approve → check-in refused at 810 m, accepted at the site → manual check-out)

**Next action:** the mobile app skeleton (Capacitor 7: login + phone id, bootstrap, face enrol, check-in/out, offline queue), then shifts + attendance rules + payroll Excel.
**Waiting on owner:** Hindi check (HINDI_STRINGS.md); paid-plan limits; merge of the billing branch; go-ahead before any VPS deploy.

## How to run locally
- `pnpm install` at repo root
- API: `server/.env` from `.env.example` (MONGO_URI to a local MongoDB) → `pnpm --filter @jgp/server dev` (port 3030)
- Web: `pnpm --filter @jgp/web dev` → http://localhost:5175/app (proxies /api)
- Create an agency like billing does: `POST /api/bridge/provision` with header `X-Bridge-Secret`
- Tests: `pnpm test` (all packages); kit: `pnpm --filter @jgp/ui-kit build`
