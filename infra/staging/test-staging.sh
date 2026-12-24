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
# deploy.sh keeps its backups here and deletes old ones: these tests must leave the folder as it was.
backups_state() { find "$HERE/backups" -printf '%p %s %T@\n' 2>/dev/null | sort; }
backups_before=$(backups_state)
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
absent 4 "runbook has no bare compose command without --env-file" "$ROOT/docs/ops/STAGING.md" '^(COMPOSE_PROFILES=public )?docker compose (-f|logs|up)'
check 3 "runbook states how sign-in works" "$ROOT/docs/ops/STAGING.md" 'STAGING_SEED_SIGNIN=on'
check 44 "compose passes the seeded sign-in switch to the API" "$HERE/compose.yaml" 'STAGING_SEED_SIGNIN'
check pt1 "compose passes the tester code switch, off by default" "$HERE/compose.yaml" '  TESTER_CODES: ${TESTER_CODES:-}'
check pt1 "settings template names the tester code switch" "$HERE/staging.env.example" 'TESTER_CODES='
absent 3 "runbook no longer says to read the code in the API log" "$ROOT/docs/ops/STAGING.md" 'Read the code in the API log'
n=$(grep -cF 'GUEST_GATEWAY_SECRET: ${GUEST_GATEWAY_SECRET:-}' "$HERE/compose.yaml")
if [ "$n" = 2 ]; then echo "ok   [ps11] the guest secret reaches the API and the web app"; else echo "FAIL [ps11] guest secret passed $n time(s), want 2"; fail=1; fi
check ps11 "settings template names the guest secret" "$HERE/staging.env.example" 'GUEST_GATEWAY_SECRET='
check ps11 "runbook has the guest-link check" "$ROOT/docs/ops/STAGING.md" '## Redeploy and check a guest link'
check r2-1 "web image keeps the brand tokens" "$HERE/web.Dockerfile.dockerignore" '!brand/tokens.json'
check r2-1 "web image installs the API's packages" "$HERE/web.Dockerfile" '--filter "@tonightly/web..." --filter "@tonightly/api..."'
check pf12 "api image installs the notify service's packages" "$HERE/api.Dockerfile" '--filter "@tonightly/notify..."'
check pf12 "web image keeps the kit v3 tokens" "$HERE/web.Dockerfile.dockerignore" '!design/prototype-v3/tokens.css'
# Tilly's free-host chain (plan/19 row 1.11): names only, empty by default, so staging starts as before.
for n in TILLY_MODEL_PROVIDER TILLY_MODEL_CHAIN GROQ_API_KEY CEREBRAS_API_KEY GEMINI_API_KEY TILLY_GROQ_MODEL TILLY_CEREBRAS_MODEL TILLY_GEMINI_MODEL TILLY_BOOKING_HOSTS; do
  check 1.11 "compose passes $n with an empty default" "$HERE/compose.yaml" "  $n: \${$n:-}"
  if grep -qxE -- "$n=" "$HERE/staging.env.example"; then echo "ok   [1.11] example lists $n with no value"; else echo "FAIL [1.11] example lists $n with no value"; fail=1; fi
done
absent 1.11 "no key value in the example" "$HERE/staging.env.example" '^(GROQ|CEREBRAS|GEMINI)_API_KEY=.+'
absent ps14 "demo collections are never part of a deploy" "$HERE/deploy.sh" 'seed-demo-collections'
check ps14 "demo collections are a dry run unless asked" "$HERE/seed-demo-collections.sh" 'DRY RUN IS THE DEFAULT.'
check ps14 "staff actions are off unless the auth server is named" "$HERE/compose.yaml" 'ADMIN_AUTH_URL: ${ADMIN_AUTH_URL:-}'
check ps14 "staff actions are off unless the anon key is given" "$HERE/compose.yaml" 'ADMIN_AUTH_ANON_KEY: ${ADMIN_AUTH_ANON_KEY:-}'
check ps14 "runbook names the staff action settings" "$ROOT/docs/ops/STAGING.md" 'ADMIN_AUTH_ANON_KEY'
# WhatsApp settings: required when WA_WITH_API=1, no defaults. WA_ENABLED alone has one, and it is off.
check wa "compose passes WA_ENABLED, off by default" "$HERE/compose.yaml" '  WA_ENABLED: ${WA_ENABLED:-0}'
for n in WA_WITH_API WA_PHONE_HASH_PEPPER WA_CONTACT_VAULT_KEY; do
  check wa "compose passes $n with no value of its own" "$HERE/compose.yaml" "  $n: \${$n:-}"
  if grep -qxE -- "$n=" "$HERE/staging.env.example"; then echo "ok   [wa] example lists $n with no value"; else echo "FAIL [wa] example lists $n with no value"; fail=1; fi
