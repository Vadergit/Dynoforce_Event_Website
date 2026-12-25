# DynoForce Event – Android

Separate App-ID: `ch.dynoforce.event`. The existing website and React Native consumer app are independent; no changes are required in the consumer app. The Android shell embeds the same V2 web build and uses Capacitor 7 and the native Bluetooth LE plugin. The shared packet parser matches the consumer app's minimum 20-byte little-endian packet, UUIDs and force sanity limits. The existing event-specific sign inversion is retained.

## Test APK

Open GitHub Actions → Android Event APK → latest successful run → Artifacts. Download the ZIP and install the APK on the tablet. This is a debug/test APK unless the private signing secrets are configured. Android may require permission to install from the selected file manager. A debug build from a different runner may have a different signing key; **do not uninstall an existing event app with unsynchronized results**, and do not use debug builds as a permanent update channel.

## Local development

Requirements: Google Chrome (for the connection test), Node 22, JDK 21, Android SDK 35/Android Studio, internet for dependencies and game assets during the build.

```sh
npm ci
cd android-shell
npm ci
npm run apk
```

APK: `android/app/build/outputs/apk/debug/app-debug.apk`. For Android Studio: `npm run sync`, then open the generated `android` project. No separate UI codebase is necessary.

## Connection checks

Both `npm run sync` and `npm run apk` run the browser check against the packaged UI with simulated Bluetooth. Run `npm run test:connection` to repeat it after bundling.

Before deploying to a stand, start with the grip off. Confirm that both game and measurement entry show the illustrated USB button instructions. Switch the grip on and verify that the selected flow resumes. Leave it unused for 15 minutes and verify shutdown, an unobstructed home screen, help after tapping Play or Measure, and reconnection on the physical tablet.

## First setup on the tablet

1. Open the installed app online. Open the gear icon and sign in using the event organizer's existing Firebase email/password account. Verify the Event is available and authorized. The Android app has its own login session, separate from Chrome.
2. Connect DynoGrip once. The last selected device is remembered; automatic reconnect uses increasing delays. After a BLE interruption the current round is reset to the selection screen, not silently continued.
3. Optional: use screen pinning (Android may ask for confirmation; leaving pinning follows Android settings). This is not device-owner/MDM lockdown.
4. Open the Challenge ranking once online. Confirm a test result arrives in the public leaderboard. Switch Wi-Fi off, record a new result, restart the app, and switch Wi-Fi on. Check the pending counter and public ranking.
5. Verify force sign, all three games, PDF print dialog, and update behavior on the actual tablet.

The APK includes web files and game sound/graphics assets downloaded at build time; no remote application URL is used to start the app. Firebase cache and the durable event outbox are reused. First authentication and initial data download require internet; cached branding images can depend on Android WebView caching. Do not clear app storage while results are pending.

## Start automatically on an event tablet

In Android Settings → Apps → Default apps → Home app, select DynoForce Event. Android opens it at startup (after unlocking if required) and when Home is pressed. To restore the normal tablet home screen, open Settings from Quick Settings and select the original launcher in the same menu. This choice is local to the tablet and optional.

## Stable signing and updates

Run the Android Event APK workflow on the current `codex/event-v2` branch from any computer with GitHub CLI access to this repository. After committing, reviewing and pushing changes, choose an unused version code N higher than the latest Android release. Replace N in the commands below.

```sh
# Build, sign and verify without updating tablets
gh workflow run android-event.yml --ref codex/event-v2 -f version=N -f publish=false

# Rebuild and publish to tablets after verifying the tested branch head
gh workflow run android-event.yml --ref codex/event-v2 -f version=N -f publish=true
```

Use `gh run list -w android-event.yml` and `gh run watch RUN_ID` to monitor. The workflow creates the tag and release only when publication is selected. Branch pushes and manual tag pushes on this workflow revision do not publish. The default branch has an older workflow. Always select `codex/event-v2` explicitly. Both unsigned and signed build artifacts are retained for one day and can be downloaded by users with read access. Never include confidential data in the application.

The GitHub Actions environment `android-event-signing` allows only the branch `codex/event-v2`. Restrict write access to trusted maintainers and review workflow changes before pushing. The isolated signing job uses these environment secrets:

- EVENT_ANDROID_KEYSTORE_BASE64 (base64 of the encrypted PKCS12 file)
- EVENT_ANDROID_STORE_PASSWORD
- EVENT_ANDROID_KEY_ALIAS
- EVENT_ANDROID_KEY_PASSWORD

Keep the original encrypted backup and a separately stored password for disaster recovery. GitHub Secrets cannot be downloaded as a backup. Never commit credentials. The signing job checks the Lenovo certificate fingerprint, package, version and release flag. The publishing job has no signing secrets. Google Play distribution requires a separate Play Console setup and review.

## Scope

This is an additional Android build, not a rewrite of the React Native app. No native binary or device compatibility is claimed until the CI build and real tablet smoke tests succeed.

## Internet updates for the event stand

On Android 12 or newer, open the organizer settings once, select “Automatische Updates erlauben” and enable “Allow from this source” for DynoForce Event. To disable automatic installation, turn that Android switch off. No remote desktop, ADB or inbound connection is needed for updates.

The foreground app polls the public GitHub Releases API after 30 seconds of idle time on Home and every three minutes thereafter. A visitor interaction during download discards the installation session. Pending results, active connections being established, games and measurements defer installation. The device needs internet and must be allowed to reach GitHub and its release assets. Android can require manual approval. If the organizer check reports this, update manually through Downloads.

Publish only tested, non-debuggable release APKs with the same signing certificate, a higher numeric version code N, tag `android-vN` and the exact asset name `DynoForce-Event.apk`. Drafts and prereleases are ignored. The updater validates the GitHub SHA-256 digest, package ID, version and installed certificate, then hands the APK to Android. A branch push alone does not distribute an update. Revert a broken change by publishing the fixed source with a higher version code.

The existing Lenovo pilot uses the original local Android debug signing identity to preserve app data, even though the APK is built in release mode. Keep this key private and backed up separately. Do not replace it with a new key or a CI-generated debug key. For a new fleet use a dedicated release identity from the first installation.

For local fallback releases on the signing Mac, install the project dependencies, configure the four signing environment variables used by Gradle, and authenticate the GitHub CLI. Use an absolute keystore path for EVENT_ANDROID_KEYSTORE. With the tested commit pushed to codex/event-v2, run `bash android-shell/publish-pilot.sh N` for a build-only check. Add `--publish` to build and release. The script checks the pilot signing certificate and version before publication. Use a new N each time. GRADLE_BIN can point to a local Gradle installation.

## Lenovo stand launcher

For unattended recovery after APK replacement, use the dedicated home app on this tablet. The launcher has no requested permissions. It only starts the installed Event activity when its own home window gains focus. It waits during replacement and offers a retry button after a startup failure. The event app alone stays responsible for updates.

With the same signing environment as above and the web assets prepared, run `bash android-shell/launcher/build.sh`. Install `android-shell/android/stand/DynoForce-Start.apk` once. Select **DynoForce Start** as the Android home app. Keep it installed across Event upgrades. To revert, select Lenovo Launcher under Settings → Apps → Default apps → Home app. Keep the launcher signing key for any future launcher upgrade.
