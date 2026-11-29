#!/usr/bin/env bash
# One command to load every Nairobi place from Overture Maps into the local database.
set -euo pipefail
cd "$(dirname "$0")"
exec bash bin/run.sh overture --area nairobi "$@"
