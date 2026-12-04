#!/usr/bin/env bash
# Checks for the staging set-up.
#   bash infra/staging/test-staging.sh           static checks only; no Docker daemon needed
#   bash infra/staging/test-staging.sh --build   also builds both images for real (needs Docker;
#                                                run it on the server through the heavy-test gate).
# --build starts no container. It leaves two images tagged plansy-staging-{api,web}:test.
set -uo pipefail
HERE=$(cd "$(dirname "$0")" && pwd); ROOT=$(cd "$HERE/../.." && pwd)
BUILD=0
case "${1:-}" in
  "") ;;
  --build) BUILD=1 ;;
  *) echo "Unknown argument: $1" >&2; exit 2 ;;
esac
fail=0
check() { # check <finding> <description> <file> <fixed-string>
  if grep -qF -- "$4" "$3"; then echo "ok   [$1] $2"; else echo "FAIL [$1] $2 (missing: $4)"; fail=1; fi
}
absent() { # absent <finding> <description> <file> <regex>
  if grep -qE -- "$4" "$3"; then echo "FAIL [$1] $2 (found: $4)"; fail=1; else echo "ok   [$1] $2"; fi
}
for app in api web; do
  check 1 "$app install ignores build-script block" "$HERE/$app.Dockerfile" '--frozen-lockfile --config.strict-dep-builds=false'
  check 2 "$app builds its workspace packages" "$HERE/$app.Dockerfile" "pnpm --filter \"@tonightly/$app...\" build"
done
check 10 "web image owned by node" "$HERE/web.Dockerfile" 'COPY --from=build --chown=node:node /repo /repo'
check 5 "backup limited to app schemas" "$HERE/deploy.sh" 'pg_dump -U postgres -Fc "${SCHEMA_ARGS[@]}"'
check 5 "backup written as .partial" "$HERE/deploy.sh" '> "$f.partial"'
check 5 "restore limited to app schemas" "$HERE/deploy.sh" 'pg_restore -U postgres --clean --if-exists --no-owner "${SCHEMA_ARGS[@]}"'
absent 4 "runbook has no bare compose command without --env-file" "$ROOT/docs/ops/STAGING.md" '^(COMPOSE_PROFILES=public )?docker compose (-f|logs|up)'
check F2 "runbook explains how a tester signs in (seeded switch)" "$ROOT/docs/ops/STAGING.md" '**How a tester signs in.**'
check F2 "runbook names the seeded sign-in setting" "$ROOT/docs/ops/STAGING.md" '`STAGING_SEED_SIGNIN`'
absent F2 "runbook no longer says sign-in does not work" "$ROOT/docs/ops/STAGING.md" 'Sign-in does not work on staging yet'
absent F2 "runbook no longer says to read the code in the API log" "$ROOT/docs/ops/STAGING.md" 'Read the code in the API log|code is printed in the API log'
absent F2 "env example no longer says the code is printed in the API log" "$HERE/staging.env.example" 'prints the code in the API log'
check F2 "compose passes the seeded sign-in setting to the API" "$HERE/compose.yaml" 'STAGING_SEED_SIGNIN: ${STAGING_SEED_SIGNIN:-}'
check r2-1 "web image keeps the brand tokens" "$HERE/web.Dockerfile.dockerignore" '!brand/tokens.json'
check r2-1 "web image keeps the brand v2 tokens" "$HERE/web.Dockerfile.dockerignore" '!brand/v2/tokens.json'
check r2-1 "web image installs the API's packages" "$HERE/web.Dockerfile" '--filter "@tonightly/web..." --filter "@tonightly/api..." --filter "@tonightly/ranking..."'
check r2-1 "api image installs ranking (imported by path)" "$HERE/api.Dockerfile" '--filter "@tonightly/api..." --filter "@tonightly/ranking..."'
bash "$HERE/deploy.sh" deploy >/dev/null 2>&1 && echo "ok   dry run deploy exits 0" || { echo "FAIL dry run deploy"; fail=1; }