done
check wa "runbook names the WhatsApp settings" "$ROOT/docs/ops/STAGING.md" 'WA_CONTACT_VAULT_KEY'
bash "$HERE/deploy.sh" deploy >/dev/null 2>&1 && echo "ok   dry run deploy exits 0" || { echo "FAIL dry run deploy"; fail=1; }

# The visitor's own address (test-front-door.sh checks what the front door really does, with Caddy).
check ip "the address-believing port is limited to 8081" "$HERE/Caddyfile" 'servers :8081 {'
if [ "$(grep -c 'trusted_proxies static' "$HERE/Caddyfile")" = 1 ]; then echo "ok   [ip] only one port believes an address"; else echo "FAIL [ip] only one port believes an address"; fail=1; fi
absent ip "8081 is never published" "$HERE/compose.yaml" '^ *- .*:8081"'
check ip "the public tunnel uses the inner port" "$HERE/compose.yaml" 'http://front:8081'
check ip "the API takes the address from the front door" "$HERE/compose.yaml" 'TRUST_PROXY: "1"'
check ip "a deploy replaces the front door, so a new Caddyfile is read" "$HERE/deploy.sh" '--force-recreate front'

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
    docker compose -p plansy-staging --env-file "$HERE/staging.env.example" -f "$HERE/compose.yaml" --project-directory "$HERE" "$@"
}
# pt4: Docker replaces a container when this hash changes. The web keeps old copies of place pages, so the switch must replace it.
web_hash() { TESTER_CODES="$1" cfg 127.0.0.1 "" config --hash web 2>/dev/null; }
off_hash=$(web_hash ""); on_hash=$(web_hash on)
if [ -n "$off_hash" ] && [ -n "$on_hash" ] && [ "$off_hash" != "$on_hash" ] && [ "$(web_hash on)" = "$on_hash" ]; then
  echo "ok   [pt4] switching TESTER_CODES replaces the web container"
else echo "FAIL [pt4] switching TESTER_CODES replaces the web container"; fail=1; fi
check pt4 "runbook: open a real place after the switch" "$ROOT/docs/ops/TESTER-CODES.md" "Check the web kept no old pages."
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
t17 "forwards to the front door" grep -qF -- '--to front:8081' "$tmp/on.block"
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
t17 "refuses to run with bind :: (all addresses, IPv6)" not start host.example.test "::"
t17 "refuses to run with a private address" not start host.example.test 10.0.0.5
t17 "refuses to run with bind 0.0.0.0 plus a trailing space" not start host.example.test "0.0.0.0 "
t17 "with both set, serves that name to the front door" \
  test "$(start host.example.test 0.0.0.0)" = "caddy reverse-proxy --from host.example.test --to front:8081"

# deploy.sh, dry runs only (never --apply here), each with its own made-up settings file.
printf 'STAGING_FIXED_HOST=\nSTAGING_FIXED_BIND=\n' > "$tmp/unset.env"
printf 'STAGING_FIXED_HOST=host.example.test\nSTAGING_FIXED_BIND=0.0.0.0\nSTAGING_PUBLIC_URL=https://host.example.test\nSTAGING_SEED_SIGNIN=on\nSTAFF_GATEWAY_SECRET=made-up-value-made-up-value-made-up-value\nGUEST_GATEWAY_SECRET=made-up-value-made-up-value-made-up-value\n' > "$tmp/set.env"
# Same as set.env but with no staff secret, and with one that is too short (made-up values only).
grep -v '^STAFF_GATEWAY_SECRET=' "$tmp/set.env" > "$tmp/nosecret.env"
{ cat "$tmp/nosecret.env"; echo 'STAFF_GATEWAY_SECRET=short'; } > "$tmp/shortsecret.env"
# The same for the guest secret.
grep -v '^GUEST_GATEWAY_SECRET=' "$tmp/set.env" > "$tmp/noguest.env"
{ cat "$tmp/noguest.env"; echo 'GUEST_GATEWAY_SECRET=short'; } > "$tmp/shortguest.env"
# Everything else a real run needs, so the only problems left are the fixed-link ones.
for f in set nosecret shortsecret noguest shortguest; do
  printf 'DATABASE_URL=postgresql://made-up@host.invalid/x\nSUPABASE_JWT_SECRET=made-up-value-made-up-value-made-up-value\nAPI_HASH_KEY=made-up-value-made-up-value-made-up-value\n' >> "$tmp/$f.env"
