# Known limitations (honest list, 2026-12-14)

**Proof on the phone**
- Face match and liveness (blink / head turn) run on the phone; the server receives the score. A modified
  app could send a fake score. Mitigations: phone bound to the guard, random face checks, review queue,
  supervisor visits. Not a forensic biometric system.
- Mock-location detection uses Android's own flag. A rooted phone with hiding tools can defeat it.
- GPS indoors / in basements is often weak (accuracy > site limit) → the scan goes to the review queue
  instead of counting. Agencies must set the radius / accuracy per site realistically.
- A photo held to the camera is stopped by liveness on most phones; very good video replays are not
  guaranteed to be caught.

**Alarms and alerts**
- The SOS and wake alarms use a foreground service with a long-poll, not Firebase push. Some brands
  (Xiaomi / Redmi, Vivo, Oppo, Realme) kill background apps unless *Autostart* and *No battery
  restrictions* are allowed for the app — this must be set on every phone at install.
- Phone-off detection = no contact for N minutes (default 10); a phone with no network looks the same as
  a switched-off phone, and the alert comes after that delay.
- **Volume Up ×3 SOS does not work yet** (owner test 2026-12-15 on Redmi 23076RN4BI, app 0.1.4, neither with the
  app open nor closed). Code is in (MainActivity key count; DutyWatchService MediaSession with remote volume;
  POST /api/duty-watch/sos, server tested) but the on-screen hints are hidden. Deferred; to debug: logcat while
  pressing, check that MainActivity.dispatchKeyEvent sees KEYCODE_VOLUME_UP (WebView may consume it) and whether
  MIUI routes volume keys to an idle remote session at all. Play build stays 0.1.3 until then.
- WhatsApp backup alerts go through the billing platform's whatsapp-service (one sending number); if
  that service is down, the alarm still rings in the apps and the failure is written on the SOS.
- Report emails go from Gmail iotsoft.in@gmail.com: about 500 emails a day. Use a domain mail account or
  a mail service when many agencies schedule reports.

**Platform**
- One server, one MongoDB (no replica set): backups are daily, so up to 24 h of data can be lost in a
  disk failure (phones re-send what they still hold). The off-server copy is pulled manually to the office PC.
- The load test ran on a developer PC (`server/load/RESULTS.md`); it is not a guaranteed capacity.
- The API is one Node process: the SOS / wake long-poll wake-ups and the background jobs (rounds, SOS
  escalation, phone watch, report emails) live inside it. To run several processes (pm2 cluster) the
  wake-ups must first move to a shared channel (MongoDB change streams or Redis) and the jobs to one runner.
- Passwords / PINs use bcryptjs (pure JavaScript): each login costs ~70 ms of the API's main thread.
  Logins are rare (refresh tokens last 30 days); a mass first-login of hundreds of guards at once will
  slow the API for a minute. Switch to a native hash (scrypt / argon2) if that becomes a problem.
- The web dashboard refreshes every 15 s (alarms are instant; KPIs are not live to the second).
- All times and shift dates use India time (Asia/Kolkata); sites in other time zones are not supported yet.
- Languages: English and Hindi. Android only (Android 7.0+ / API 24, target API 35; tried on a few phones so far, not every brand).
- Reports cover at most 92 days per run. PDF reports show up to the first few thousand rows comfortably;
  use Excel / CSV for very large exports.
- White-label app (agency's own app name / icon) is not built — Enterprise option, done per customer.
- Super-admin plan editor lives in the billing platform, not here.

**Not yet proven on real phones** (see TEST_STATUS "open" rows): 8-hour battery use, permissions on
Android 10–15 across brands, app kill / reboot recovery, label printing and real QR scans at a site.
