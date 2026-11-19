#!/bin/bash
set -e

echo "=== Starting ATAA Rates TV APK Build (v2 - API Auto-Discovery) ==="

ANDROID_JAR="/usr/lib/android-sdk/platforms/android-23/android.jar"
APP_DIR="android_tv_app"
BIN_DIR="$APP_DIR/bin"
GEN_DIR="$APP_DIR/gen"
CLASSES_DIR="$BIN_DIR/classes"

rm -rf "$BIN_DIR" "$GEN_DIR" "$APP_DIR/assets/www"
mkdir -p "$GEN_DIR" "$BIN_DIR" "$CLASSES_DIR" "$APP_DIR/assets/www" public

echo "[0/7] Syncing web display board frontend to APK assets..."
echo "Building latest frontend dist..."
npm run build

if [ -d "dist/assets" ]; then
    cp dist/index.html "$APP_DIR/assets/www/"
    mkdir -p "$APP_DIR/assets/www/assets"
    cp dist/assets/*.js dist/assets/*.css "$APP_DIR/assets/www/assets/" 2>/dev/null || true
    rm -rf "$APP_DIR/assets/www/assets/aistudio" 2>/dev/null || true
    [ -d "dist/sounds" ] && cp -r dist/sounds "$APP_DIR/assets/www/" || true
fi

cat << 'EOF' > "$APP_DIR/assets/branch_config.json"
{
  "branchSlug": "main",
  "branchName": "الفرع الرئيسي",
  "companyName": "شركة عطاء الغري للصرافة"
}
EOF

echo "[1/7] Generating R.java via aapt..."
aapt package -f -m \
    -J "$GEN_DIR" \
    -M "$APP_DIR/AndroidManifest.xml" \
    -S "$APP_DIR/res" \
    -I "$ANDROID_JAR"

echo "[2/7] Compiling Java source files (API Auto-Discovery + Anti-Hijack Validation)..."
javac -source 1.8 -target 1.8 \
    -bootclasspath "$ANDROID_JAR" \
    -d "$CLASSES_DIR" \
    "$GEN_DIR/com/ataarates/tv/R.java" \
    "$APP_DIR"/src/com/ataarates/tv/*.java

echo "[3/7] Generating classes.dex with dx..."
dx --dex --output="$BIN_DIR/classes.dex" "$CLASSES_DIR"

echo "[4/7] Packaging resources and bundled assets into APK..."
aapt package -f \
    -M "$APP_DIR/AndroidManifest.xml" \
    -S "$APP_DIR/res" \
    -A "$APP_DIR/assets" \
    -I "$ANDROID_JAR" \
    -F "$BIN_DIR/app.unsigned.apk"

echo "[5/7] Adding classes.dex to APK..."
(cd "$BIN_DIR" && aapt add app.unsigned.apk classes.dex)

echo "[6/7] Aligning APK with zipalign..."
zipalign -f -p 4 "$BIN_DIR/app.unsigned.apk" "$BIN_DIR/app.aligned.apk"

echo "[7/7] Signing APK with release keystore..."
KEYSTORE="$APP_DIR/release.keystore"
if [ ! -f "$KEYSTORE" ]; then
    echo "Creating new release keystore..."
    keytool -genkey -v \
        -keystore "$KEYSTORE" \
        -alias ataarates_tv \
        -keyalg RSA \
        -keysize 2048 \
        -validity 10000 \
        -storepass ataarates123 \
        -keypass ataarates123 \
        -dname "CN=ATAA Rates TV, OU=Display, O=Ataa Al-Ghari, L=Najaf, ST=Najaf, C=IQ"
fi

OUTPUT_APK="public/ATAA-Rates-TV.apk"
apksigner sign \
    --ks "$KEYSTORE" \
    --ks-key-alias ataarates_tv \
    --ks-pass pass:ataarates123 \
    --key-pass pass:ataarates123 \
    --v1-signing-enabled true \
    --v2-signing-enabled true \
    --v3-signing-enabled true \
    --out "$OUTPUT_APK" \
    "$BIN_DIR/app.aligned.apk"

cp "$OUTPUT_APK" "ATAA-Rates-TV.apk"
[ -d "dist" ] && cp "$OUTPUT_APK" "dist/ATAA-Rates-TV.apk" || true

echo "=== Verifying APK ==="
apksigner verify -v "$OUTPUT_APK"

echo "=== APK Successfully Built ==="
ls -lh "$OUTPUT_APK"
