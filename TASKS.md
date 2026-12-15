# Tasks

Legend: [ ] pending · [~] in progress · [x] done. Milestone details: PROJECT_PLAN.md §5.

## M0 Approval
- [x] UI kit v0.1 (ui-kit/, private preview link published)
- [x] Trial set to 90 days in kit
- [x] Plan + persistent files
- [x] Client approved kit (12 Dec)
- [x] Owner decisions: domain, Play id, 10 guards / 2 sites, WhatsApp fallback, editable emergency numbers
- [x] Emergency numbers editable per site (kit), all guard text in Hindi + HINDI_STRINGS.md
- [x] Owner checked HINDI_STRINGS.md — approved 13 Dec 2026

## M1 Foundation
- [x] pnpm workspace; kit components → packages/ui, status/i18n/roles/subscription → packages/shared
- [x] server skeleton: env (zod), Mongo, tenant plugin, errors, audit, rate limit, vitest + mongodb-memory-server
- [x] auth: users, roles/permissions, JWT + rotating refresh (reuse detection), device sessions, password change
- [x] bridge provision + bridge subscription update + gate (402) + GET /subscription + daily usage reporter
- [x] users API with plan limits (guards, admins)
- [x] web: login, forced password change, role menu, overview, guards, team & clients, subscription page + banners
- [x] tenant isolation test suite (plugin + API level)
- [x] billing platform (`Billing at IOT soft` repo, merged to master + deployed on iotsoft.in 2026-12-15): product seed, signup → bridge provision (90-day trial), usage ingest, superadmin list/extend/activate/suspend/unsuspend/sync → bridge subscription; 10 tests + live check against this API
- [x] owner confirmed paid-plan limits 500 guards / 100 sites / 20 admins / 5000 checkpoints (13 Dec 2026)
- [x] deploy: trial VPS 154.61.69.200 (2026-12-14) — nginx `guardpatrol.iotsoft.in`, PM2 API, Mongo db `guardpatrol`, env secrets

## M2 Guards and attendance
- [x] API: one phone per guard (first PIN login binds; admin "allow new phone") — OTP on new phone waits for the WhatsApp provider
- [x] API: sites (minimal, pulled from M3: geofence, accuracy, emergency numbers), agency settings
- [x] API: face enrol (1–3 captures, encrypted) → admin approve / redo; template only to the bound phone
- [x] API: duty check-in/out (face score + GPS rules, offline replay flags), supervisor manual check-in/out
- [x] web: Sites (map click-to-place, radius, GPS accuracy, emergency editor), Guards (site, face, phone columns + approval card + allow new phone), Team site assignment, Settings (agency, default numbers, face threshold, photos), Attendance day view + roster + manual check-in/out
- [x] guards: Excel import (template with site/shift names, row-by-row check, plan limit, made-up PINs shown once)
- [x] guards create / disable / reset PIN + limits (done in M1)
- [x] mobile app skeleton (Capacitor 7), login, i18n, offline store — `mobile/` (2026-12-13)
- [x] mobile: face enrol screen with cap-face-liveness (+ plugin change: return a small JPEG thumbnail; Hindi face screen)
- [x] mobile: check-in/out face + GPS, offline queue (EdgeFolio offlineQueue pattern) — tested on Redmi 23076RN4BI
- [x] mobile: signed release AAB/APK (0.1.1, target SDK 36); Hindi check of the new app + face-screen strings
- [x] shifts (night = start date), guard shift, holidays, agency rules (late / early / OT / half day), monthly grid, corrections (guard app, supervisor, admin), payroll Excel + EdgeFolio ALOG file (2026-12-13)
- [ ] owner: Hindi check of the History “Report a wrong day” strings (HINDI_STRINGS rows 165–179)

## M3 Core patrol
- [x] sites + map + emergency numbers (done in M2); checkpoints + opaque tokens + replace/revoke + label PDF (A4 × 8, jsPDF in the browser like QRunlock) (2026-12-14)
- [x] routes; schedule engine (in-process job every minute instead of Agenda) incl. overnight + random rounds
- [x] guard home / round / live QR scan (native CameraX + ML Kit, camera only) / 4 result screens + saved-for-review + offline
- [x] missed / late / partial job + alerts; web Patrols monitor
- [ ] owner: test scan on the phone with printed labels (C2 at 30 cm); Hindi check rows 180–197