done
dry() { env COMPOSE_PROFILES="$1" STAGING_ENV_FILE="$tmp/$2.env" bash "$HERE/deploy.sh" "$3" > "$tmp/dry.out" 2>&1; }
# real: a --apply run. The fake docker first on PATH says it was called and then FAILS, so a run that
# gets past the checks stops at its first docker command, before it can back up, prune or start anything.
printf '#!/bin/sh\necho "DOCKER-WAS-CALLED $*"\nexit 1\n' > "$tmp/bin/docker"; chmod +x "$tmp/bin/docker"
real() { env PATH="$tmp/bin:$PATH" COMPOSE_PROFILES="$1" STAGING_ENV_FILE="$tmp/$2.env" bash "$HERE/deploy.sh" "$3" --apply > "$tmp/real.out" 2>&1; }
t17 "dry deploy without the profile exits 0" dry "" unset deploy
t17 "and says nothing about the fixed link" not grep -qF 'Fixed link' "$tmp/dry.out"
t17 "dry deploy with the profile and nothing set exits 0" dry fixed-link unset deploy
t17 "and says the link is not ready" grep -qF 'Fixed link not ready' "$tmp/dry.out"
t17 "dry deploy with everything set exits 0" dry fixed-link set deploy
t17 "and has nothing to complain about" not grep -qF 'Fixed link not ready' "$tmp/dry.out"
t17 "and warns about the seeded sign-in" grep -qF 'anyone with the link can sign in' "$tmp/dry.out"
t17 "dry deploy with no staff secret exits 0" dry fixed-link nosecret deploy
t17 "and says the staff secret is missing" grep -qF 'STAFF_GATEWAY_SECRET must be set' "$tmp/dry.out"
t17 "dry deploy with everything set does not mention the staff secret" dry fixed-link set deploy
t17 "and stays quiet about it" not grep -qF 'STAFF_GATEWAY_SECRET' "$tmp/dry.out"
t17 "dry deploy with '*' profiles and no secret says it is not ready" dry '*' nosecret deploy
t17 "and names the staff secret" grep -qF 'STAFF_GATEWAY_SECRET must be set' "$tmp/dry.out"
# Real runs (--apply) with a fake docker: refused before docker is ever called.
t17 "real deploy, link on, staff secret unset: refused" not real fixed-link nosecret deploy
t17 "and docker was never called" not grep -qF DOCKER-WAS-CALLED "$tmp/real.out"
t17 "real deploy, link on, staff secret too short: refused" not real fixed-link shortsecret deploy
t17 "real rollback, link on, staff secret unset: refused" not real fixed-link nosecret rollback
t17 "and docker was never called (rollback)" not grep -qF DOCKER-WAS-CALLED "$tmp/real.out"
t17 "real rollback with fixed link half set (profile list with others): refused" not real public,fixed-link unset rollback
t17 "real deploy with COMPOSE_PROFILES='*', staff secret unset: refused" not real '*' nosecret deploy
t17 "and docker was never called ('*')" not grep -qF DOCKER-WAS-CALLED "$tmp/real.out"
t17 "real rollback with COMPOSE_PROFILES='*', staff secret unset: refused" not real '*' nosecret rollback
real "" nosecret deploy || true   # no link profile: stops at the fake docker, never at the link check
t17 "real run without the link profile gets as far as docker" grep -qF DOCKER-WAS-CALLED "$tmp/real.out"
t17 "real run without the link profile is not stopped by the link check" not grep -qF 'fixed-link lines' "$tmp/real.out"
# The guest secret: needed for either public link, not for the SSH tunnel alone.
for p in public fixed-link '*'; do
  t17 "dry deploy, link on ($p), guest secret unset: exits 0" dry "$p" noguest deploy
  t17 "and says the guest secret is missing" grep -qF 'GUEST_GATEWAY_SECRET must be set' "$tmp/dry.out"
  for c in deploy rollback; do
    t17 "real $c, link on ($p), guest secret unset: refused" not real "$p" noguest "$c"
    t17 "and it was for the guest secret" grep -qF 'STOP: set GUEST_GATEWAY_SECRET' "$tmp/real.out"
    t17 "and docker was never called" not grep -qF DOCKER-WAS-CALLED "$tmp/real.out"
  done
