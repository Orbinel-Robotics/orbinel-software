#!/bin/zsh
# Crea "Orbinel Studio.app" in Applicazioni: un'icona da aprire con doppio clic (o da Spotlight / Dock)
# che lancia scripts/avvia-app.sh. Come TALOS.app.
set -e
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
APP="/Applications/Orbinel Studio.app"
[ -d "$APP" ] && mv "$APP" "$(mktemp -d)/"  # la versione precedente finisce in una cartella temporanea
osacompile -o "$APP" -e "try
  do shell script \"/bin/zsh \" & quoted form of \"$ROOT/scripts/avvia-app.sh\"
on error
  display alert \"Orbinel Studio non è partito\" message \"Guarda il registro in ~/Library/Logs/orbinel-studio.log\" as critical
end try"
# icona: dal PNG del marchio a .icns; sui macOS recenti l'icona dell'applet sta in Assets.car, che va tolto
SET="$(mktemp -d)/studio.iconset"; mkdir -p "$SET"
for s in 16 32 128 256 512; do
  sips -z $s $s "$ROOT/app/icona-512.png" --out "$SET/icon_${s}x${s}.png" >/dev/null
  sips -z $((s*2)) $((s*2)) "$ROOT/app/icona-512.png" --out "$SET/icon_${s}x${s}@2x.png" >/dev/null
done
iconutil -c icns "$SET" -o "$APP/Contents/Resources/applet.icns"
mv "$APP/Contents/Resources/Assets.car" "$SET/" 2>/dev/null || true
/usr/libexec/PlistBuddy -c "Delete :CFBundleIconName" "$APP/Contents/Info.plist" 2>/dev/null || true
codesign --force --deep -s - "$APP" 2>/dev/null
touch "$APP"
echo "Creata $APP"
