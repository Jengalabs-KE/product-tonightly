#!/usr/bin/env bash
# Downloads the open boundary files into data/source/raw/ (not in git).
# Free, no account. Then run: node --experimental-strip-types scripts/extract-nairobi-wards.ts
set -euo pipefail
cd "$(dirname "$0")/../data/source"
mkdir -p raw
base=https://media.githubusercontent.com/media/wmgeolab/geoBoundaries/main/releaseData/gbOpen/KEN
for level in ADM1 ADM3; do
  curl -fsSL -o "raw/KEN-${level}.geojson" "${base}/${level}/geoBoundaries-KEN-${level}_simplified.geojson"
done
sha256sum raw/*.geojson
