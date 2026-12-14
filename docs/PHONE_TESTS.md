# Phone tests for the owner (M7: G2 battery, permissions, kill / reboot, §25 on-phone items)

Use 2 phones if possible: one cheap (2–3 GB RAM, Android 10–12, e.g. Redmi) and one newer (Android 14/15).
Write each result in `TEST_STATUS.md` (date, phone + Android version, pass / fail, what you saw).
On Xiaomi / Redmi / Vivo / Oppo first set for the app: **Autostart ON**, **Battery saver: No restrictions**.

## 1. Battery — 8-hour night shift (G2, target < 15 %)
1. Charge to 100 %, unplug, note the time. Wi-Fi off, mobile data on, screen brightness normal.
2. Check in with face at the site. Leave the phone in the pocket as a guard would.
3. Do the rounds of a real route (e.g. hourly, 4–6 checkpoints), 1 incident with a photo, 1 SOS test (then "I am safe").
4. After 8 h check out. Note battery %, and Settings → Battery → app usage for Jenix Guard Patrol.

## 2. Permissions (Android 10–15)
Fresh install → first login → note every prompt. Expected: camera (face / QR), location *while using the app*
(never "all the time"), microphone (only when recording a voice note), notifications (Android 13+),
full-screen alarm (Android 14+: if the alarm does not cover the lock screen, allow "full screen notifications").
Then deny each one once and check the app explains what is missing instead of crashing.

## 3. App killed / phone restarted (§25)
1. On duty: swipe the app away from recent apps → supervisor presses **Wake** on the web → guard phone must ring within ~1 min.
2. On duty: restart the phone, do not open the app → after unlock the duty-watch notification is back; supervisor **Wake** still rings.
3. Supervisor phone logged in: restart it → guard presses SOS → supervisor phone rings over the lock screen.
4. Switch the guard phone off while on duty → within ~10 min the web shows "Phone off" and the supervisor gets the alert.

## 4. Offline and fraud on a real phone (§25 / M4 list)
1. Airplane mode → scan 3 checkpoints → airplane off → scans upload once, at their real times, round counts.
2. Turn airplane mode on and off *during* an upload → no duplicates in the web Patrols page.
3. Install a fake GPS app, enable it → scan → refused and listed in Suspicious activity.
4. Change the phone clock +30 min → scan → shows in Suspicious activity as "phone time changed".
5. Log in as the same guard on a second phone → refused until the admin approves the new phone.
6. Face check-in with a photo of the guard held to the camera → must be refused (liveness).
7. Print a QR label sheet → scan a label from another site → "wrong site" refused.
