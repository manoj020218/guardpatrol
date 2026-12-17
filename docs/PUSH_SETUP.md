# Push notifications (site / shift change with the app closed)

The code is in place: server `services/push.service.ts`, `POST /api/mobile/push-token`, the app registers with
Firebase Cloud Messaging (FCM) and creates the "Duty changes" channel. Push stays **off** until the two Firebase
files below exist. Without them the app still shows the alert when it is opened.

## One time: create Firebase (owner, ~10 minutes, free)

1. https://console.firebase.google.com → **Add project** → name `Guard Patrol` (Google Analytics: off is fine).
2. In the project: **Add app → Android**
   - Package name: `in.iotsoft.guardpatrol` (exactly)
   - Nickname: Guard Patrol · SHA-1: not needed for push
   - **Download `google-services.json`** → put it in
     `D:\IOT Device\Guard Tour Patroling System\mobile\android\app\google-services.json`
   - Skip the "add SDK" steps (already done in the code).
3. Project settings (gear) → **Service accounts** → **Generate new private key** → save the file as
   `D:\gpdeploy\fcm-service-account.json`
   This key is a secret: do not email it, do not put it in git (the repo ignores it).

## Then (Claude can do these)

1. Rebuild the app (the build sees `google-services.json` and turns push on) → new versionCode → Play.
2. `bash /d/gpdeploy/fcm.sh` — copies the key to the server (`/root/projects/guardpatrol/fcm-sa.json`, chmod 600),
   adds `FCM_SERVICE_ACCOUNT_FILE` to `api/.env` (backup kept) and restarts the API.

## How it works

- Guard logs in → app asks for notification permission → sends its FCM token to the server (one phone → one guard).
- Admin saves a new site / shift → server sends one notification: Hindi + English, high priority, sound + vibration,
  channel `duty_changes`. Tapping it opens the app → full-screen card with voice → guard taps OK → admin sees "✓ saw".
- App open when it arrives → it fetches the change at once (no wait for the 3-minute check).
- Token no longer valid (app uninstalled) → the server removes it.

## Play Console

Data safety: Firebase Cloud Messaging uses a push token (Device or other IDs, for app functionality, not shared).
Update the Data safety form when this version goes out.
