#!/usr/bin/env bash
# Builds the warehouse's test world from zero, in tonightly_b32 only:
#   1. the database from every migration (bin/test-db.sh create),
#   2. the made-up Nairobi from @tonightly/fixtures, anchored at today (the seed command, then the loader),
#   3. six weeks of made-up activity (fixtures/activity.py).
# Then `bin/run.sh nightly` exports and builds the warehouse from it.
set -euo pipefail
here="$(cd "$(dirname "$0")/.." && pwd)"
repo="$(cd "$here/../.." && pwd)"
bash "$here/bin/test-db.sh" create
(cd "$repo/packages/fixtures" && pnpm -s seed --only json --anchor now --out "$here/.cache/world" >/dev/null)
python3 -c "import json,sys; print('\n'.join(u['first_name'] for u in json.load(open(sys.argv[1]))))" \
  "$here/.cache/world/json/users.json" > "$here/.cache/names.txt"
bash "$here/bin/run.sh" --python -c "
import os
from pathlib import Path
from fixtures.load_world import load, by_table
from fixtures.activity import generate
url = os.environ['WAREHOUSE_DATABASE_URL']
print('world:', by_table(load(url, Path('.cache/world/json'))))
print('activity:', generate(url))"
