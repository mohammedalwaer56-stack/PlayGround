#!/usr/bin/env bash
# Build a signed, offline, installable Android APK for the Flappy Bird web game.
# Requires: JDK (javac/keytool), Android SDK platform + build-tools, zip.
set -euo pipefail

ANDROID_DIR="$(cd "$(dirname "$0")" && pwd)"
ROOT="$(cd "$ANDROID_DIR/.." && pwd)"

SDK="${ANDROID_SDK_ROOT:-${ANDROID_HOME:-/usr/local/lib/android/sdk}}"
BUILD_TOOLS="${BUILD_TOOLS:-$SDK/build-tools/36.0.0}"
PLATFORM_JAR="${PLATFORM_JAR:-$SDK/platforms/android-36/android.jar}"

APP_SRC="$ANDROID_DIR/app/src/main"
BUILD="$ANDROID_DIR/build"
OUT_APK="$ROOT/FlappyBird.apk"
KEYSTORE="$ANDROID_DIR/flappybird.jks"
KS_PASS="flappybird"
KS_ALIAS="flappybird"

for tool in "$BUILD_TOOLS/aapt2" "$BUILD_TOOLS/d8" "$BUILD_TOOLS/zipalign" "$BUILD_TOOLS/apksigner"; do
  if [ ! -x "$tool" ]; then
    echo "Missing Android build tool: $tool" >&2
    exit 1
  fi
done
if [ ! -f "$PLATFORM_JAR" ]; then
  echo "Missing Android platform jar: $PLATFORM_JAR" >&2
  exit 1
fi

echo "==> Preparing build directory"
rm -rf "$BUILD"
mkdir -p "$BUILD/assets" "$BUILD/gen" "$BUILD/classes" "$BUILD/dex"

echo "==> Copying web game into APK assets"
cp "$ROOT/index.html" "$ROOT/game.js" "$ROOT/style.css" "$BUILD/assets/"
cp -R "$ROOT/assets" "$BUILD/assets/assets"

echo "==> Compiling Android resources"
"$BUILD_TOOLS/aapt2" compile --dir "$APP_SRC/res" -o "$BUILD/res.zip"

echo "==> Linking resources, manifest, and assets"
"$BUILD_TOOLS/aapt2" link \
  -o "$BUILD/base-unsigned.apk" \
  -I "$PLATFORM_JAR" \
  --manifest "$APP_SRC/AndroidManifest.xml" \
  --java "$BUILD/gen" \
  --min-sdk-version 24 \
  --target-sdk-version 36 \
  --version-code 1 \
  --version-name 1.0.0 \
  -A "$BUILD/assets" \
  "$BUILD/res.zip"

echo "==> Compiling Java sources"
find "$APP_SRC/java" "$BUILD/gen" -name '*.java' > "$BUILD/sources.list"
javac -source 11 -target 11 -Xlint:-options -classpath "$PLATFORM_JAR" -d "$BUILD/classes" @"$BUILD/sources.list"

echo "==> Converting bytecode to DEX"
find "$BUILD/classes" -name '*.class' > "$BUILD/classes.list"
"$BUILD_TOOLS/d8" --release --min-api 24 --lib "$PLATFORM_JAR" --output "$BUILD/dex" @"$BUILD/classes.list"

echo "==> Adding classes.dex to APK"
(
  cd "$BUILD/dex"
  zip -q -u -j "$BUILD/base-unsigned.apk" classes.dex
)

echo "==> Aligning APK"
"$BUILD_TOOLS/zipalign" -f -p 4 "$BUILD/base-unsigned.apk" "$BUILD/base-aligned.apk"

if [ ! -f "$KEYSTORE" ]; then
  echo "==> Generating local signing key"
  keytool -genkeypair \
    -keystore "$KEYSTORE" \
    -storepass "$KS_PASS" \
    -keypass "$KS_PASS" \
    -alias "$KS_ALIAS" \
    -keyalg RSA \
    -keysize 2048 \
    -validity 10000 \
    -dname "CN=Flappy Bird, OU=OMGithub, O=OMGithub, L=Internet, ST=Internet, C=US" >/dev/null 2>&1
fi

echo "==> Signing APK"
"$BUILD_TOOLS/apksigner" sign \
  --ks "$KEYSTORE" \
  --ks-key-alias "$KS_ALIAS" \
  --ks-pass "pass:$KS_PASS" \
  --key-pass "pass:$KS_PASS" \
  --out "$OUT_APK" \
  "$BUILD/base-aligned.apk"

echo "==> Verifying APK"
"$BUILD_TOOLS/apksigner" verify --verbose "$OUT_APK"
"$BUILD_TOOLS/zipalign" -c -v 4 "$OUT_APK" >/dev/null

APK_SIZE="$(du -h "$OUT_APK" | cut -f1)"
echo "Built $OUT_APK ($APK_SIZE)"
