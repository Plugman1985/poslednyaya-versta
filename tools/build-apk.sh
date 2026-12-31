#!/bin/sh
# Собирает APK для Android. Нужны: node, JDK, aapt, dalvik-exchange, zipalign, apksigner, android.jar.
# В Ubuntu: apt-get install aapt apksigner zipalign dalvik-exchange android-sdk-platform-23
# Подпись лежит в android/versta.keystore. Не теряйте: без неё новая версия не встанет поверх старой.
set -e
cd "$(dirname "$0")/.."
ROOT=$(pwd)
JAR=${ANDROID_JAR:-/usr/lib/android-sdk/platforms/android-23/android.jar}
VC=${VERSION_CODE:-1}
VN=${VERSION_NAME:-1.0}
T=$(mktemp -d)
trap 'rm -rf "$T"' EXIT
mkdir "$T/assets" "$T/classes"
python3 tools/make_icon.py
node tools/build-single.mjs "$T/single.html" >/dev/null
python3 - "$T/single.html" "$T/assets/index.html" <<'PY'
import sys
s = open(sys.argv[1], encoding='utf-8').read()
mark = '<script type="importmap">'
assert s.count(mark) == 1
app = '<script>window.VERSTA_APP=1;Element.prototype.requestFullscreen=Element.prototype.webkitRequestFullscreen=undefined;</script>\n'
open(sys.argv[2], 'w', encoding='utf-8').write(s.replace(mark, app + mark))
PY
javac -nowarn -encoding UTF-8 -source 8 -target 8 -bootclasspath "$JAR" -d "$T/classes" android/src/app/versta/game/*.java
dalvik-exchange --dex --min-sdk-version=24 --output="$T/classes.dex" "$T/classes"
aapt package -f -M android/AndroidManifest.xml -S android/res -A "$T/assets" -I "$JAR" \
  --min-sdk-version 24 --target-sdk-version 34 --version-code "$VC" --version-name "$VN" -0 arsc -F "$T/raw.apk"
(cd "$T" && aapt add raw.apk classes.dex >/dev/null)
zipalign -f -p 4 "$T/raw.apk" "$T/aligned.apk"
[ -f android/versta.keystore ] || keytool -genkeypair -keystore android/versta.keystore -alias versta -keyalg RSA -keysize 2048 \
  -validity 10000 -storepass versta-key -keypass versta-key -dname "CN=Poslednyaya Versta" >/dev/null 2>&1
apksigner sign --ks android/versta.keystore --ks-pass pass:versta-key --out "$ROOT/Poslednyaya-versta.apk" "$T/aligned.apk"
rm -f "$ROOT/Poslednyaya-versta.apk.idsig"
ls -la "$ROOT/Poslednyaya-versta.apk"
