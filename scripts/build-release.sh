#!/usr/bin/env bash
# Build de production de Xiao Swarm Attack pour un éditeur : vérifications, build Vite, zip.
# Usage : bash scripts/build-release.sh poki|crazygames          (vérifications + build + zip)
#         bash scripts/build-release.sh poki|crazygames --fast    (saute le test réseau et la simulation)
# Raccourcis : scripts/build-poki.sh, scripts/build-crazygames.sh (et les .bat à la racine).
set -euo pipefail

cd "$(dirname "$0")/.."
PUBLISHER="${1:-}"
case "$PUBLISHER" in
  poki)       ZIP_SCRIPT="zip";             OUT="poki-build.zip" ;;
  crazygames) ZIP_SCRIPT="zip:crazygames";  OUT="crazygames-build.zip" ;;
  *) echo "Usage : bash scripts/build-release.sh poki|crazygames [--fast]" >&2; exit 1 ;;
esac
FAST=0
[[ "${2:-}" == "--fast" ]] && FAST=1

step() { printf '\n\033[1;36m▶ %s\033[0m\n' "$1"; }

step "Typecheck (monorepo + pureté des simulations)"
npm run typecheck

if [[ $FAST -eq 0 ]]; then
  step "Simulation headless (royale, 9 bots, 60 s)"
  npm run sim:headless -- royale 9 60
  step "Test réseau hôte + client"
  npm run sim:net
fi

step "Build + zip $PUBLISHER"
npm run "$ZIP_SCRIPT" -w @xiao/swarm-attack

printf '\n\033[1;32m✔ Prêt : %s/%s\033[0m\n' "$(pwd)/games/xiao-swarm" "$OUT"
ls -lh "games/xiao-swarm/$OUT" 2>/dev/null || ls -lh "$OUT"
