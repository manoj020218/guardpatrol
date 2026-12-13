# Project Spec — Jenix Guard Patrol

Full requirements: `Guard Patrolling system.txt` (brief). Screens: `ui-kit/` (approved version is binding).
This file lists **acceptance criteria** per milestone. A milestone is done only when all its items pass.

## Roles
Super admin (Jenix, in billing platform) · Agency admin · Supervisor (app + web, own sites) ·
Client (read-only, own sites) · Guard (app only).

## M1 Foundation
- A1 Two agencies created via bridge; user of agency A gets 404/403 on every agency B resource (automated suite over all routes).
- A2 Query without tenantId in server code throws in tests.
- A3 Signup on billing → agency + admin created, temp password works, trial ends +90 days.
- A4 Subscription states trial → grace (15 d) → expired computed correctly (time-mocked tests).
- A5 Expired: create guard/site/checkpoint/route returns 402 `SUBSCRIPTION_EXPIRED`; SOS, check-in, scan, incident, reports still 200.
- A6 Usage reporter posts active guard count daily; failures logged, never crash.
- A7 Passwords/PINs bcrypt; rate limit on login; audit entry for login, role change, support login.

## M2 Guards and attendance
- B1 Guard limit from plan enforced on create/import.
- B2 Face enrolment requires liveness pass; stays `pending` until admin approves.
- B3 Face template never present in any normal API response (test scans all JSON responses).
- B4 Check-in refused outside geofence with good GPS; weak GPS shows weak-GPS state, not violation.
- B5 Photo / screen spoof fails liveness (manual test with printed photo and phone screen, recorded).
- B6 Manual supervisor check-in stored as `method: manual` with reason; never counted as face-verified.
- B7 Overnight shift 22:00–06:00 produces one attendance row dated the start day; late/OT correct.
- B8 Payroll export works with EdgeFolio without edits. Two files: (a) `guard-attendance-YYYY-MM.xlsx` (Summary + Daily sheets, EdgeFolio cloud report layout plus late / early / OT columns) for payroll people who work in Excel; (b) `AGL_guardpatrol_YYYY-MM.txt`, the ALOG punch log that EdgeFolio for Windows imports (Attendance → Import → ALOG; EnNo = Employee ID, mapped once). Changed 2026-12-13: EdgeFolio's own Excel import (Jenix XLS) takes only 3 employees per sheet, so it is not usable for an agency; the ALOG file is what EdgeFolio reads in bulk. Checked with EdgeFolio's own parser in the test.

## M3 Core patrol
- C1 QR contains no readable site/checkpoint data beyond code; revoked token refused; replaced label works, old one refused.
- C2 Label PDF A4 prints 8 scannable labels (tested with phone scanner at 30 cm).
- C3 Schedule every 60 min 22:00–06:00 creates 8 rounds + configured random rounds, all on the start date.
- C4 Scan validation order and results match ui-kit screens 8a–8d.
- C5 Fixed-order route: out-of-sequence scan flagged; any-order route: not flagged.
- C6 Round not completed by end + grace → `missed`; partial → `partial`; alert raised.

## M4 Reliability and fraud
- D1 Full round done in airplane mode; on reconnect all events upload once; repeated upload creates no duplicates.
- D2 Internet cut mid-upload → no loss, no duplicate.
- D3 Mock-location app → scan refused + MOCK_LOCATION flag.
- D4 Phone clock changed 10 min → TIME_CHANGED flag; server time used in reports.
- D5 New phone login → NEW_DEVICE, needs admin approval / OTP; old device session revoked.
- D6 Random face check appears at configured rate (±20 % over 100 simulated rounds).
- D7 Every flag lands in review queue; decision requires note; audit logged.

## M5 Security operations
- E1 SOS from hold to supervisor alarm < 5 s on 4G (measured, 10 tries).
- E2 SOS with no internet: call buttons work; SOS queued and sent first on reconnect.
- E2a SOS call buttons show exactly the site's admin-entered numbers marked "On SOS" (max 4); no number is hard-coded in the app; a changed number reaches the phone on next sync.
- E3 No acknowledge 2 min → agency admin notified (push + WhatsApp); 5 min → client (if enabled).
- E4 Supervisor alarm rings with app killed and after reboot.
- E5 Incident lifecycle transitions with history; client sees only own-site incidents.
- E6 Guard sees "sent" only after server confirmation.

## M6 Commercial
- F1 Client user cannot see other clients' sites, guard phones or face data.
- F2 Each of the 15 reports matches database counts for a seeded month (automated).
- F3 Scheduled weekly email delivered with PDF attached.
- F4 Branding change reflects in web header and report header.

## M7 Production
- G1 Full mandatory test list of brief §25 recorded in TEST_STATUS.md.
- G2 8-hour shift battery use recorded on 2 phones (target < 15 %).
- G3 Backup restore drill on a fresh database succeeds; steps documented.
- G4 Load test at design target recorded (not claimed as guaranteed capacity).

## M8 Marketing
- H1 Page loads < 2 s on 4G, passes mobile layout check at 360 px.
- H2 Signup from page creates a working trial.
- H3 `/demo/` runs with no server calls; production bundle contains no demo code.
- H4 Privacy, terms and data-deletion pages live (Play listing requirement).
