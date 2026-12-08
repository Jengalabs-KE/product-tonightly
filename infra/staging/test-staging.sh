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
bash "$HERE/deploy.sh" deploy >/dev/null 2>&1 && echo "ok   dry run deploy exits 0" || { echo "FAIL dry run deploy"; fail=1; }

# ---- Fixed test link (T17). Only `docker compose config` and dry runs: nothing is started. ----
tmp=$(mktemp -d); trap 'rm -rf "$tmp"' EXIT
t17() { # t17 <description> <command...>: ok if the command succeeds
  local what=$1; shift
  if "$@" >/dev/null 2>&1; then echo "ok   [T17] $what"; else echo "FAIL [T17] $what"; fail=1; fi
}
not() { ! "$@"; }
# cfg <bind> <host> <compose args...>: the compose file as Docker reads it, with made-up values only.
cfg() {
  local bind=$1 host=$2; shift 2
  env -u COMPOSE_PROFILES DATABASE_URL=x SUPABASE_JWT_SECRET=x API_HASH_KEY=x STAGING_PORT=5188 \
    STAGING_FIXED_BIND="$bind" STAGING_FIXED_HOST="$host" \
    docker compose --env-file "$HERE/staging.env.example" -f "$HERE/compose.yaml" --project-directory "$HERE" "$@"
}
# block: only the fixed-link service out of a full config.
block() { awk '/^  fixed-link:$/ {f=1; print; next} /^[^ ]/ || /^  [^ ]/ {f=0} f'; }
cfg "" "" config --services > "$tmp/default.services"
cfg "" "" config > "$tmp/default.yaml"
cfg "" "" --profile fixed-link config > "$tmp/on.yaml"
cfg 0.0.0.0 host.example.test --profile fixed-link config > "$tmp/yes.yaml"
block < "$tmp/on.yaml" > "$tmp/on.block"
block < "$tmp/yes.yaml" > "$tmp/yes.block"
t17 "default config lists the front door" grep -qx front "$tmp/default.services"
t17 "default config has no fixed-link service" not grep -qx fixed-link "$tmp/default.services"
t17 "default config publishes only on 127.0.0.1" not grep -qE 'host_ip: ([^1]|1[^2])' "$tmp/default.yaml"
t17 "default config publishes one port" test "$(grep -c 'published:' "$tmp/default.yaml")" = 1
t17 "profile on, no yes: both ports stay on 127.0.0.1" test "$(grep -c 'host_ip: 127.0.0.1' "$tmp/on.block")" = 2
t17 "after yes: publishes on 0.0.0.0, two ports" test "$(grep -c 'host_ip: 0.0.0.0' "$tmp/yes.block")" = 2
t17 "publishes ports 80 and 443 and no other" test "$(grep -E 'published:' "$tmp/yes.block" | tr -dc '0-9\n' | sort -n | tr '\n' ' ')" = "80 443 "
t17 "forwards to the front door" grep -qF -- '--to front:8080' "$tmp/on.block"
t17 "forwards nowhere else" test "$(grep -oE -- '--to ' "$tmp/on.block" | wc -l)" = 1
t17 "not on the database network" not grep -qF supabase "$tmp/on.block"
t17 "certificate kept in a named volume" grep -qF 'source: fixed_link_data' "$tmp/on.block"
t17 "image pinned to a version" grep -qE 'image: caddy:[0-9]+\.[0-9]+\.[0-9]+' "$tmp/on.block"
t17 "memory is capped" grep -qF 'mem_limit:' "$tmp/on.block"
t17 "CPU is capped" grep -qF 'cpus:' "$tmp/on.block"

# The service's own start script, run here with a stand-in for caddy.
mkdir "$tmp/bin"
printf '#!/bin/sh\necho "caddy $*"\n' > "$tmp/bin/caddy"; chmod +x "$tmp/bin/caddy"
cfg "" "" --profile fixed-link config --format json \
  | python3 -c 'import json,sys; print(json.load(sys.stdin)["services"]["fixed-link"]["command"][2].replace("$$", "$"))' > "$tmp/start.sh"
start() { env PATH="$tmp/bin:$PATH" STAGING_FIXED_HOST="$1" STAGING_FIXED_BIND="$2" sh "$tmp/start.sh"; }
t17 "start script was read from the compose file" grep -qF 'exec caddy' "$tmp/start.sh"
t17 "refuses to run with no host name" not start "" 0.0.0.0
t17 "refuses to run before the yes (bind empty)" not start host.example.test ""
t17 "refuses to run before the yes (bind 127.0.0.1)" not start host.example.test 127.0.0.1
t17 "with both set, serves that name to the front door" \
  test "$(start host.example.test 0.0.0.0)" = "caddy reverse-proxy --from host.example.test --to front:8080"

# deploy.sh, dry runs only (never --apply here), each with its own made-up settings file.
printf 'STAGING_FIXED_HOST=\nSTAGING_FIXED_BIND=\n' > "$tmp/unset.env"
printf 'STAGING_FIXED_HOST=host.example.test\nSTAGING_FIXED_BIND=0.0.0.0\nSTAGING_PUBLIC_URL=https://host.example.test\nSTAGING_SEED_SIGNIN=on\n' > "$tmp/set.env"
dry() { env COMPOSE_PROFILES="$1" STAGING_ENV_FILE="$tmp/$2.env" bash "$HERE/deploy.sh" "$3" > "$tmp/dry.out" 2>&1; }
t17 "dry deploy without the profile exits 0" dry "" unset deploy
t17 "and says nothing about the fixed link" not grep -qF 'Fixed link' "$tmp/dry.out"
t17 "dry deploy with the profile and nothing set exits 0" dry fixed-link unset deploy
t17 "and says the link is not ready" grep -qF 'Fixed link not ready' "$tmp/dry.out"
t17 "dry deploy with everything set exits 0" dry fixed-link set deploy
t17 "and has nothing to complain about" not grep -qF 'Fixed link not ready' "$tmp/dry.out"
t17 "and warns about the seeded sign-in" grep -qF 'anyone with the link can sign in' "$tmp/dry.out"
t17 "dry down exits 0" dry "" unset down
t17 "and removes the fixed link too" grep -qF -- '--profile fixed-link down' "$tmp/dry.out"
check T17 "a real deploy stops when the link is half set" "$HERE/deploy.sh" 'die "fix the fixed-link lines'

# Nothing real in git, and the runbook says how.
t17 "example host name is empty" grep -qx 'STAGING_FIXED_HOST=' "$HERE/staging.env.example"
t17 "example bind address is empty" grep -qx 'STAGING_FIXED_BIND=' "$HERE/staging.env.example"
names=$(grep -rhoE '[0-9]+-[0-9]+-[0-9]+-[0-9]+\.(sslip|nip)\.io' "$ROOT/docs/ops/STAGING.md" "$HERE/compose.yaml" "$HERE/deploy.sh" "$HERE/staging.env.example" | grep -v '^203-0-113-')
t17 "no real server name in git (only the made-up 203.0.113 range)" test -z "$names"
check T17 "runbook: switch on" "$ROOT/docs/ops/STAGING.md" 'COMPOSE_PROFILES=fixed-link bash infra/staging/deploy.sh deploy --apply'
check T17 "runbook: switch off" "$ROOT/docs/ops/STAGING.md" '--profile fixed-link rm -sf fixed-link'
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
