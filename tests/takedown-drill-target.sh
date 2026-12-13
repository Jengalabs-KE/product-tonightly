#!/usr/bin/env bash
# Checks the takedown drill's local-target guard (scripts/takedown-drill.sh).
# A fake psql first on PATH records every call. Every bypass must exit 2 and make no call, for both
# the drill URL and WAREHOUSE_DATABASE_URL. A plain local test URL must still reach psql.
# Only addresses that cannot connect are used (.example, 192.0.2.x).
set -uo pipefail

ROOT=$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)
SCRIPT="$ROOT/scripts/takedown-drill.sh"
WORK=$(mktemp -d)
trap 'rm -rf "$WORK"' EXIT
mkdir -p "$WORK/bin"
CALLS="$WORK/calls"
cat > "$WORK/bin/psql" <<EOF
#!/usr/bin/env bash
echo "psql \$*" >> "$CALLS"
exit 0
EOF
chmod +x "$WORK/bin/psql"

GOOD='postgresql://postgres:postgres@127.0.0.1:54322/postgres'
failures=0
total=0

# run_case <label> <expect: refuse|accept> <drill url> <warehouse url or ""> [VAR=value ...]
run_case() {
  local label=$1 expect=$2 url=$3 wh=$4
  shift 4
  : > "$CALLS"
  local rc
  env -u PGHOST -u PGHOSTADDR -u PGSERVICE -u PGSERVICEFILE -u WAREHOUSE_DATABASE_URL -u DRILL_DATABASE_URL \
      PATH="$WORK/bin:$PATH" WAREHOUSE_DATABASE_URL="$wh" "$@" \
      bash "$SCRIPT" "$url" > "$WORK/out" 2>&1
  rc=$?
  total=$((total + 1))
  if [ "$expect" = refuse ]; then
    if [ $rc -ne 2 ] || [ -s "$CALLS" ]; then
      echo "FAIL  $label (exit $rc, psql calls: $(wc -l < "$CALLS"))"
      failures=$((failures + 1))
    else
      echo "ok    $label"
    fi
  else
    if [ $rc -eq 2 ] || [ ! -s "$CALLS" ]; then
      echo "FAIL  $label (exit $rc, psql calls: $(wc -l < "$CALLS"))"
      sed 's/^/        /' "$WORK/out"
      failures=$((failures + 1))
    else
      echo "ok    $label"
    fi
  fi
}

BAD_URLS=(
  'postgresql://u:p@localhost:54322/postgres?host=db.drill-remote.example'
  'postgresql://u:p@localhost/tonightly_test?hostaddr=192.0.2.10'
  'postgresql://u:p@localhost/tonightly_test?service=remote'
  'postgresql://u:p@localhost/tonightly_test?sslmode=disable&hostaddr=192.0.2.10'
  'postgresql://u:p@localhost/tonightly_test?%68ost=db.drill-remote.example'
  'postgresql://u:p@localhost/tonightly_test?host%3Ddb.drill-remote.example'
  'postgresql://u:p@localhost/tonightly_test?sslmode=disable&sslmode=require'
  'postgresql://u:p@localhost/tonightly_test?sslmode=disable&&host=db.drill-remote.example'
  'postgresql://u:p@localhost/tonightly_test?HOST=db.drill-remote.example'
  'postgresql://u:p@localhost/tonightly_test?dbname=other'
  'postgresql://u:p@db.drill-remote.example:54322/postgres'
  'postgresql://u:p@192.0.2.10:54322/postgres'
  'postgresql:///tonightly_test'
)

for bad in "${BAD_URLS[@]}"; do
  run_case "drill URL refused: $bad" refuse "$bad" ""
  run_case "warehouse URL refused: $bad" refuse "$GOOD" "$bad"
done

for v in PGHOSTADDR PGSERVICE PGSERVICEFILE PGHOST; do
  run_case "env $v set, drill URL plain" refuse "$GOOD" "" "$v=192.0.2.10"
  run_case "env $v set, warehouse URL plain" refuse "$GOOD" "$GOOD" "$v=192.0.2.10"
done

run_case "plain local Supabase URL accepted" accept "$GOOD" ""
run_case "plain local test-name URL accepted" accept 'postgresql://u:p@localhost:5432/tonightly_test' ""
run_case "local URL with sslmode and connect_timeout accepted" accept \
  'postgresql://u:p@localhost:5432/tonightly_test?sslmode=disable&connect_timeout=5' ""
run_case "plain warehouse URL accepted" accept "$GOOD" 'postgresql://u:p@127.0.0.1:54322/tonightly_b32'

echo
echo "$((total - failures)) of $total cases as expected"
[ $failures -eq 0 ]
