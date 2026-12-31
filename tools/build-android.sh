#!/bin/sh
# Собирает приложение для Android: AAB для Google Play и APK для установки вручную (из того же AAB).
# В Ubuntu:  apt-get install aapt apksigner zipalign dalvik-exchange android-sdk-platform-23
# И два файла в ~/android-tools:
#   bundletool.jar    https://github.com/google/bundletool/releases  (bundletool-all-*.jar)
#   android-all.jar   https://repo1.maven.org/maven2/org/robolectric/android-all/14-robolectric-10818077/
# Подпись лежит в android/versta.keystore. Не теряйте и никому не отдавайте.
# Новая версия в Google Play: увеличьте номер, например  VERSION_CODE=3 VERSION_NAME=1.2 sh tools/build-android.sh
set -e
cd "$(dirname "$0")/.."
ROOT=$(pwd)
TOOLS=${ANDROID_TOOLS:-$HOME/android-tools}
JAR=${ANDROID_JAR:-/usr/lib/android-sdk/platforms/android-23/android.jar}
RES_JAR=$TOOLS/android-all.jar
BT=$TOOLS/bundletool.jar
VC=${VERSION_CODE:-2}
VN=${VERSION_NAME:-1.1}
T=$(mktemp -d)
trap 'rm -rf -- "${T:?}"' EXIT
mkdir "$T/assets" "$T/classes" "$T/module"
[ -f android/versta.keystore ] || { echo "Нет android/versta.keystore: возьмите его из своей копии проекта"; exit 1; }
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
aapt2 compile --dir android/res -o "$T/res.zip"
aapt2 link --proto-format -I "$RES_JAR" --manifest android/AndroidManifest.xml -A "$T/assets" \
  --min-sdk-version 24 --target-sdk-version 36 --version-code "$VC" --version-name "$VN" -o "$T/proto.apk" "$T/res.zip"
python3 - "$T" <<'PY'
import sys, zipfile
t = sys.argv[1]
with zipfile.ZipFile(t + '/proto.apk') as src, zipfile.ZipFile(t + '/module.zip', 'w', zipfile.ZIP_DEFLATED) as out:
    for n in src.namelist():
        out.writestr('manifest/AndroidManifest.xml' if n == 'AndroidManifest.xml' else n, src.read(n))
    out.write(t + '/classes.dex', 'dex/classes.dex')
PY
mkdir -p play
java -jar "$BT" build-bundle --modules="$T/module.zip" --output="$T/app.aab"
jarsigner -keystore android/versta.keystore -storepass versta-key -sigalg SHA256withRSA -digestalg SHA-256 "$T/app.aab" versta >/dev/null
cp "$T/app.aab" play/Poslednyaya-versta.aab
java -jar "$BT" build-apks --bundle=play/Poslednyaya-versta.aab --output="$T/app.apks" --mode=universal --overwrite \
  --ks=android/versta.keystore --ks-pass=pass:versta-key --ks-key-alias=versta
python3 - "$T/app.apks" "$ROOT/Poslednyaya-versta.apk" <<'PY'
import sys, zipfile
open(sys.argv[2], 'wb').write(zipfile.ZipFile(sys.argv[1]).read('universal.apk'))
PY
ls -la play/Poslednyaya-versta.aab Poslednyaya-versta.apk
