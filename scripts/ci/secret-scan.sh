#!/usr/bin/env bash
# Fail if a tracked file looks like it holds a real key. Free, no service needed.
set -euo pipefail
cd "$(dirname "$0")/../.."
pattern='AKIA[0-9A-Z]{16}|sk-ant-[A-Za-z0-9_-]{20,}|sk_live_[A-Za-z0-9]{10,}|-----BEGIN [A-Z ]*PRIVATE KEY-----|gh[pousr]_[A-Za-z0-9]{30,}|xox[baprs]-[A-Za-z0-9-]{10,}|AIza[0-9A-Za-z_-]{35}'
if git grep -nIE "$pattern" -- . ':!scripts/ci/secret-scan.sh' ; then
  echo "Possible secret found above. Remove it and rotate the key." >&2
  exit 1
fi
echo "No secret patterns found."