done
t17 "real deploy, quick link on, guest secret too short: refused" not real public shortguest deploy
t17 "and it was for the guest secret" grep -qF 'STOP: set GUEST_GATEWAY_SECRET' "$tmp/real.out"
real public set deploy || true
t17 "real deploy, quick link on, guest secret set: gets as far as docker" grep -qF DOCKER-WAS-CALLED "$tmp/real.out"
real "" noguest deploy || true
t17 "real deploy with no link and no guest secret: gets as far as docker" grep -qF DOCKER-WAS-CALLED "$tmp/real.out"
# A space around a profile: docker still starts the link, so the checks must see it too.
for p in ' public' 'public ' ' fixed-link' 'other, fixed-link' ' *' $'\tpublic'; do
  for c in deploy rollback; do
    t17 "real $c, link on ('$p', with a space), guest secret unset: refused" not real "$p" noguest "$c"
    t17 "and it was for the guest secret" grep -qF 'STOP: set GUEST_GATEWAY_SECRET' "$tmp/real.out"
    t17 "and docker was never called" not grep -qF DOCKER-WAS-CALLED "$tmp/real.out"
  done
done
for p in ' fixed-link' 'public, fixed-link' ' *'; do
  t17 "real deploy, link on ('$p', with a space), staff secret unset: refused" not real "$p" nosecret deploy
  t17 "and it was for the fixed link" grep -qF 'fixed-link lines' "$tmp/real.out"
  t17 "and docker was never called" not grep -qF DOCKER-WAS-CALLED "$tmp/real.out"
done
{ cat "$tmp/noguest.env"; echo 'COMPOSE_PROFILES=" public"'; } > "$tmp/spaced.env"
t17 "real deploy, a profile with a space in the settings file, guest secret unset: refused" not real "" spaced deploy
t17 "and docker was never called" not grep -qF DOCKER-WAS-CALLED "$tmp/real.out"
real ' public' set deploy || true
t17 "real deploy, ' public' with both secrets set: gets as far as docker" grep -qF DOCKER-WAS-CALLED "$tmp/real.out"
t17 "dry down exits 0" dry "" unset down
t17 "and removes the fixed link too" grep -qF -- '--profile fixed-link down' "$tmp/dry.out"
check T17 "a real deploy stops when the link is half set" "$HERE/deploy.sh" 'die "fix the fixed-link lines'
check T17 "the stop covers rollback too" "$HERE/deploy.sh" '[ "$CMD" = rollback ]'
check T17 "runbook names the shared 50-a-week limit" "$ROOT/docs/ops/STAGING.md" '50 a week shared by every `sslip.io` name'
check T17 "runbook says to check the certificate log before the yes" "$ROOT/docs/ops/STAGING.md" 'Before the yes: check recent certificate issuance'
check T17 "runbook says what to do if issuance fails" "$ROOT/docs/ops/STAGING.md" 'Caddy retries by itself'
check T17 "runbook says nip.io is no safe fallback" "$ROOT/docs/ops/STAGING.md" 'no safe fallback'
check T17 "runbook asks for the staff secret" "$ROOT/docs/ops/STAGING.md" 'STAFF_GATEWAY_SECRET=<32+ characters'
check T17 "runbook states how visitors are counted" "$ROOT/docs/ops/STAGING.md" 'Each visitor is counted by their own address'
check ip "runbook: a plain deploy does not move the link to the inner port" "$ROOT/docs/ops/STAGING.md" 'A plain deploy does not replace a running link'
check T17 "runbook advises a network security group" "$ROOT/docs/ops/STAGING.md" 'network security group'
check T17 "runbook says to check ports 80 and 443 are free" "$ROOT/docs/ops/STAGING.md" '`ss -ltn` and `docker ps`'
check T17 "runbook has the HTTP/3 note" "$ROOT/docs/ops/STAGING.md" 'HTTP/3 (UDP 443)'
absent T17 "runbook has no start-only command that skips deploy.sh" "$ROOT/docs/ops/STAGING.md" 'up -d fixed-link'

# ---- Every compose call names the project itself, so no shell setting can change it (pfdep). ----
# deploy.sh runs from a throw-away copy of the tree, so its backups, migrations and database build are
# made up. The stand-in docker only writes down its arguments: nothing real is run.
tree="$tmp/tree"; mkdir -p "$tree/infra/staging" "$tree/supabase/migrations" "$tree/apps/api/scripts" "$tmp/rec"
cp "$HERE/deploy.sh" "$HERE/compose.yaml" "$tree/infra/staging/"
: > "$tree/supabase/migrations/0001_made_up.sql"
: > "$tree/apps/api/scripts/test-db.sh"
cat > "$tmp/rec/docker" <<'EOF'
#!/bin/sh
printf '%s\n' "$*" >> "$DOCKER_LOG"
case "$*" in
  *pg_database*) echo "$FAKE_DB_EXISTS" ;;
  "exec -i "*) cat >/dev/null ;;
