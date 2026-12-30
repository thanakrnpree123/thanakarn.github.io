#!/bin/sh
# Tests the Blood code, then writes ../portal.wasm and ../index.html. Needs only Docker:
#   docker build -t blood-0.0.27 - < Dockerfile
#   sh build.sh
cd "$(dirname "$0")/.." || exit 1
root=$(pwd -W 2>/dev/null || pwd)
MSYS_NO_PATHCONV=1 exec docker run --rm --network none -v "$root:/work" -w /work/src "${BLOOD_IMAGE:-blood-0.0.27}" sh -ec '
    blood --db /tmp/db test portal
    blood --db /tmp/db build portal --target wasm32-unknown-unknown --emit cdylib --opt z --offline -o /tmp/portal.wasm
    blood --db /tmp/db build portal.main --dev -o /tmp/portal
    /tmp/portal > /tmp/index.html
    cp /tmp/portal.wasm /tmp/index.html ..
    ls -l ../portal.wasm ../index.html
'
