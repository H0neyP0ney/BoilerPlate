#!/usr/bin/env bash
# Build de production Poki : vérifications, build Vite, zip. Voir scripts/build-release.sh.
# Usage : bash scripts/build-poki.sh          (vérifications + build + zip)
#         bash scripts/build-poki.sh --fast    (saute le test réseau et la simulation)
exec bash "$(dirname "$0")/build-release.sh" poki "$@"
