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
check 5 "restore failure does not stop the restart" "$HERE/deploy.sh" '|| echo "WARNING: pg_restore exited non-zero'
absent 4 "runbook has no bare compose command without --env-file" "$ROOT/docs/ops/STAGING.md" '^(COMPOSE_PROFILES=public )?docker compose (-f|logs|up)'
check 3 "runbook states how sign-in works" "$ROOT/docs/ops/STAGING.md" 'STAGING_SEED_SIGNIN=on'
check 44 "compose passes the seeded sign-in switch to the API" "$HERE/compose.yaml" 'STAGING_SEED_SIGNIN'
absent 3 "runbook no longer says to read the code in the API log" "$ROOT/docs/ops/STAGING.md" 'Read the code in the API log'
check r2-1 "web image keeps the brand tokens" "$HERE/web.Dockerfile.dockerignore" '!brand/tokens.json'
check r2-1 "web image installs the API's packages" "$HERE/web.Dockerfile" '--filter "@tonightly/web..." --filter "@tonightly/api..."'
# Tilly's free-host chain (plan/19 row 1.11): names only, empty by default, so staging starts as before.
for n in TILLY_MODEL_PROVIDER TILLY_MODEL_CHAIN GROQ_API_KEY CEREBRAS_API_KEY GEMINI_API_KEY TILLY_GROQ_MODEL TILLY_CEREBRAS_MODEL TILLY_GEMINI_MODEL TILLY_BOOKING_HOSTS; do
  check 1.11 "compose passes $n with an empty default" "$HERE/compose.yaml" "  $n: \${$n:-}"
  if grep -qxE -- "$n=" "$HERE/staging.env.example"; then echo "ok   [1.11] example lists $n with no value"; else echo "FAIL [1.11] example lists $n with no value"; fail=1; fi
done
absent 1.11 "no key value in the example" "$HERE/staging.env.example" '^(GROQ|CEREBRAS|GEMINI)_API_KEY=.+'
bash "$HERE/deploy.sh" deploy >/dev/null 2>&1 && echo "ok   dry run deploy exits 0" || { echo "FAIL dry run deploy"; fail=1; }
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