esac
EOF
chmod +x "$tmp/rec/docker"
# rec <env name of an existing database, or empty> <deploy.sh args...>
rec() {
  local exists=$1; shift
  env PATH="$tmp/rec:$PATH" DOCKER_HOST=unix:///nonexistent DOCKER_LOG="$tmp/docker.log" FAKE_DB_EXISTS="$exists" \
    COMPOSE_PROJECT_NAME=other COMPOSE_PROFILES= STAGING_ENV_FILE="$tmp/set.env" \
    bash "$tree/infra/staging/deploy.sh" "$@" </dev/null >"$tmp/rec.out" 2>&1
}
pfdep() { # pfdep <description> <command...>: ok if the command succeeds
  local what=$1; shift
  if "$@" >/dev/null 2>&1; then echo "ok   [pfdep] $what"; else echo "FAIL [pfdep] $what"; fail=1; fi
}
: > "$tmp/docker.log"
pfdep "stand-in run: plan" rec 1 plan
pfdep "stand-in run: init" rec "" init --apply
pfdep "stand-in run: deploy" rec 1 deploy --apply
pfdep "stand-in run: rollback" rec 1 rollback --apply
pfdep "stand-in run: status" rec 1 status
pfdep "stand-in run: down" rec 1 down --apply
grep '^compose ' "$tmp/docker.log" > "$tmp/compose.log"
for sub in config build up ps down; do
  pfdep "the stand-in saw 'compose $sub'" grep -qE " $sub( |\$)" "$tmp/compose.log"
done
unnamed=$(grep -vE '^compose -p plansy-staging ' "$tmp/compose.log")
pfdep "with COMPOSE_PROJECT_NAME=other set, every compose call names plansy-staging" test -z "$unnamed"
[ -z "$unnamed" ] || printf '%s\n' "$unnamed" | sed 's/^/       unnamed: /'
# deploy.sh never restores the database: that would bring deleted people back (docs/runbooks/restore.md).
absent pt3a "deploy.sh holds no pg_restore" "$HERE/deploy.sh" 'pg_restore'
: > "$tmp/docker.log"
rec 1 rollback --restore-db --apply; code=$?
pfdep "rollback --restore-db is refused (exit 2)" test "$code" = 2
pfdep "and names the restore runbook" grep -qF 'docs/runbooks/restore.md' "$tmp/rec.out"
pfdep "and docker was never called" test ! -s "$tmp/docker.log"
rec 1 rollback --apply
pfdep "a plain rollback never reaches the database" not grep -q '^exec ' "$tmp/docker.log"
pfdep "and does restart the containers" grep -qE '^compose .* up ' "$tmp/docker.log"
# The calls written in the scripts and the runbooks (comments and prose aside).
written=$(grep -nE '^[^#`]*docker compose (-|up|logs|ps|stop|down|build|config)' \
  "$HERE"/*.sh "$ROOT/docs/ops/STAGING.md" "$ROOT/docs/runbooks/rotate-a-key.md" | grep -vF 'docker compose -p plansy-staging ' | grep -vF "written=")
pfdep "every written compose command names plansy-staging" test -z "$written"
[ -z "$written" ] || printf '%s\n' "$written" | sed 's/^/       unnamed: /'

# Nothing real in git, and the runbook says how.
t17 "example host name is empty" grep -qx 'STAGING_FIXED_HOST=' "$HERE/staging.env.example"
t17 "example bind address is empty" grep -qx 'STAGING_FIXED_BIND=' "$HERE/staging.env.example"
names=$(grep -rhoE '[0-9]+-[0-9]+-[0-9]+-[0-9]+\.(sslip|nip)\.io' "$ROOT/docs/ops/STAGING.md" "$HERE/compose.yaml" "$HERE/deploy.sh" "$HERE/staging.env.example" | grep -v '^203-0-113-')
t17 "no real server name in git (only the made-up 203.0.113 range)" test -z "$names"
check T17 "runbook: switch on" "$ROOT/docs/ops/STAGING.md" 'COMPOSE_PROFILES=fixed-link bash infra/staging/deploy.sh deploy --apply'
check T17 "runbook: switch off" "$ROOT/docs/ops/STAGING.md" '--profile fixed-link rm -sf fixed-link'
t17 "the real backups folder is unchanged" test "$(backups_state)" = "$backups_before"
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
