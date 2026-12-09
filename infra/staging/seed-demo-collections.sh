#!/usr/bin/env bash
# Demo collections for staging, from our own open data. A person runs this on the server; no agent,
# no CI and not deploy.sh. The venues are NOT checked by a person, so running it is the founder's yes.
#
# DRY RUN IS THE DEFAULT.
#   bash infra/staging/seed-demo-collections.sh                 what it would do
#   bash infra/staging/seed-demo-collections.sh --apply         do it
#   bash infra/staging/seed-demo-collections.sh --undo --apply  remove every demo collection
#
# Only tonightly_staging (or --db tonightly_test... / tonightly_demo...) on this computer's Docker.
# What it fills and what it leaves alone: ops/tools/seed_demo_collections.py.
set -euo pipefail
ROOT=$(cd "$(dirname "$0")/../.." && pwd)
exec python3 "$ROOT/ops/tools/seed_demo_collections.py" "$@"