## M4 Reliability and fraud
- [x] idempotent sync; offline round end to end (2026-12-14): every event has its own id, repeats answered as duplicates; offline scans count at their real time, also for rounds already closed as missed (alert updated); round ticked on the phone while offline
- [x] reason-code engine + review queue (2026-12-14): flags from scans, check-in/out, fast rounds, new phones, face checks → web "Suspicious activity" (kit A8); Accept / Not valid with a required note, audited, decided once; accept counts a saved scan for its round
- [x] mock location (refused + queued), phone clock check (monotonic clock + clock difference, TIME_CHANGED, server time stored), new phone → NEW_DEVICE request approved by the agency admin (old phone logged out), random face check during rounds (kit 9, rate per agency, FACE_FAILED / FACE_CHECK_MISSED) (2026-12-14)
- [x] guard wake-up alarm + phone switched off / unreachable alert (2026-12-14)
- [ ] owner: on phones — airplane-mode round, fake-location app, wrong phone time, second phone, random face check; Hindi rows 223–227

## M5 Security operations
- [x] incidents + media + lifecycle (2026-12-14): guard report (category, ≤3 photos, voice ≤60 s, severity, GPS, note), offline with files in IndexedDB, "sent" only after server confirms all files (E6), web board + detail + history, client read-only own sites (E5)
- [ ] owner: try a report on the phone (camera, mic, offline); Hindi check rows 198–206
- [x] SOS fast path + supervisor alarm service + escalation + WhatsApp fallback (2026-12-14): 3-s hold → sent before GPS, queued first offline, call buttons + guard's own WhatsApp button; supervisor phone alarm = foreground service on a long-poll (no Firebase), rings on silent, after reboot; web full-screen siren; 2 min → admins, 5 min → client (setting); acknowledge anywhere stops all
- [x] escalation settings (times, client on/off, WhatsApp on/off) + duty handover (2026-12-14)
- [ ] owner: E1 timing on 4G (10 tries), E4 alarm with app killed and after reboot on a real supervisor phone; WA_URL on the VPS; Hindi rows 207–222
- [ ] later: FCM push as a second wake-up path (needs the owner's Firebase project)

## M6 Commercial
- [x] live dashboard (A1, refresh every 15 s — no sockets needed behind nginx); supervisor web (own sites); client portal (C1)
- [x] 15 reports (screen / PDF / Excel / CSV) + scheduled email (weekly / monthly, PDF attached)
- [x] branding (logo, name, contact line, report colour → header + reports)
- [x] SMTP for scheduled emails: Gmail iotsoft.in@gmail.com app password on the trial server (2026-12-14)
- [ ] super admin plans editor → billing platform repo (SA2), not this repo
- [x] setup guide (Overview checklist, next-step bars, Help page), responsive dashboard, payment history + time bar on Subscription (2026-12-15)

## M7 Production
- [x] mandatory test list (§25 table in TEST_STATUS; 3 new tests for the gaps)
- [x] backups (daily cron, 14 days, off-server pull) + restore drill on a fresh mongod
- [x] load test at design target on the dev PC (server/load/RESULTS.md) — re-measure on production server
- [x] docs: INSTALL, DEPLOY, BACKUP, API, BUILD_ANDROID, KNOWN_LIMITATIONS, PHONE_TESTS, guard privacy draft
- [x] upload key `guardpatrol` + signed AAB / APK 0.1.0 (builds/)
- [ ] owner: battery 8 h on 2 phones, permissions Android 10–15, kill / reboot (docs/PHONE_TESTS.md)
- [x] privacy notice live at /privacy/ (+ #delete-data); Play Console listing, data safety, content rating, declarations; closed test Alpha release 2 (0.1.1) staged
- [x] foreground-service declaration saved with owner's video; Alpha release = 4 (0.1.3), 0 errors — owner presses Send for review
- [x] SOS with supervisor app closed (0.1.3: restart after swipe + Autostart step) — owner tested on Xiaomi
- [ ] Volume Up ×3 SOS (0.1.4) — built but NOT working on owner's Redmi; hints hidden; deferred (see docs/KNOWN_LIMITATIONS.md)
- [x] Play review account: User.reviewMode on the demo guard (no geofence, face auto-approved, any phone; fake GPS still refused)
- [ ] owner: phone-test speak-to-write in incident note (0.1.1); Hindi approved

## M8 Marketing
- [x] marketing page + privacy page; self-serve signup /app/signup → billing → welcome email + WhatsApp with dashboard link (2026-12-15)
- [ ] owner: one real signup end to end (then Claude removes the test agency); terms page
- [ ] web demo mode (simulator + guard phone panel + presenter controls) → marketing/demo
- [ ] datasheet + guard user guide PDFs; deploy script (owner runs)
