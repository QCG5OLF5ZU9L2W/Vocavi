#!/bin/sh
# Builds the upload package for addons.mozilla.org: dist/vocavi-firefox-<version>.zip
set -e
cd "$(dirname "$0")"
VERSION=$(sed -n 's/.*"version": *"\([^"]*\)".*/\1/p' extension/manifest.json | head -1)
mkdir -p dist
OUT="dist/vocavi-firefox-$VERSION.zip"
rm -f "$OUT"
[ -f LICENSE ] && cp LICENSE extension/LICENSE
(cd extension && zip -qr -X "../$OUT" . -x '.*')
rm -f extension/LICENSE
echo "$OUT"
