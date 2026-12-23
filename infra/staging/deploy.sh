#!/usr/bin/env bash
# Plansy staging on jenga-cloud. A person runs this on the server; no agent and no CI does.
#
# DRY RUN IS THE DEFAULT. Without --apply it prints each step and changes nothing: no build,
# no container, no database, no network call. Only `docker compose config` runs, which reads files.
#
#   bash infra/staging/deploy.sh [command] [--apply]
#
#   plan      (default) list every step of a deploy
#   init      first time only: build the tonightly_staging database from every migration
#   deploy    back up, apply new migrations, build images, start or replace the containers
#   rollback  go back to the previous images. The database is never touched: to restore it, use
#             infra/monitoring/restore.sh (docs/runbooks/restore.md)
#   status    show containers and their health (read-only; runs even without --apply)
#   down      stop the staging containers (the database and backups stay)
set -euo pipefail

ROOT=$(cd "$(dirname "$0")/../.." && pwd)
HERE="$ROOT/infra/staging"
ENV_FILE="${STAGING_ENV_FILE:-$HERE/.env.staging}"
DB=tonightly_staging
DB_CONTAINER=${SUPABASE_DB_CONTAINER:-supabase_db_tonightly}
# Only our own schemas are backed up and restored. The Supabase-owned ones (auth, storage, realtime,
# vault) belong to other roles, so a restore as postgres would stop on "must be owner".
APP_SCHEMAS=(public private pseudo ranking wh_export staging_ops)
SCHEMA_ARGS=(); for s in "${APP_SCHEMAS[@]}"; do SCHEMA_ARGS+=(-n "$s"); done
BACKUPS="${STAGING_BACKUPS:-$HERE/backups}"
KEEP_BACKUPS=${KEEP_BACKUPS:-7}
# The dumps are not encrypted, so somebody who deletes their account stays readable in them: they go soon.
# nightly-backup.sh removes them by the same rule, for weeks without a deploy.
DUMP_KEEP_DAYS=${DUMP_KEEP_DAYS:-7}
[[ "$DUMP_KEEP_DAYS" =~ ^[0-9]+$ ]] && [ "$DUMP_KEEP_DAYS" -ge 1 ] && [ "$DUMP_KEEP_DAYS" -le 30 ] || { echo "STOP: DUMP_KEEP_DAYS must be 1 to 30." >&2; exit 2; }

CMD=plan; APPLY=0
for a in "$@"; do
  case "$a" in
    --apply) APPLY=1 ;;
    --restore-db)
      echo "STOP: --restore-db is gone. It wrote over the live database and brought deleted people back. Nothing was changed." >&2
      echo "To restore the database: bash infra/monitoring/restore.sh (into an empty database), step by step in docs/runbooks/restore.md." >&2
      echo "To go back to the previous images only: bash infra/staging/deploy.sh rollback" >&2
      exit 2 ;;
    plan|init|deploy|rollback|status|down) CMD=$a ;;
    -h|--help) sed -n 2,15p "$0"; exit 0 ;;
    *) echo "Unknown argument: $a (see --help)" >&2; exit 2 ;;
  esac
done
[ "$CMD" = plan ] && APPLY=0

step_no=0
step() { step_no=$((step_no + 1)); printf '\n[%d] %s\n' "$step_no" "$1"; }
# run: print the command; execute it only with --apply.
run() {
  printf '    $ %s\n' "$*"
  if [ "$APPLY" = 1 ]; then "$@"; else printf '    (dry run: not run)\n'; fi
}
die() { echo "STOP: $*" >&2; exit 1; }

# ---- Checks (read-only, always run) ----
if [ -f "$ENV_FILE" ]; then
  ENV_SRC="$ENV_FILE"
else
  [ "$APPLY" = 1 ] && die "$ENV_FILE is missing. Copy staging.env.example and fill it (docs/ops/STAGING.md step 3)."
  ENV_SRC="$HERE/staging.env.example"
  echo "Note: $ENV_FILE not found; the dry run reads staging.env.example instead (names only)."
