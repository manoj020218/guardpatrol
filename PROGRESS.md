# Progress

**Current milestone:** M1 Foundation — code done in this repo; billing-platform side and VPS deploy pending
**Repo:** https://github.com/manoj020218/guardpatrol (branch `main`)
**Last completed (2026-12-12):**
- pnpm workspace: `packages/shared` (status, i18n en/hi, roles, subscription rules), `packages/ui` (approved kit components), kit builds from them
- `server/`: tenant isolation plugin, auth (password / guard PIN, rotating refresh), billing bridge (provision 90-day trial, subscription update), subscription gate, users API with plan limits, usage reporter — 27 tests pass
- `web/`: login, forced password change, role menus, overview, guards, team & clients, subscription page + banners — checked end to end in Chrome against a local API + MongoDB (trial, add guard, expired block, supervisor first login)

**Next action:** billing platform side of the bridge in `D:\IOT Device\Billing at IOT soft` (copy the FireGuard product wiring: signup → `/api/bridge/provision`, usage ingest, superadmin actions → `/api/bridge/subscription`). Then M2 (mobile app skeleton, face enrolment, duty check-in).
**Waiting on owner:** Hindi check (HINDI_STRINGS.md); go-ahead before any VPS deploy.

## How to run locally
- `pnpm install` at repo root
- API: `server/.env` from `.env.example` (MONGO_URI to a local MongoDB) → `pnpm --filter @jgp/server dev` (port 3030)
- Web: `pnpm --filter @jgp/web dev` → http://localhost:5175/app (proxies /api)
- Create an agency like billing does: `POST /api/bridge/provision` with header `X-Bridge-Secret`
- Tests: `pnpm test` (all packages); kit: `pnpm --filter @jgp/ui-kit build`
