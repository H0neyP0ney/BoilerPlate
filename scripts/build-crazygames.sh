#!/usr/bin/env bash
# Build de production CrazyGames : vérifications, build Vite (--mode crazygames), zip. Voir scripts/build-release.sh.
# Usage : bash scripts/build-crazygames.sh          (vérifications + build + zip)
#         bash scripts/build-crazygames.sh --fast    (saute le test réseau et la simulation)
exec bash "$(dirname "$0")/build-release.sh" crazygames "$@"