# ---- Behaviour checks with a stand-in docker (never the real one; no Docker daemon needed) ----
DEPLOY_SH=${DEPLOY_SH:-$HERE/deploy.sh}
SB=$(mktemp -d)
trap 'rm -rf "$SB"' EXIT
mkdir -p "$SB/bin"
cp "$HERE/test-fake-docker.sh" "$SB/bin/docker"; chmod +x "$SB/bin/docker"
# Made-up values only.
printf 'DATABASE_URL=postgresql://made:up@db.invalid/x\nSUPABASE_JWT_SECRET=%s\nAPI_HASH_KEY=%s\n' \
  "$(printf 'a%.0s' {1..40})" "$(printf 'b%.0s' {1..40})" > "$SB/env"
# fake_run <deploy args...>: runs deploy.sh against the stand-in; sets OUT and RC. FAKE_* variables pass through.
fake_run() {
  OUT=$(PATH="$SB/bin:$PATH" STAGING_ENV_FILE="$SB/env" STAGING_BACKUPS_DIR="$SB/backups" FAKE_DIR="$SB/fake" \
    bash "$DEPLOY_SH" "$@" </dev/null 2>&1); RC=$?
}
fake_reset() { rm -rf "$SB/fake" "$SB/backups"; mkdir -p "$SB/fake/images" "$SB/backups"; }
fake_img() { echo "$2" > "$SB/fake/images/$1"; } # fake_img plansy-staging-api@current OLD
fake_calls() { cat "$SB/fake/calls.log" 2>/dev/null; }
expect() { # expect <finding> <description> <condition: 0 = true>
  if [ "$3" = 0 ]; then echo "ok   [$1] $2"; else echo "FAIL [$1] $2"; fail=1; fi
}
[ "$(PATH="$SB/bin:$PATH" command -v docker)" = "$SB/bin/docker" ] && echo "ok   stand-in docker is first on PATH" || { echo "FAIL stand-in docker not first"; fail=1; }

# F5: the stack check stops an apply when the database is down or the network is not on 127.0.0.1.
fake_reset; FAKE_DB_STATE=exited fake_run deploy --apply
[ "$RC" -ne 0 ] && grep -q "not 'running'" <<<"$OUT" && ! fake_calls | grep -q ' build'; expect F5 "stopped database container stops the deploy before any build" $?
fake_reset; FAKE_NET_BIND=0.0.0.0 fake_run deploy --apply
[ "$RC" -ne 0 ] && grep -q "not 127.0.0.1" <<<"$OUT" && ! fake_calls | grep -q ' build'; expect F5 "network not on 127.0.0.1 stops the deploy before any build" $?
fake_reset; fake_run deploy --apply
[ "$RC" -eq 0 ] && grep -q "Done: deploy" <<<"$OUT"; expect F5 "healthy stack lets a deploy finish" $?

# F6: the health step really waits for health.
fake_calls | grep -q 'compose.* up -d .*--wait'; expect F6 "deploy starts the containers with --wait (waits for the health check)" $?
absent F6 "no step claims a health wait while only running ps" "$DEPLOY_SH" 'Wait for the API health check, then show status'

# F1: a restore ignores only the known "cannot drop" errors; anything else restarts the containers, then fails.
printf 'pg_restore: error: could not execute query: ERROR:  cannot drop schema public because other objects depend on it\nCommand was: DROP SCHEMA public;\npg_restore: warning: errors ignored on restore: 1\n' > "$SB/restore-ok.txt"
printf '%s\npg_restore: error: could not execute query: ERROR:  relation "places" already exists\nCommand was: CREATE TABLE public.places ();\npg_restore: warning: errors ignored on restore: 2\n' \
  "$(head -1 "$SB/restore-ok.txt")" > "$SB/restore-bad.txt"
