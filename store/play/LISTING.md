# Google Play listing — Guard Patrol - by Jenix

**App name (30):** Guard Patrol - by Jenix
**Short description (80):** Patrol proof clients trust: face check-in, QR rounds, GPS, SOS.
**Category:** Business · **Tags:** security, workforce · **Contact:** iotsoft.in@gmail.com · **Website:** https://guardpatrol.iotsoft.in
**Privacy policy:** https://guardpatrol.iotsoft.in/privacy/

## Full description
Guard Patrol by Jenix turns every security duty into proof your clients can see.

Built for security agencies in India: guards use any ordinary Android phone, supervisors get alerts at once,
and clients see verified patrol reports — no patrol hardware to buy.

FOR GUARDS — simple, big buttons, Hindi + English
• Face + GPS duty check-in and check-out — no buddy punching
• Scan QR checkpoints on each round; next point shown in order
• Works offline in basements and remote sites — everything uploads by itself, no duplicates
• Report incidents in seconds: photos, voice note, location
• SOS: hold 3 seconds — the supervisor's phone rings, and it escalates if nobody answers
• Duty wake-up alarm if a round is pending

FOR SUPERVISORS
• Phone rings for SOS, even on the lock screen
• Wake a guard from the dashboard; alert when a guard's phone is switched off
• Review suspicious scans: fake GPS, changed phone time, new phone

FOR AGENCY OWNERS AND CLIENTS (web dashboard — add it to your home screen)
• Live dashboard: guards on duty, rounds done, missed rounds, incidents, SOS
• 15 reports in PDF, Excel and CSV; weekly report emailed to your client automatically
• Your logo and colours on every report
• Clients see only their own sites — never guard phone numbers or face data

FAIR TO EVERYONE
"The guard was sleeping." "No, he did his rounds." Guard Patrol settles it with time-stamped
face, GPS and QR proof — fair to the guard, the agency and the client.

Start with a free 3-month trial for your agency at guardpatrol.iotsoft.in.
A login from your security agency is needed to use the app.

## Graphics (this folder)
icon-512.png · feature-graphic-1024x500.png · phone-home / checkedin / round / scan_ok / incident / sos (1080×1920)

## Review access (App content → App access)
Demo guard login: created on the trial server for Google review (see D:\gpdeploy\CREDENTIALS.txt).
Steps: open app → mobile + PIN → Start duty (face) → Home. SOS/Scan need a site; reviewer can browse Home, Round, Incident.

## Foreground service declaration (special use) — needs a video link to save
Video: 30–60 s phone screen recording (YouTube unlisted or Drive link): Start duty → persistent "On duty" notification →
supervisor phone rings on SOS (lock screen) → Check out → notification gone.

Text:
Guard Patrol is a safety app for security guards. While a guard is on duty (from face check-in until check-out), a foreground
service keeps two safety alarms connected: (1) SOS - when a guard holds SOS, the supervisor's phone must ring at once, even if
locked; (2) duty wake-up - if a patrol round is missed, the guard's phone rings. These are life-safety alarms that must start
immediately and cannot be deferred or paused; a delayed SOS could cost a life. A persistent notification is shown; the service
stops at check-out.

## Play declarations done 2026-12-14
Privacy URL, ads none, financial none, health none, government no, advertising ID no, sign-in details (demo guard 9000012345,
PIN in D:\gpdeploy\CREDENTIALS.txt), full-screen intent = Other (app checks canUseFullScreenIntent), target audience 18+,
data safety (collected, not shared; delete link /privacy/#delete-data). Closed testing Alpha: release 2 (0.1.1), India,
all 10 tester lists. Pending: content rating (IARC terms), trader status, FGS video.
