# Install and run locally

Needs: Node 20+, pnpm 9, MongoDB 7 (or let the tests start their own), Android Studio (for the guard app).

```bash
pnpm install
cp server/.env.example server/.env      # fill in: MONGO_URI, JWT_SECRET (32+ chars), BRIDGE_SECRET (24+), FACE_KEY (openssl rand -base64 32)
pnpm --filter server dev                # API on http://127.0.0.1:3030
pnpm --filter web dev                   # web app (agency admin, supervisor, client)
pnpm --filter mobile dev                # guard / supervisor app in the browser
pnpm --filter ui-kit dev                # approved UI kit
```

Database "migrations": MongoDB collections and indexes are created from the Mongoose models when the API
starts (`Model.init()`); there are no schema migration files. A new agency comes only from the billing
platform (`POST /api/bridge/provision`) — for a local agency call it with the bridge secret, or run the tests.

## Tests

```bash
pnpm --filter @jgp/shared test          # rules: shifts, patrol planner, fraud, geo, face
pnpm --filter server test               # API: every milestone + tenant isolation (starts its own MongoDB 7)
pnpm -r build                           # everything builds
```

Load test (design target, ~6 min, needs ~3 GB free RAM): `pnpm --filter server build && cd server && npx tsx load/loadtest.ts` → `server/load/RESULTS.md`.

## Guard app on a phone (USB)

```bash
pnpm --filter mobile build && cd mobile && npx cap sync android
adb reverse tcp:3030 tcp:3030           # phone reaches the local API (Windows firewall blocks LAN)
cd android && ./gradlew installDebug
```
Stop the mobile Vite dev server before Gradle (its watcher locks build folders).
Builds made with `vite build` (production mode) use `mobile/.env.production` → https://guardpatrol.iotsoft.in/api.
Signed Play build: see `BUILD_ANDROID.md`.
