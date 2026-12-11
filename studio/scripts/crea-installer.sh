#!/bin/zsh
# Crea gli installer di Orbinel Studio per Mac (.dmg, chip Apple e Intel) e Windows (.exe)
# e li copia in studio/installer. La versione è quella di app/package.json.
# Senza certificati: l'app per Mac è firmata ad-hoc (altrimenti sui Mac con chip Apple risulterebbe
# "danneggiata"), quella per Windows non è firmata. Chi la installa vede un avviso: vedi LEGGIMI.txt.
set -e
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
DEST="$ROOT/installer"
cd "$ROOT/app"
VER=$(node -p "require('./package.json').version")
OUT="$ROOT/installer-tmp"
rm -rf "$OUT"
npm run installer

APP="$OUT/mac-universal/Orbinel Studio.app"
codesign --force --deep -s - "$APP"
codesign --verify --deep --strict "$APP"
mkdir "$OUT/dmg-src"
cp -R "$APP" "$OUT/dmg-src/"
ln -s /Applications "$OUT/dmg-src/Applicazioni"
rm -f "$OUT/Orbinel-Studio-$VER-Mac.dmg"*
hdiutil create -volname "Orbinel Studio $VER" -srcfolder "$OUT/dmg-src" -ov -format UDZO "$OUT/Orbinel-Studio-$VER-Mac.dmg"

mkdir -p "$DEST"
cp "$OUT/Orbinel-Studio-$VER-Mac.dmg" "$OUT/Orbinel-Studio-$VER-Windows-Setup.exe" "$DEST/"
echo "Installer della versione $VER in: $DEST"
