#!/usr/bin/env bash
# Explicit release for the existing Lenovo pilot signing identity.
set -euo pipefail
cd "$(dirname "$0")/.."
repo=Vadergit/Dynoforce_Event_Website
code=${1:-}
if [[ ! "$code" =~ ^[1-9][0-9]{0,8}$ ]]; then
  echo "Usage: bash android-shell/publish-pilot.sh VERSION_CODE [--publish]" >&2
  exit 2
fi
: "${ANDROID_HOME:?Set ANDROID_HOME}"
: "${EVENT_ANDROID_KEYSTORE:?Set the local signing keystore path}"
: "${EVENT_ANDROID_KEY_ALIAS:?Set the key alias}"
: "${EVENT_ANDROID_STORE_PASSWORD:?Set the keystore password}"
: "${EVENT_ANDROID_KEY_PASSWORD:?Set the key password}"
tools="$ANDROID_HOME/build-tools/35.0.0"
head=$(git rev-parse HEAD)
[[ -z $(git status --porcelain) ]] || { echo "Commit changes first."; exit 1; }
[[ $(git ls-remote origin refs/heads/codex/event-v2 | cut -f1) == "$head" ]] || { echo "Push the tested commit to codex/event-v2 first."; exit 1; }
latest=$(gh api "repos/$repo/releases?per_page=100" --jq '[.[] | .tag_name | select(test("^android-v[0-9]+$")) | ltrimstr("android-v") | tonumber] | max // 0')
(( code > latest )) || { echo "Choose a version above $latest."; exit 1; }
export ANDROID_VERSION_CODE="$code"
node --test tests/*.test.mjs
cd android-shell
npm run sync
cd android
"${GRADLE_BIN:-./gradlew}" assembleRelease
apk=app/build/outputs/apk/release/app-release.apk
cert=$("$tools/apksigner" verify --print-certs "$apk")
grep -q 'certificate SHA-256 digest: 760c62f8098c5d84c4dc35557d4711386ffd5734ab2f964545599057d335068e' <<<"$cert"
info=$("$tools/aapt" dump badging "$apk")
grep -q "name='ch.dynoforce.event' versionCode='$code'" <<<"$info"
if grep -q '^application-debuggable' <<<"$info"; then exit 1; fi
[[ "$head" == "$(git rev-parse HEAD)" && -z $(git status --porcelain) ]] || exit 1
if [[ "${2:-}" != "--publish" ]]; then
  echo "Verified build only. Add --publish to distribute."
  exit 0
fi
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
cp "$apk" "$tmp/DynoForce-Event.apk"
gh release create "android-v$code" "$tmp/DynoForce-Event.apk" --repo "$repo" --target "$head" \
  --title "DynoForce Event 1.0.$code" --notes "DynoForce Event für das Lenovo-Pilottablet."
