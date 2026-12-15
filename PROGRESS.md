# Progress

**Current milestone:** M4 Reliability and fraud — built, on-phone test pending. Trial server live: https://guardpatrol.iotsoft.in (site, /app, /api)
**Repo:** https://github.com/manoj020218/guardpatrol (branch `main`)
**Last completed (2026-12-12):**
- pnpm workspace: `packages/shared` (status, i18n en/hi, roles, subscription rules), `packages/ui` (approved kit components), kit builds from them
- `server/`: tenant isolation plugin, auth (password / guard PIN, rotating refresh), billing bridge (provision 90-day trial, subscription update), subscription gate, users API with plan limits, usage reporter — 27 tests pass
- `web/`: login, forced password change, role menus, overview, guards, team & clients, subscription page + banners — checked end to end in Chrome against a local API + MongoDB (trial, add guard, expired block, supervisor first login)

- Billing platform (`D:\IOT Device\Billing at IOT soft`, branch `feature/guardpatrol-bridge`): `/api/guardpatrol/signup`, `/api/guardpatrol/usage`, `/superadmin/guardpatrol/*` — tested, plus a live run against this API (signup → agency created, extend / suspend / unsuspend / activate reach the agency)

- M2 API (commit 2aae317): sites + emergency numbers, agency settings, one phone per guard, face enrolment + approval (AES-GCM), duty check-in/out with GPS + face rules and offline flags, supervisor manual check-in — 38 server tests pass

- M2 web screens: Sites, Guards face approval / allow new phone / site, Team sites, Settings, Attendance — checked in Chrome with a simulated guard phone (enrol → approve → check-in refused at 810 m, accepted at the site → manual check-out)

- Guard Android app (`mobile/`, Capacitor 7 + React, app id `in.iotsoft.guardpatrol`): login + phone binding, face enrol (EdgeFolio plugin forked to `@jgp/cap-face-liveness`: thumbnails, Hindi text, interpreter freed after each check, timeout bug fixed), duty start/end with GPS + face checked on the phone, offline queue, history, menu, emergency call, en/hi. New `@jgp/cap-guard` plugin: ANDROID_ID, one high-accuracy fix with mock flag, cheap GPS-on status. Built for low-end phones: old WebViews (Chrome 70+), ~100–140 MB RAM, GPS only on demand, no background location. Tested on a Redmi (owner) and an API 33 emulator.

- M2 finished (2026-12-13): shifts (night shifts count on the start day), guard shift, holidays, agency rules (late 10 min, early 15 min, OT after 8:30 h, half day below 4 h, all editable), monthly grid with marks + day panel, corrections (guard asks from the app History, supervisor asks or decides for own sites, admin applies at once, nobody decides their own), payroll Excel + EdgeFolio ALOG file, guards Excel import — 50 server + 24 shared tests pass

- M3 built (2026-12-14): checkpoints with opaque QR tokens (replace / revoke), A4 label PDF made in the browser (jsPDF, QRunlock approach), routes + schedule (every N min / custom times, overnight on the start date, random rounds hidden from guards), round job every minute (missed / partial / late + alerts), scan API (QR → GPS accuracy → radius → order / speed), web Checkpoints / Routes / Patrols, guard app round card + round list + native camera-only QR scanner (CameraX + ML Kit, torch, 60 s auto-close) + result screens 8a–8d — 31 shared + 55 server tests pass

- M5 incidents (2026-12-14): guard report from the app (kit 10/11: category, up to 3 camera photos compressed to ≤600 kB, voice note ≤60 s Opus, severity, GPS, short note), offline copy in IndexedDB + queue, "sent" only after the server has the report and every file; web Monitor → Incidents (kit A7 board, photos, voice, map, assign, severity, corrective action, lifecycle with history); clients see their own sites read-only; high / critical / fire / medical raise an alert — 59 server + 32 shared tests pass

- M5 SOS + handover (2026-12-14): guard holds SOS 3 s → sent at once (GPS follows), offline it is queued first and retried every 5 s, call buttons + "WhatsApp supervisor" from the guard's own WhatsApp; supervisors log in on the same app (password) and the phone becomes an SOS alarm — native foreground service on a long-poll (`/sos/wait`, watch key), alarm sound on the alarm stream, full-screen over lock screen, restarts after reboot; web dashboard rings full screen too; not acknowledged in 2 min → admins ring + WhatsApp (billing whatsapp-service, `WA_URL`), 5 min → client users if enabled in Settings; handover screen before check-out, next guard sees the note; Monitor → SOS and Handovers pages — 65 server tests pass


