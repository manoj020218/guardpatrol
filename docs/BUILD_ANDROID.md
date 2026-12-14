# Android build (guard + supervisor app)

App id `in.iotsoft.guardpatrol` · min Android 7.0 (API 24) · target API 35 · Capacitor 7.

## Release (Play Store)
Upload key (kept outside git): `D:\IOT Device\Jenix-Signing-Keys\guardpatrol\`
(`jenix-guardpatrol-upload.jks`, `keystore.properties`, `README-KEY.txt`). Copy `keystore.properties` to
`mobile/android/keystore.properties` (git-ignored) — `storeFile` in it is an absolute path to the .jks.
Back the folder up off this PC (pen drive / password manager); Play App Signing keeps the real app key,
so a lost upload key can be reset through Play support, but it takes days.

```bash
# 1. raise the version: mobile/android/app/build.gradle → versionCode +1, versionName
pnpm --filter mobile build                 # production build → https://guardpatrol.iotsoft.in/api
cd mobile && npx cap sync android
cd android && ./gradlew bundleRelease      # → app/build/outputs/bundle/release/app-release.aab
./gradlew assembleRelease                  # signed APK for direct install / testing
```
Copy finished files to `builds/` with the version in the name. Stop the Vite dev server before Gradle.

## Debug (USB phone)
`npx cap sync android && cd android && ./gradlew installDebug` — see `INSTALL.md` for `adb reverse`.

## Play Console checklist (owner)
- [ ] Developer account (IOTSoft) and app created, Play App Signing on, upload `app-release.aab` to *Internal testing* first
- [ ] Store listing: name "Jenix Guard Patrol", short + full description, icon 512 px, feature graphic 1024×500, 4+ phone screenshots
- [ ] Privacy policy URL — publish `docs/PRIVACY_GUARDS.md` after review (e.g. https://guardpatrol.iotsoft.in/privacy)
- [ ] Data safety form: location (precise, app functionality, not shared, only during duty actions), photos / voice (incident reports),
      face data (biometric template, on-device match, encrypted), device id; data encrypted in transit; deletion on request via the agency
- [ ] Permissions declarations:
  - **Foreground service, type "special use"** — SOS alarm and duty wake-up alarm stay connected while on duty
    (explain: safety alarm for security guards; stops at check-out)
  - **Full-screen intent** — SOS / wake alarm over the lock screen (category: alarm / safety)
  - Camera, microphone, notifications, start at boot — normal runtime prompts
  - No background location (removed from the manifest)
- [ ] Content rating questionnaire; target audience 18+; not a news app; no ads
- [ ] Testers: agency staff emails for internal testing; then closed testing (Play needs 12 testers × 14 days for new personal accounts; an organisation account skips that)
- [ ] App access for Google review: a demo guard login (phone + PIN) and a short note on how to start a duty
