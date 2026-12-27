#!/bin/bash
set -eu
cd "$(dirname "$0")/.."
mkdir -p out/tests
if test -f ../sdk/ecj.jar; then
 java -jar ../sdk/ecj.jar -proc:none -nowarn -8 -cp ../sdk/json.jar -d out/tests src/Server.java src/Accounts.java src/AppIcon.java src/Routes.java src/Exposure.java tests/NetworkCheck.java tests/AccountsCheck.java tests/Local.java
else
 javac -encoding UTF-8 -cp ../sdk/json.jar -d out/tests src/Server.java src/Accounts.java src/AppIcon.java src/Routes.java src/Exposure.java tests/NetworkCheck.java tests/AccountsCheck.java tests/Local.java
fi
java -cp out/tests:../sdk/json.jar app.oshi.kinoko.NetworkCheck
java -cp out/tests:../sdk/json.jar app.oshi.kinoko.AccountsCheck
ffmpeg -loglevel error -y -loop 1 -i "${TEST_STILL:-res/drawable-nodpi/icon.png}" -t 1 -vf "scale=960:-2,crop=560:316:400:0" -threads 1 -pix_fmt yuv420p out/sample.mp4
python tests/check.py
