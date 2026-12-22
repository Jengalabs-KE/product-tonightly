#!/usr/bin/env bash
# Starts what the recorder films: the real API and database, the phone app's web build and the guest
# pages, all on this computer and all on made-up data. Nothing leaves the machine.
#
#   bash marketing/videos/src/stack.sh build    # database, app build, guest pages build
#   bash marketing/videos/src/stack.sh start    # API and app on 5182, guest pages on 5183
#   bash marketing/videos/src/stack.sh stop     # stops only what "start" started
#
# Needs Docker, Node 22 and pnpm, with `pnpm install` done.
set -euo pipefail
ROOT=$(cd "$(dirname "$0")/../../.." && pwd)
WORK=${VIDEO_WORK:-$ROOT/marketing/videos/build}
DB=plansy_videos_test
APP_PORT=${VIDEO_APP_PORT:-5182}
WEB_PORT=${VIDEO_WEB_PORT:-5183}
# A reserved name that can never be a real site. The recorder covers it in every shot anyway.
FAKE_SITE=https://plansy.example
mkdir -p "$WORK/logs"
export EXPO_NO_TELEMETRY=1 NEXT_TELEMETRY_DISABLED=1
cd "$ROOT"

start_db() {
  docker inspect supabase_db_tonightly >/dev/null 2>&1 && return 0
  local net=supabase_network_tonightly
  # Made first, bound to this computer only, as scripts/db-start.sh does.
  docker network inspect "$net" >/dev/null 2>&1 || docker network create -o com.docker.network.bridge.host_binding_ipv4=127.0.0.1 "$net" >/dev/null
  pnpm exec supabase start -x imgproxy,mailpit,postgrest,postgres-meta,studio,edge-runtime,logflare,vector,supavisor >"$WORK/logs/db.log" 2>&1
}

build() {
  start_db
  pnpm --filter "@tonightly/web^..." --filter "@tonightly/mobile^..." --filter "@tonightly/api^..." build >"$WORK/logs/packages.log" 2>&1
  (WEB_TEST_DB=$DB pnpm --filter @tonightly/web e2e:db >"$WORK/logs/test-db.log" 2>&1) & local a=$!
  (cd apps/mobile && EXPO_PUBLIC_ANALYTICS=off EXPO_PUBLIC_WEB_URL=$FAKE_SITE pnpm exec expo export --platform web --output-dir "$WORK/app" >"$WORK/logs/app.log" 2>&1) & local b=$!
  (cd apps/web && NEXT_PUBLIC_API_URL=http://127.0.0.1:$APP_PORT/api NEXT_PUBLIC_SITE_URL=$FAKE_SITE pnpm build >"$WORK/logs/web.log" 2>&1) & local c=$!
  local bad=0
  wait $a || { echo "test database failed, see $WORK/logs/test-db.log" >&2; bad=1; }
  wait $b || { echo "app build failed, see $WORK/logs/app.log" >&2; bad=1; }
  wait $c || { echo "guest pages build failed, see $WORK/logs/web.log" >&2; bad=1; }
  return $bad
}

up() { curl -fsS -o /dev/null --max-time 3 "$1" 2>/dev/null; }

start() {
  start_db
  stop
  (cd apps/mobile && PREVIEW_PORT=$APP_PORT PREVIEW_DB=$DB PREVIEW_DIST="$WORK/app" exec node --import ../api/node_modules/tsx/dist/esm/index.mjs src/shell/dev/preview-server.mjs) >"$WORK/logs/api.log" 2>&1 &
  echo $! >"$WORK/app.pid"
  (cd apps/web && API_URL=http://127.0.0.1:$APP_PORT/api TONIGHTLY_API_URL=http://127.0.0.1:$APP_PORT/api exec node node_modules/next/dist/bin/next start --port "$WEB_PORT" --hostname 127.0.0.1) >"$WORK/logs/guest.log" 2>&1 &
  echo $! >"$WORK/web.pid"
  for _ in $(seq 1 60); do
    up "http://127.0.0.1:$APP_PORT/api/health" && up "http://127.0.0.1:$WEB_PORT/get-the-app" && { echo "stack up: app $APP_PORT, guest pages $WEB_PORT"; return 0; }
    sleep 0.5
  done
  echo "the servers did not start, see $WORK/logs" >&2
  return 1
}

stop() {
  for f in "$WORK/app.pid" "$WORK/web.pid"; do
    [ -f "$f" ] || continue
    kill "$(cat "$f")" 2>/dev/null || true
    rm -f "$f"
  done
}

case "${1:-}" in
  build) build ;;
  start) start ;;
  stop) stop ;;
  *) echo "usage: stack.sh build|start|stop" >&2; exit 2 ;;
esac
