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
#   rollback  go back to the previous images (and, with --restore-db, the last backup)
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
BACKUPS="${STAGING_BACKUPS_DIR:-$HERE/backups}"
KEEP_BACKUPS=${KEEP_BACKUPS:-7}

CMD=plan; APPLY=0; RESTORE_DB=0; RESTORE_FAILED=0
for a in "$@"; do
  case "$a" in
    --apply) APPLY=1 ;;
    --restore-db) RESTORE_DB=1 ;;
    plan|init|deploy|rollback|status|down) CMD=$a ;;
    -h|--help) sed -n 2,16p "$0"; exit 0 ;;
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

# Placeholders let `compose config` validate the file in a dry run without real values.
compose() {
  DATABASE_URL=${DATABASE_URL:-postgresql://unset@unset/unset} \
  SUPABASE_JWT_SECRET=${SUPABASE_JWT_SECRET:-unset} API_HASH_KEY=${API_HASH_KEY:-unset} \
  STAGING_TAG=${STAGING_TAG:-current} \
    docker compose -f "$HERE/compose.yaml" --project-directory "$HERE" "$@"
}
echo "Checking compose file (reads files only)..."
compose config -q && echo "    compose.yaml is valid."

mode=$([ "$APPLY" = 1 ] && echo "APPLY" || echo "DRY RUN")
echo "Command: $CMD   Mode: $mode   Front door: 127.0.0.1:$port   Database: $DB"

psql_admin() { docker exec -i "$DB_CONTAINER" psql -X -q -v ON_ERROR_STOP=1 -U supabase_admin "$@"; }
psql_owner() { docker exec -i "$DB_CONTAINER" psql -X -q -v ON_ERROR_STOP=1 -U postgres -d "$DB" "$@"; }

ensure_stack() {
  step "Check the server's Supabase stack is up and bound to 127.0.0.1"
  local state bind
  printf '    $ docker inspect %s --format {{.State.Status}}   (must say: running)\n' "$DB_CONTAINER"
  printf '    $ docker network inspect supabase_network_tonightly --format <host_binding_ipv4>   (must say: 127.0.0.1)\n'
  if [ "$APPLY" = 1 ]; then
    state=$(docker inspect "$DB_CONTAINER" --format '{{.State.Status}}' 2>&1) || die "cannot inspect $DB_CONTAINER: $state"
    [ "$state" = running ] || die "$DB_CONTAINER is '$state', not 'running'. Start the Supabase stack first. Nothing was changed."
    bind=$(docker network inspect supabase_network_tonightly --format '{{index .Options "com.docker.network.bridge.host_binding_ipv4"}}' 2>&1) \
      || die "cannot inspect network supabase_network_tonightly: $bind"
    [ "$bind" = 127.0.0.1 ] || die "network supabase_network_tonightly is bound to '${bind:-nothing}', not 127.0.0.1. Staging must not be reachable from outside. Nothing was changed."
    echo "    $DB_CONTAINER is running; the network is bound to 127.0.0.1."
  else printf '    (dry run: not run)\n'; fi
}

backup() {
  step "Back up $DB to infra/staging/backups/ (keep the last $KEEP_BACKUPS)"
  local f
  f="$BACKUPS/$DB-$(date -u +%Y%m%dT%H%M%SZ).dump"
  run mkdir -p "$BACKUPS"
  printf '    $ docker exec %s pg_dump -U postgres -Fc %s -d %s > %s (written as .partial, renamed on success)\n' "$DB_CONTAINER" "${SCHEMA_ARGS[*]}" "$DB" "${f#"$ROOT"/}"
  if [ "$APPLY" = 1 ]; then
    # A cut-off dump (Ctrl-C, killed shell) must not leave a .partial file: clear old ones, and remove ours on any exit.
    rm -f "$BACKUPS"/*.partial
    PARTIAL="$f.partial"
    trap 'rm -f "$PARTIAL"' EXIT
    trap 'exit 130' INT
    trap 'exit 143' TERM HUP
    if ! docker exec "$DB_CONTAINER" pg_dump -U postgres -Fc "${SCHEMA_ARGS[@]}" -d "$DB" > "$f.partial"; then
      die "backup failed; nothing was changed."
    fi
    mv "$f.partial" "$f"
    ls -1t "$BACKUPS"/*.dump 2>/dev/null | tail -n +$((KEEP_BACKUPS + 1)) | xargs -r rm --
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
      || die "migration $name failed; nothing after it ran. Roll back with: deploy.sh rollback --restore-db --apply"
    n=$((n + 1))
  done
  echo "    $n new migration(s) applied."
}

IMAGES=(plansy-staging-api plansy-staging-web)
RUNNING_IDS=()
# Called before the build: remember which images are running now (the build replaces :current).
note_running_images() {
  local img
  for img in "${IMAGES[@]}"; do
    RUNNING_IDS+=("$([ "$APPLY" = 1 ] && docker image inspect -f '{{.Id}}' "$img:current" 2>/dev/null || true)")
  done
}
# Called after a good build: the images that were running become :previous. A failed build never gets here,
# so :previous stays the last good rollback target.
keep_previous() {
  step "Keep the images that were running as :previous so rollback has something to go back to"
  local i img
  for i in "${!IMAGES[@]}"; do
    img=${IMAGES[$i]}
    printf '    $ docker image tag <running %s image> %s:previous (only if one was running)\n' "$img" "$img"
    if [ "$APPLY" = 1 ] && [ -n "${RUNNING_IDS[$i]:-}" ]; then
      docker image tag "${RUNNING_IDS[$i]}" "$img:previous"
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
    note_running_images
    # Build before touching the database: a failed build leaves staging exactly as it was.
    step "Build the API and web images from this checkout ($(git -C "$ROOT" rev-parse --short HEAD 2>/dev/null || echo unknown))"
    run compose build api web
    keep_previous
    backup
    migrate
    step "Start or replace the containers and wait for their health checks (front door on 127.0.0.1:$port only)"
    run compose up -d --remove-orphans --wait --wait-timeout 180
    step "Show status"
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
    if [ "$APPLY" = 1 ]; then
      for img in "${IMAGES[@]}"; do
        docker image inspect "$img:previous" >/dev/null 2>&1 \
          || die "no $img:previous image to go back to (this looks like the first deploy). Nothing was changed."
      done
    fi
    for img in "${IMAGES[@]}"; do run docker image tag "$img:previous" "$img:current"; done
    if [ "$RESTORE_DB" = 1 ]; then
      last=$(ls -1t "$BACKUPS"/*.dump 2>/dev/null | head -1 || true)
      step "Restore $DB from the newest backup (${last:+${last#"$ROOT"/}}${last:-none found})"
      [ "$APPLY" = 1 ] && [ -z "$last" ] && die "no backup in infra/staging/backups"
      printf '    $ docker exec -i %s pg_restore -U postgres --clean --if-exists --no-owner %s -d %s < newest backup\n' "$DB_CONTAINER" "${SCHEMA_ARGS[*]}" "$DB"
      if [ "$APPLY" = 1 ]; then
        compose stop api worker
        # --clean always reports a few "cannot drop" errors (checked on a throwaway copy): those are ignored.
        # Any other error means the restore is not trustworthy. Either way the containers are restarted below,
        # and a bad restore then ends the run with a non-zero exit.
        restore_out=$(docker exec -i "$DB_CONTAINER" pg_restore -U postgres --clean --if-exists --no-owner "${SCHEMA_ARGS[@]}" -d "$DB" < "$last" 2>&1) \
          && restore_rc=0 || restore_rc=$?
        errors=$(grep -E '^pg_restore: error:' <<<"$restore_out" || true)
        other_errors=$(grep -v 'cannot drop' <<<"$errors" || true)
        if [ "$restore_rc" -ne 0 ] && { [ -n "$other_errors" ] || [ -z "$errors" ]; }; then
          RESTORE_FAILED=1
          echo "    pg_restore reported problems other than \"cannot drop\":" >&2
          if [ -n "$other_errors" ]; then sed 's/^/      /' <<<"$other_errors" >&2; else sed 's/^/      /' <<<"$restore_out" >&2; fi
        else
          echo "    restore finished (only the usual \"cannot drop\" lines, if any)."
        fi
      else printf '    (dry run: not run)\n'; fi
    fi
    step "Restart the containers on the previous images (no rebuild)"
    run compose up -d --no-build --remove-orphans --wait --wait-timeout 180
    run compose ps
    [ "$RESTORE_FAILED" = 0 ] || die "the database restore reported errors (listed above). The containers were restarted, but the data may be half restored. Do not use staging until you have checked it, or restore again from an older backup in infra/staging/backups."
    ;;
  status)
    APPLY=1
    step "Containers and health (read-only)"
    run compose ps
    ;;
  down)
    step "Stop and remove the staging containers (database, images and backups stay)"
    run compose --profile public down
    ;;
esac

echo
if [ "$APPLY" = 1 ]; then echo "Done: $CMD."; else echo "Dry run finished: $step_no steps listed, nothing changed. Add --apply to run them."; fi