- Trial server (2026-12-14): marketing site, web app (/app) and API (pm2 `guardpatrol-api`, port 3030, own MongoDB user) on 154.61.69.200; redeploy with `D:\gpdeploy\site.sh` / `app.sh`; APK builds default to https://guardpatrol.iotsoft.in/api (`mobile/.env.production`)
- Wake-up alarm + phone-off watch (2026-12-14): guard phone rings at full volume when a round is pending with no scan or the supervisor presses Wake; switched-off / unreachable phone → alert + WhatsApp — 3 tests
- M4 (2026-12-14): review queue (web Suspicious activity, kit A8), phone clock check with monotonic clock, new-phone requests approved by admin, random face check (kit 9), offline scans revive closed rounds — 74 server + 37 shared tests pass
- M6 (2026-12-14): live dashboard (kit A1: on duty, patrol %, missed, flags, incidents, SOS, offline phones, patrols now / tonight, alerts, site map; refresh 15 s), client portal (kit C1: own sites, compliance by month, monthly PDF; no phones / face data), 15 reports on screen + PDF / Excel / CSV (kit A9), scheduled weekly / monthly report emails with PDF (needs `SMTP_URL`), branding (logo, name, contact line, report colour) in the web header and on reports; Hindi rows 207–227 approved — 81 server + 37 shared tests pass
- M7 (2026-12-14): §25 mandatory list mapped to tests (+3 tests for gaps; fixed: report / schedule with another agency's site id → 404), daily backups + restore drill on a fresh mongod (trial server), load test at design target on the dev PC (correct under load; 24–42 scans/s on this PC, limited by ~2.9 ms per DB call here), docs in docs/, Play upload key + signed AAB 0.1.0 — 84 server + 37 shared tests pass
- Play Store (2026-12-14): app "Guard Patrol - by Jenix" (tagline "Trust on every round"), PWA install for the dashboard, privacy page with delete-your-data section, store listing + graphics, data safety, content rating, closed testing Alpha with all tester lists; 0.1.1 adds speak-to-write in incident notes (SiteMitra speech pattern, `@capacitor-community/speech-recognition`) and target SDK 36
- Play review account (2026-12-14): `User.reviewMode` (set by script, one account) lifts site / checkpoint distance and accuracy, auto-approves face, rebinds phone; server-only — 86 tests
- Billing (2026-12-15): bridge merged + deployed on iotsoft.in (backup first), shared secret copied on the server, product seeded, usage call verified; self-serve signup page /app/signup, welcome email + WhatsApp with the dashboard link; `app.sh` now builds before deploying (it used to ship a stale dist)
- 2026-12-15: SOS hold fix + growing button (0.1.2), alarm survives app close (0.1.3, owner tested), Play release 4 (0.1.3) ready with all declarations; Volume Up SOS (0.1.4) built but not working on the owner's phone — deferred, hints hidden
- Dashboard ease of use (2026-12-15): Save button bar on Site / Settings forms; "Getting started" checklist on Overview (8 steps ticked from live data via `GET /api/setup`) + "Next: …" bar after each setup step; empty Checkpoints / Routes pages offer "Add a site first" / "Add checkpoints first"; Help & setup guide page; dashboard responsive (phone menu slides in, menu scrolls); Subscription page: trial / plan time bar + payment history and pay links read from billing (`POST /api/guardpatrol/account`, no separate billing login) — 91 server tests, 11 billing GP tests
- Marketing start (2026-12-15): Terms page, robots / sitemap / preview image / structured data, "How it works" in 5 steps, docs/MARKETING.md (launch plan + WhatsApp / listing texts); in-app quick start instead of PDFs — guard 6-step card (Hindi rows 238–245 to check) + supervisor card; app 0.1.5 (v6) built, menu shows the real version
**Next action:** owner sends the Play review; first real agency on the trial server; M8 marketing (demo, PDFs, terms). Volume Up SOS later.
**Waiting on owner:** Send for review; signup test; phone tests; Hindi approved; production server move when the trial is proven.

## How to run locally
- `pnpm install` at repo root
- API: `server/.env` from `.env.example` (MONGO_URI to a local MongoDB) → `pnpm --filter @jgp/server dev` (port 3030)
- Web: `pnpm --filter @jgp/web dev` → http://localhost:5175/app (proxies /api)
- Create an agency like billing does: `POST /api/bridge/provision` with header `X-Bridge-Secret`
- Tests: `pnpm test` (all packages); kit: `pnpm --filter @jgp/ui-kit build`
- Guard app in a browser: `pnpm --filter @jgp/mobile dev` → http://localhost:5176 (simulated face; test location via localStorage `jgp.devFix`)
- Guard app on a USB phone: copy `mobilefacenet.tflite` (EdgeFolio `APK/mobile/android/app/src/main/assets/`) into `mobile/android/app/src/main/assets/` (git-ignored); build with `JGP_LOCAL=1 VITE_API_BASE=http://localhost:3030/api`, `vite build`, `cap sync android`, `gradlew assembleDebug`; then `adb reverse tcp:3030 tcp:3030`. Stop the mobile Vite dev server before Gradle (its watcher locks build folders on Windows). Xiaomi: Developer options → Install via USB
