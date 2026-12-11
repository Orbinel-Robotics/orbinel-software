#!/bin/zsh
# Avvio di Orbinel Studio dal doppio clic: le app aperte dal Finder non vedono il PATH del Terminale.
export PATH="$HOME/.local/bin:/usr/local/bin:/opt/homebrew/bin:$PATH"
LOG="$HOME/Library/Logs/orbinel-studio.log"
cd "$(dirname "$0")/../app" || exit 1
echo "--- $(date) ---" >> "$LOG"
[ -d node_modules/electron ] || npm install --no-audit --no-fund >> "$LOG" 2>&1 || exit 1
# La finestra vive per conto suo: il lanciatore si chiude subito.
nohup ./node_modules/.bin/electron main.cjs >> "$LOG" 2>&1 &
