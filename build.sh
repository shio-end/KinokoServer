#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")"
sdk=${SDK:-../sdk}
bt=${BUILD_TOOLS:-$sdk/android-15}
jar=${ANDROID_JAR:-$sdk/android-35/android.jar}
mkdir -p out
rm -rf out/classes out/*.apk out/*.dex
mkdir -p out/classes
"$bt/aapt2" compile --dir res -o out/res.zip
"$bt/aapt2" link -I "$jar" --manifest AndroidManifest.xml -A assets -o out/base.apk out/res.zip
if [ -f "$sdk/ecj.jar" ]; then
 java -jar "$sdk/ecj.jar" -proc:none -nowarn -8 -bootclasspath "$jar:$bt/core-lambda-stubs.jar" -d out/classes src/*.java
else
 javac -encoding UTF-8 -source 8 -target 8 -bootclasspath "$jar:$bt/core-lambda-stubs.jar" -d out/classes src/*.java
fi
"$bt/d8" --min-api 28 --lib "$jar" --output out $(find out/classes -name '*.class')
(cd out && zip -q base.apk classes*.dex)
mkdir -p out/lib/arm64-v8a
xz -dc lib/arm64-v8a/libcloudflared.so.xz >out/lib/arm64-v8a/libcloudflared.so
(cd out && zip -q base.apk lib/arm64-v8a/libcloudflared.so)
"$bt/zipalign" -f -p 4 out/base.apk out/aligned.apk
ks=${KEYSTORE:-out/kinoko.jks}
export KPASS=${KPASS:-$(cat out/localpass 2>/dev/null || (umask 077; openssl rand -hex 20 |tee out/localpass))}
test -f "$ks" || keytool -genkeypair -alias kinoko -keyalg RSA -keysize 3072 -validity 10000 -keystore "$ks" -storepass:env KPASS -dname "CN=Kinoko Cloud"
"$bt/apksigner" sign --ks "$ks" --ks-pass env:KPASS --out out/Kinoko-1.4.0.apk out/aligned.apk
"$bt/apksigner" verify --verbose out/Kinoko-1.4.0.apk
