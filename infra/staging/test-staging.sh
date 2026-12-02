#!/usr/bin/env bash
# Static checks for the staging set-up (p2stage fix1). Read-only: no Docker daemon needed.
#   bash infra/staging/test-staging.sh
set -uo pipefail
HERE=$(cd "$(dirname "$0")" && pwd); ROOT=$(cd "$HERE/../.." && pwd)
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
check 5 "restore failure does not stop the restart" "$HERE/deploy.sh" '|| echo "WARNING: pg_restore exited non-zero'
absent 4 "runbook has no bare compose command without --env-file" "$ROOT/docs/ops/STAGING.md" '^(COMPOSE_PROFILES=public )?docker compose (-f|logs|up)'
check 3 "runbook states sign-in is not possible yet" "$ROOT/docs/ops/STAGING.md" 'Sign-in does not work on staging yet'
absent 3 "runbook no longer says to read the code in the API log" "$ROOT/docs/ops/STAGING.md" 'Read the code in the API log'
bash "$HERE/deploy.sh" deploy >/dev/null 2>&1 && echo "ok   dry run deploy exits 0" || { echo "FAIL dry run deploy"; fail=1; }
exit $fail
