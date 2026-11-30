#!/usr/bin/env bash
# Serves lake/scorecard on 127.0.0.1:5188 (the warehouse's preview port). Prints the PID; stop only that PID.
set -euo pipefail
here="$(cd "$(dirname "$0")/.." && pwd)"
dir="${WAREHOUSE_LAKE:-$here/lake}/scorecard"
[ -f "$dir/index.html" ] || { echo "no scorecard yet: run bin/run.sh nightly" >&2; exit 1; }
nohup python3 -m http.server 5188 --bind 127.0.0.1 --directory "$dir" >/dev/null 2>&1 &
echo "scorecard on http://127.0.0.1:5188/ (pid $!)"
