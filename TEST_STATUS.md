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
| 2026-12-14 | M7 §25 gaps: two clients of one agency see only their own site, two guards on one site both count; cross-tenant sweep over patrol / incident / SOS / review / alert / report / schedule data (lists, reads, writes, decisions — all refused, data unchanged); SOS when WhatsApp answers 500 or is unreachable (still rings admins, failure written, never twice) — 3 tests; 84 server. Found + fixed: a report or schedule naming another agency's site id now gives 404 (before: empty report, no data shown) | pass |
| 2026-12-14 | G3 restore drill on the trial server: daily dump restored into a fresh mongod (port 27099, temp folder), 24 collections, counts equal to live, admin user with password hash present; daily cron 02:45 IST, off-server pull to D:\gpdeployackups works | pass |
| 2026-12-14 | G3 drill again with real data after the owner's phone tests | open |
| 2026-12-14 | G4 load test at design target on the developer PC (100 agencies, 1,000 sites, 10,000 guards, 216k history scans): 0 errors, no lost / duplicate scans, all live rounds counted; 24–42 scans/s with one API process (this PC: ~2.9 ms CPU per DB call); reports < 1 s — server/load/RESULTS.md. Not a capacity claim | pass (recorded) |
| 2026-12-14 | G4 baseline on the production server (`load/bench-query.ts`) before go-live | open |
| 2026-12-14 | Signed release AAB + APK 0.1.0 (upload key `guardpatrol`, SHA-256 4C:C7:45:23…B1:E7) build and verify | pass |
| 2026-12-14 | G2 battery 8 h on 2 phones, permissions Android 10–15, kill / reboot — docs/PHONE_TESTS.md | open (owner) |

## Mandatory test list (brief §25) — where each item is proven

| §25 item | Automated test (server/tests, packages/shared/test) | On a phone |
|---|---|---|
| Multiple agencies on one platform | isolation, tenantPlugin, mandatory (sweep) | — |
| Cross-tenant access prevention | isolation (users), duty "isolation of M2 data", tenantPlugin (7), mandatory sweep (M3–M6 data) | — |
| Multiple clients per agency | mandatory "two clients", reports F1, dashboard F1 | — |
| Multiple guards per site | mandatory "two guards on one site", sos (2 sites) | — |
| Invalid QR codes | patrol C1 (revoked / replaced label), C4 results (unknown / wrong site) | open (printed labels) |
| QR scan outside GPS radius | patrol C4, fraud D3, duty (810 m refused) | open |
| Poor GPS accuracy | patrol C4 (weak GPS → review), duty "weak GPS" | open |
| Incorrect face recognition | duty "low face score", fraud D6 FACE_FAILED, shared face tests | open |
| Photo-based spoof attempts | — (liveness runs on the phone) | open |
| Offline patrol completion | fraud D1, incidents offline, sos E2 | open |
| Internet interruption during scanning | fraud D2 (same upload twice = one record), load test phase C (2,000 repeats) | open |
| Duplicate synchronisation | fraud D2, patrol "repeat upload = same answer", incidents "repeats harmless" | — |
| Overnight shifts | shared day rules B7, month "night duty → one day", planner 22:00–06:00 | — |
| Missed patrol detection | patrol C6, dutywatch (wake when round not started) | — |
| Device time manipulation | fraud D4, shared clock tests | open |
| Device replacement | duty B3, fraud D5 (admin approves new phone) | open |
| SOS delivery failure | mandatory "WhatsApp failing / unreachable", sos "offline SOS keeps time" | open |
| SOS escalation | sos E3 (2 min / 5 min, never twice) | open |
| Subscription expiry | subscription A4/A5, duty "works when expired" | — |
| Report accuracy | reports F2 (15 reports vs seeded month) | — |
| Android app termination and restart | — | open (PHONE_TESTS §3) |
| Database backup restoration | restore drill on the trial server (above) | — |

| 2026-12-15 | phones (owner): 0.1.2 guard on Redmi 23076RN4BI → SOS hold 3 s → agency admin phone (2201116SI, staff login) rang; 0.1.1 hold was cut short by Android long-press (fixed). Server 87 tests | pass |
| 2026-12-15 | SOS with alarm phone offline: responder WhatsApp at once (1 test); keep-alive + Autostart step built into 0.1.3 — owner to test swipe-close on Xiaomi | pass (server) / pending (phone) |
| 2026-12-15 | phones (owner): 0.1.3 — agency phone app closed (Xiaomi, Autostart on) → guard SOS → alarm rang | pass |