restore_setup() {
  fake_reset; fake_img plansy-staging-api@previous GOOD-api; fake_img plansy-staging-web@previous GOOD-web
  echo data > "$SB/backups/tonightly_staging-20300101T000000Z.dump"
}
restore_setup; FAKE_RESTORE_OUT="$SB/restore-ok.txt" FAKE_RESTORE_RC=1 fake_run rollback --restore-db --apply
[ "$RC" -eq 0 ] && grep -q "Done: rollback" <<<"$OUT" && ! grep -qiE 'warning|problems' <<<"$OUT"; expect F1 "a restore with only 'cannot drop' errors ends with exit 0 and no warning" $?
restore_setup; FAKE_RESTORE_OUT="$SB/restore-bad.txt" FAKE_RESTORE_RC=1 fake_run rollback --restore-db --apply
[ "$RC" -ne 0 ] && grep -q 'already exists' <<<"$OUT" && grep -q 'restore reported errors' <<<"$OUT" && ! grep -q "Done: rollback" <<<"$OUT" \
  && fake_calls | grep -q 'compose.* up -d --no-build'; expect F1 "any other restore error restarts the containers, then exits non-zero with a message" $?

# F3: no .partial backup file is left behind.
fake_reset; FAKE_PGDUMP=fail fake_run deploy --apply
[ "$RC" -ne 0 ] && [ -z "$(find "$SB/backups" -name '*.partial')" ] && [ -z "$(find "$SB/backups" -name '*.dump')" ]; expect F3 "a failed dump leaves no .partial and no .dump" $?
fake_reset; FAKE_PGDUMP="kill" fake_run deploy --apply
[ "$RC" -ne 0 ] && [ -z "$(find "$SB/backups" -name '*.partial')" ]; expect F3 "a dump cut off by a kill signal leaves no .partial" $?
fake_reset; echo stale > "$SB/backups/tonightly_staging-20200101T000000Z.dump.partial"
fake_run deploy --apply
[ "$RC" -eq 0 ] && [ -z "$(find "$SB/backups" -name '*.partial')" ] && [ -n "$(find "$SB/backups" -name '*.dump')" ]; expect F3 "an old .partial is removed and a good dump is kept" $?

# F4: :previous is set only after a good build, and rollback needs one.
fake_reset; fake_img plansy-staging-api@current OLD-api; fake_img plansy-staging-web@current OLD-web
fake_img plansy-staging-api@previous GOOD-api; fake_img plansy-staging-web@previous GOOD-web
FAKE_BUILD_FAIL=1 fake_run deploy --apply
[ "$RC" -ne 0 ] && [ "$(cat "$SB/fake/images/plansy-staging-api@previous")" = GOOD-api ] && [ "$(cat "$SB/fake/images/plansy-staging-web@previous")" = GOOD-web ]; expect F4 "a failed build leaves :previous as it was" $?
fake_reset; fake_img plansy-staging-api@current OLD-api; fake_img plansy-staging-web@current OLD-web
fake_img plansy-staging-api@previous GOOD-api; fake_img plansy-staging-web@previous GOOD-web
fake_run deploy --apply
[ "$RC" -eq 0 ] && [ "$(cat "$SB/fake/images/plansy-staging-api@previous")" = OLD-api ] && [ "$(cat "$SB/fake/images/plansy-staging-web@previous")" = OLD-web ]; expect F4 "a good build moves :previous to the image that was running" $?
fake_reset
fake_run rollback --apply
[ "$RC" -ne 0 ] && grep -q "no plansy-staging-api:previous image" <<<"$OUT" && ! fake_calls | grep -qE 'image tag|compose.* up'; expect F4 "rollback with no :previous stops with a plain message and changes nothing" $?
# The real proof: Docker builds each image from the context its .dockerignore leaves.
if [ "$BUILD" = 1 ]; then
  for app in api web; do
    if docker build --progress=plain -f "$HERE/$app.Dockerfile" -t "plansy-staging-$app:test" \
      --build-arg PUBLIC_API_URL=http://127.0.0.1:5188/_api \
      --build-arg PUBLIC_SITE_URL=http://127.0.0.1:5188 "$ROOT"; then
      echo "ok   [r2-1] $app image builds"
    else
      echo "FAIL [r2-1] $app image does not build"; fail=1
    fi
  done
fi
exit $fail
