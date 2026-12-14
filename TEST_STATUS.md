# Test status

| Date | Area | Result |
|---|---|---|
| 2026-12-12 | ui-kit: typecheck + build (from packages) | pass |
| 2026-12-12 | shared: subscription rules (7 tests) | pass |
| 2026-12-12 | server: 27 tests — tenant plugin (7), bridge (4), auth (7), isolation (4), subscription gate + limits (4), usage reporter (1) | pass |
| 2026-12-12 | server: production bundle (tsup) builds and starts | pass |
| 2026-12-12 | web: typecheck + build | pass |
| 2026-12-12 | web in Chrome vs local API: login, overview, add guard, subscription page, expired banner + 402 on add, supervisor forced password change | pass |
| 2026-12-12 | billing repo: Guard Patrol signup / usage / superadmin (10 tests); full billing suite 166/167 (bs01 appClientId test already failing before this change) | pass |
| 2026-12-12 | live: billing signup + extend/suspend/unsuspend/activate → local Guard Patrol API; agency state + audit checked in DB | pass |
| 2026-12-12 | shared: geo + face helpers (11 tests total) | pass |
| 2026-12-12 | server M2: sites, settings, phone binding, face enrol/approve, duty in/out, offline flags, manual, isolation (12 tests; 38 total) | pass |
| 2026-12-13 | shared: day rules (late / early / OT / half day / weekly off / holiday / leave / night shift B7 / DST) — 13 tests; 24 total | pass |
| 2026-12-13 | server M2 rest: shifts, holidays, grid, corrections (admin / supervisor / guard, own-request block), payroll xlsx, ALOG read by EdgeFolio's parser (B8), Excel import + plan limit (10 tests; 50 total) | pass |
| 2026-12-13 | web + mobile build and typecheck; not yet clicked through in a browser / on the phone | open |
| 2026-12-14 | shared patrol: planner (C3 8 rounds 22–06 + random), round status (C6), scan GPS / order / speed — 7 tests; 31 total | pass |
| 2026-12-14 | server M3: tokens + replace / revoke (C1), preview + rounds (C3), scan checks + 4 results (C4), fixed vs any order (C5), partial / missed + alerts once (C6) — 5 tests; 55 total | pass |
| 2026-12-14 | debug APK with native QR scanner built and installed on the Redmi; label print (C2) and real scans not yet tried | open |
| 2026-12-14 | M5 incidents: report + media idempotent, complete only with all files (E6), offline time kept, alert on high / critical, lifecycle + history + resolve needs action + closed final (E5), client own sites only, read only — 4 tests; 59 server, 32 shared | pass |
| 2026-12-14 | incident screen on the phone (camera capture, mic, offline replay) | open |
| 2026-12-14 | M5 SOS + handover: waiting watcher woken < 3 s (E1 server part), idempotent, location follows, only site supervisor rings until escalation, 'I am safe' keeps ringing, ack stops all, resolve needs note, offline time kept (E2), revoked watch key refused, 2 min / 5 min escalation once each with WhatsApp to the right phones (E3), handover save / next guard sees / staff list / client refused — 6 tests; 65 server | pass |
| 2026-12-14 | E1 on 4G (10 tries), E4 app killed + reboot, guard SOS screen offline, handover on phone | open |
| 2026-12-14 | Wake-up alarm + phone-off watch: ring after 10 min without scan, supervisor Wake wakes waiting phone < 3 s, "I'm awake" stops, one alert per ring, silent 10 min → one alert, back online noted, shutdown alerts at once, check-out stops watch — 3 tests | pass |
| 2026-12-14 | M4: D1 offline scans upload once at their real time and revive a round closed as missed; D2 repeated upload = duplicate answer, no second record; D3 mock location refused + queued; D4 phone clock +10 min → TIME_CHANGED, server time stored (monotonic clock / clock difference, 4 shared tests); D5 new phone → NEW_DEVICE request, supervisor cannot approve, admin approves → new phone logs in, old phone refused; D6 face check rate within ±20 % over 1000 seeded rounds, one per round, fail → FACE_FAILED, unanswered → FACE_CHECK_MISSED; D7 decision needs note, decided once, audited, accept counts a saved scan — 6 server + 5 shared tests; 74 server, 37 shared | pass |
| 2026-12-14 | M4 web: Suspicious activity page (kit A8) checked in Chrome — 3 kinds listed, Not valid with note → Decided tab shows who / when / note | pass |
| 2026-12-14 | M4 on phone: airplane-mode round (D1 real), mock-location app (D3 real), change phone time (D4 real), second phone (D5), random face check screen | open |
| 2026-12-14 | M6 reports: every report's numbers match a seeded month (F2), PDF / Excel / CSV files valid, range > 92 days refused, client gets only client reports of own sites (F1) — 3 tests; PDF layout checked as image | pass |
| 2026-12-14 | M6 scheduled email (F3): weekly / monthly period, sent once at the hour with PDF attached, send now, no SMTP → reason shown — 2 tests (stub mail sender) | pass |
| 2026-12-14 | M6 branding (F4): logo / colour checked, reach header for any role and the report (logo drawn in PDF) — 1 test | pass |
| 2026-12-14 | M6 live dashboard: KPIs, patrols, site compliance; client sees own site, no flags / phones / face (F1) — 1 test; 81 server | pass |
| 2026-12-14 | Trial server Gmail SMTP: login verified, test email sent to iotsoft.in@gmail.com | pass |
| 2026-12-14 | M6 in a browser (dashboard, reports, schedules, branding); scheduled report arriving by email | open |
| 2026-12-13 | server: roster, own-site check, branding (40 tests total) | pass |
| 2026-12-13 | web in Chrome vs local API + simulated phone: create site on map, assign site, approve face with thumbnails, check-in 810 m away refused / at site accepted, attendance view, manual check-out, settings save | pass |
| 2026-12-13 | mobile in browser (dev mode) vs local API: second phone refused, check-in refused 810 m away / accepted at site, end duty with API down → saved offline → uploaded when API back, history | pass |
| 2026-12-13 | mobile APK on emulator (API 33, WebView 103): phone id, location permission, GPS fix, face screen opens; found + fixed old-WebView layout (dvh) | pass |
| 2026-12-13 | mobile APK on Redmi 23076RN4BI (Android 15) via USB: login + phone binding, face enrol (after 5 s timeout bug fix), approve, GPS on status, start duty, all guard screens (owner checked) | pass |
| 2026-12-13 | server: face "redo" on an approved face (40 tests total) | pass |

Spec coverage (PROJECT_SPEC.md): A1 ✔ A2 ✔ A3 ✔ A4 ✔ A5 ✔ (users route; later management routes reuse the same gate) A6 ✔ A7 ✔ B1 ✔ B3 ✔ (API) C1 ✔ (API) C2 ✔ (API) C3 ✔ (API) C4 ✔ (API) E2a ✔ (API).
Not yet tested: deployment; Guard Patrol → billing daily usage call over the network (payload shape covered by tests on both sides).
