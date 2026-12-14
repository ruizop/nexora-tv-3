#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
for d in "$HOME/tizen-studio/tools" "$HOME/tizen-studio/tools/ide/bin" "$HOME/Library/Android/sdk/platform-tools" /opt/homebrew/bin /usr/local/bin; do export PATH="$d:$PATH"; done
if [ -s "$HOME/.nvm/nvm.sh" ]; then . "$HOME/.nvm/nvm.sh"; fi
for tool in node npm tizen sdb; do command -v "$tool" >/dev/null || { echo "No se encuentra $tool. Revisa la instalación y PATH."; exit 1; }; done
if [ "$#" -lt 2 ]; then echo "Uso: bash scripts/install-samsung.sh DESTINO PERFIL"; sdb devices; tizen security-profiles list; exit 2; fi
DEST="$1"; PROFILE="$2"
npm ci
npm run build
tizen package -t wgt -s "$PROFILE" -- dist-tizen
WGT="$(find dist-tizen -maxdepth 1 -name '*.wgt' -type f -print -quit)"
[ -n "$WGT" ] || { echo "No se generó el WGT"; exit 1; }
tizen install -t "$DEST" --name "$(basename "$WGT")" -- dist-tizen
tizen run -t "$DEST" -p NexoraTv01.Nexora
