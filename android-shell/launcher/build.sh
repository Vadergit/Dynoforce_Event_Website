#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
tools="$ANDROID_HOME/build-tools/35.0.0"
platform="$ANDROID_HOME/platforms/android-35/android.jar"
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
mkdir -p "$tmp/res/drawable" "$tmp/classes" "$tmp/dex" ../android/stand
cp ../www/dynoforce-icon.png "$tmp/res/drawable/event_icon.png"
"$tools/aapt2" compile --dir "$tmp/res" -o "$tmp/res.zip"
"$tools/aapt2" link --manifest AndroidManifest.xml -I "$platform" -o "$tmp/base.apk" "$tmp/res.zip"
"$JAVA_HOME/bin/javac" --release 8 -classpath "$platform" -d "$tmp/classes" StandActivity.java
"$tools/d8" --lib "$platform" --min-api 26 --output "$tmp/dex" "$tmp"/classes/ch/dynoforce/stand/*.class
(cd "$tmp/dex" && zip -q ../base.apk classes.dex)
"$tools/zipalign" -f 4 "$tmp/base.apk" "$tmp/aligned.apk"
"$tools/apksigner" sign --ks "$EVENT_ANDROID_KEYSTORE" --ks-key-alias "$EVENT_ANDROID_KEY_ALIAS" \
  --ks-pass env:EVENT_ANDROID_STORE_PASSWORD --key-pass env:EVENT_ANDROID_KEY_PASSWORD \
  --out ../android/stand/DynoForce-Start.apk "$tmp/aligned.apk"
"$tools/apksigner" verify ../android/stand/DynoForce-Start.apk
"$tools/aapt" dump permissions ../android/stand/DynoForce-Start.apk
