#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
version=1.5.0
name="Kinoko-Desktop-$version"
stage=out/desktop
mkdir -p "$stage/$name" downloads
export CGO_ENABLED=0 GOARCH=amd64
go test ./...
GOOS=linux go build -trimpath -buildvcs=false -ldflags="-s -w" -o "$stage/$name/kinoko" .
chmod 755 "$stage/$name/kinoko"
cp desktop/{README.md,GO-LICENSE} "$stage/$name/"
cp res/drawable-nodpi/icon.png "$stage/$name/Kinoko.png"
tar -C "$stage" -czf "downloads/$name-linux-x64.tar.gz" "$name/kinoko" "$name/Kinoko.png" "$name/README.md" "$name/GO-LICENSE"

# Bind the Android launcher artwork to a standard Windows icon resource.
magick res/drawable-nodpi/icon.png -define icon:auto-resize=256,128,64,48,32,16 "$stage/Kinoko.ico"
if ! command -v rsrc >/dev/null; then
 GOBIN="$PWD/$stage" go install github.com/akavel/rsrc@v0.10.2
 export PATH="$PWD/$stage:$PATH"
fi
resource=kinoko_windows_amd64.syso
trap 'rm -f "$resource"' EXIT
rsrc -arch amd64 -ico "$stage/Kinoko.ico" -o "$resource"
GOOS=windows go build -trimpath -buildvcs=false -ldflags="-s -w" -o "downloads/$name-windows-x64.exe" .
(cd downloads && sha256sum "$name-windows-x64.exe" "$name-linux-x64.tar.gz" >"$name-SHA256SUMS.txt")
