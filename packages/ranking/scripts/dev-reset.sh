#!/usr/bin/env bash
# Rebuild tonightly_b25 from zero and load the fixtures (about 10 s). Own database only.
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
bash "$here/db-create.sh" --fresh >/dev/null
(cd "$here/.." && npx tsx scripts/load-fixtures.ts)