fi
# Read settings without printing them. Only names are ever shown.
set -a; # shellcheck disable=SC1090
. "$ENV_SRC"; set +a
port=${STAGING_PORT:-5188}
[[ "$port" =~ ^518[0-9]$ ]] || die "STAGING_PORT must be 5180-5189 (repo rule 6)."
missing=()
for v in DATABASE_URL SUPABASE_JWT_SECRET API_HASH_KEY; do [ -n "${!v:-}" ] || missing+=("$v"); done
if [ ${#missing[@]} -gt 0 ]; then
  [ "$APPLY" = 1 ] && [ "$CMD" != status ] && [ "$CMD" != down ] && die "set ${missing[*]} in $ENV_FILE"
  echo "Note: not set yet: ${missing[*]} (fine for a dry run)."
fi
for v in SUPABASE_JWT_SECRET API_HASH_KEY; do
  val=${!v:-}
  if [ -n "$val" ] && [ ${#val} -lt 32 ]; then die "$v must be 32+ characters"; fi
done

# ---- Any public link (docs/ops/STAGING.md steps 7 and 8). "*" turns on every profile. ----
# Without the guest secret all guests behind the link share one set of limits, so one can use them up for all.
# Docker ignores spaces around a profile's name and starts it, so the checks below read the list without them.
profiles=${COMPOSE_PROFILES:-}; profiles=${profiles//[[:space:]]/}
if [[ ",$profiles," =~ ,(public|fixed-link|\*), ]]; then
  guest_secret=${GUEST_GATEWAY_SECRET:-}
  if [ ${#guest_secret} -lt 32 ]; then
    echo "Public link not ready: GUEST_GATEWAY_SECRET must be set, 32+ characters (openssl rand -hex 32, typed on the server), so each guest is counted by their own address"
    if [ "$APPLY" = 1 ] && { [ "$CMD" = deploy ] || [ "$CMD" = rollback ]; }; then die "set GUEST_GATEWAY_SECRET in $ENV_FILE (docs/ops/STAGING.md step 3)."; fi
  fi
fi

# ---- Fixed test link (docs/ops/STAGING.md step 8). Without the profile nothing here runs. ----
# "*" turns on every profile, so it counts as fixed-link too.
if [[ ",$profiles," == *,fixed-link,* || ",$profiles," == *,'*',* ]]; then
  fixed_wrong=()
  # Staff routes must need a header the public path never adds (apps/api/src/lib/http.ts).
  staff_secret=${STAFF_GATEWAY_SECRET:-}
  [ ${#staff_secret} -ge 32 ] \
    || fixed_wrong+=("STAFF_GATEWAY_SECRET must be set, 32+ characters (openssl rand -hex 32, typed on the server), so staff tools are not reachable through the public link")
  [[ "${STAGING_FIXED_HOST:-}" =~ ^[A-Za-z0-9.-]+\.[A-Za-z]{2,}$ ]] \
    || fixed_wrong+=("STAGING_FIXED_HOST must be a bare host name, with no https:// and no slash")
  [ "${STAGING_FIXED_BIND:-}" = 0.0.0.0 ] \
    || fixed_wrong+=("STAGING_FIXED_BIND must be 0.0.0.0, typed only after Nilay's yes")
  [ "${STAGING_PUBLIC_URL:-}" = "https://${STAGING_FIXED_HOST:-}" ] \
    || fixed_wrong+=("STAGING_PUBLIC_URL must be https:// followed by STAGING_FIXED_HOST")
  if [ ${#fixed_wrong[@]} -gt 0 ]; then
    printf 'Fixed link not ready: %s\n' "${fixed_wrong[@]}"
    # Every real command that starts containers is refused, not only deploy.
    if [ "$APPLY" = 1 ] && { [ "$CMD" = deploy ] || [ "$CMD" = rollback ]; }; then die "fix the fixed-link lines in $ENV_FILE (step 8)."; fi
  fi
  if [ "${STAGING_SEED_SIGNIN:-}" = on ]; then
    echo "WARNING: public link with STAGING_SEED_SIGNIN=on: anyone with the link can sign in as any number. Test data only."
  fi
fi

# Placeholders let `compose config` validate the file in a dry run without real values.
compose() {
  DATABASE_URL=${DATABASE_URL:-postgresql://unset@unset/unset} \
  SUPABASE_JWT_SECRET=${SUPABASE_JWT_SECRET:-unset} API_HASH_KEY=${API_HASH_KEY:-unset} \
  STAGING_TAG=${STAGING_TAG:-current} \
    docker compose -p plansy-staging -f "$HERE/compose.yaml" --project-directory "$HERE" "$@"
}
echo "Checking compose file (reads files only)..."
compose config -q && echo "    compose.yaml is valid."

mode=$([ "$APPLY" = 1 ] && echo "APPLY" || echo "DRY RUN")
echo "Command: $CMD   Mode: $mode   Front door: 127.0.0.1:$port   Database: $DB"

psql_admin() { docker exec -i "$DB_CONTAINER" psql -X -q -v ON_ERROR_STOP=1 -U supabase_admin "$@"; }
psql_owner() { docker exec -i "$DB_CONTAINER" psql -X -q -v ON_ERROR_STOP=1 -U postgres -d "$DB" "$@"; }

ensure_stack() {
  step "Check the server's Supabase stack is up and bound to 127.0.0.1"
  run docker inspect "$DB_CONTAINER" --format '{{.State.Status}}'
  run docker network inspect supabase_network_tonightly --format '{{index .Options "com.docker.network.bridge.host_binding_ipv4"}}'
}

backup() {
  step "Back up $DB to infra/staging/backups/ (owner-only; keep the last $KEEP_BACKUPS, none older than $DUMP_KEEP_DAYS days)"
  local f
  f="$BACKUPS/$DB-$(date -u +%Y%m%dT%H%M%SZ).dump"
  run mkdir -p "$BACKUPS"
  printf '    $ docker exec %s pg_dump -U postgres -Fc %s -d %s > %s (written as .partial, renamed on success)\n' "$DB_CONTAINER" "${SCHEMA_ARGS[*]}" "$DB" "${f#"$ROOT"/}"
  if [ "$APPLY" = 1 ]; then
    chmod 700 "$BACKUPS"
    ( umask 077; : > "$f.partial" ) || die "cannot write to $BACKUPS; nothing was changed."
    if ! docker exec "$DB_CONTAINER" pg_dump -U postgres -Fc "${SCHEMA_ARGS[@]}" -d "$DB" > "$f.partial"; then
      rm -f "$f.partial"; die "backup failed; nothing was changed."
    fi
    mv "$f.partial" "$f"
    ls -1t "$BACKUPS"/*.dump 2>/dev/null | tail -n +$((KEEP_BACKUPS + 1)) | xargs -r rm --
    find "$BACKUPS" -maxdepth 1 -type f \( -name '*.dump' -o -name '*.dump.partial' \) -mtime +"$((DUMP_KEEP_DAYS - 1))" -delete
    find "$BACKUPS" -maxdepth 1 -type f -name '*.dump' -exec chmod 600 {} +
  else printf '    (dry run: not run)\n'; fi
}

migrate() {
  step "Apply new migrations from supabase/migrations to $DB (each once, in order, recorded in staging_ops.applied)"
  local files=("$ROOT"/supabase/migrations/*.sql)
  echo "    ${#files[@]} migration files in the repo."
  if [ "$APPLY" = 0 ]; then
    printf '    $ for each file not in staging_ops.applied: psql -U postgres -d %s < file; record it\n    (dry run: not run)\n' "$DB"
    return
  fi
  psql_owner -c "create schema if not exists staging_ops; create table if not exists staging_ops.applied (name text primary key, applied_at timestamptz not null default now())" >/dev/null
  local done_list n=0
  done_list=$(psql_owner -tA -c "select name from staging_ops.applied")
  for f in "${files[@]}"; do
    local name; name=$(basename "$f")
    grep -qxF "$name" <<<"$done_list" && continue
    echo "    applying $name"
    { echo "begin;"; cat "$f"; echo; echo "insert into staging_ops.applied(name) values ('$name');"; echo "commit;"; } | psql_owner >/dev/null \
      || die "migration $name failed; nothing after it ran and its own changes were undone. The running containers are still the old version. If the data is damaged, restore into an empty database with infra/monitoring/restore.sh (docs/runbooks/restore.md)."
    n=$((n + 1))
  done
  echo "    $n new migration(s) applied."
}

tag_images() {
  step "Keep the running images as :previous so rollback has something to go back to"
  for img in plansy-staging-api plansy-staging-web; do
    printf '    $ docker image tag %s:current %s:previous (if :current exists)\n' "$img" "$img"
    if [ "$APPLY" = 1 ] && docker image inspect "$img:current" >/dev/null 2>&1; then
      docker image tag "$img:current" "$img:previous"
    fi
  done
  [ "$APPLY" = 1 ] || printf '    (dry run: not run)\n'
}

case "$CMD" in
  plan|deploy)
    [ "$CMD" = plan ] && echo "Steps of a deploy (nothing is changed):"
    ensure_stack
    step "Check the staging database exists (if not: run 'init' first)"
    printf '    $ psql: select 1 from pg_database where datname = %s\n' "'$DB'"
    if [ "$APPLY" = 1 ]; then
      [ -n "$(psql_admin -tA -d postgres -c "select 1 from pg_database where datname = '$DB'")" ] \
        || die "$DB does not exist. Run: bash infra/staging/deploy.sh init --apply"
    else printf '    (dry run: not run)\n'; fi
    tag_images
    # Build before touching the database: a failed build leaves staging exactly as it was.
    step "Build the API and web images from this checkout ($(git -C "$ROOT" rev-parse --short HEAD 2>/dev/null || echo unknown))"
    run compose build api web
    backup
    migrate
    step "Start or replace the containers (front door on 127.0.0.1:$port only)"
    run compose up -d --remove-orphans
    # The Caddyfile is a mounted file: a running front door keeps the old one until it is replaced.
    step "Replace the front door so it reads this checkout's Caddyfile"
    run compose up -d --no-deps --force-recreate front
    step "Wait for the API health check, then show status"
    run compose ps
    ;;
  init)
    ensure_stack
    step "Refuse if $DB already exists (init never overwrites staging)"
    if [ "$APPLY" = 1 ]; then
      exists=$(psql_admin -tA -d postgres -c "select 1 from pg_database where datname = '$DB'")
      [ -z "$exists" ] || die "$DB already exists. Use 'deploy'. To start over, drop it by hand after a backup."
    else printf '    (dry run: not run)\n'; fi
    step "Build $DB from every migration (reuses apps/api/scripts/test-db.sh with TEST_DB_NAME=$DB)"
    run env TEST_DB_NAME="$DB" bash "$ROOT/apps/api/scripts/test-db.sh"
    step "Record every migration as applied, so 'deploy' only runs new ones"
    printf '    $ insert every supabase/migrations file name into staging_ops.applied\n'
    if [ "$APPLY" = 1 ]; then
      { echo "create schema if not exists staging_ops; create table if not exists staging_ops.applied (name text primary key, applied_at timestamptz not null default now());"
        for f in "$ROOT"/supabase/migrations/*.sql; do echo "insert into staging_ops.applied(name) values ('$(basename "$f")') on conflict do nothing;"; done
      } | psql_owner >/dev/null
    else printf '    (dry run: not run)\n'; fi
    ;;
  rollback)
    step "Point :current back at :previous for both images"
    for img in plansy-staging-api plansy-staging-web; do run docker image tag "$img:previous" "$img:current"; done
    step "Restart the containers on the previous images (no rebuild)"
    run compose up -d --no-build --remove-orphans
    run compose ps
    ;;
  status)
    APPLY=1
    step "Containers and health (read-only)"
    run compose ps
    ;;
  down)
    step "Stop and remove the staging containers (database, images and backups stay)"
    run compose --profile public --profile fixed-link down
    ;;
esac

echo
if [ "$APPLY" = 1 ]; then echo "Done: $CMD."; else echo "Dry run finished: $step_no steps listed, nothing changed. Add --apply to run them."; fi
