#!/usr/bin/env bash
# Start the local Supabase stack with every port bound to 127.0.0.1 only.
# The Supabase CLI publishes ports on 0.0.0.0 by default. Docker uses a network's
# host_binding_ipv4 option as the default bind address, so we create the stack's
# network ourselves first, then let the CLI reuse it.
set -euo pipefail
cd "$(dirname "$0")/.."

PROJECT_ID=tonightly
NET="supabase_network_${PROJECT_ID}"
OPT=com.docker.network.bridge.host_binding_ipv4

# Some versions print an empty line for a network that is not there, so its answer counts only when the command works.
current=$(docker network inspect "$NET" --format "{{index .Options \"$OPT\"}}" 2>/dev/null) || current=missing
if [ "$current" != "127.0.0.1" ]; then
  if [ "$current" != "missing" ]; then
    echo "Network $NET exists without the localhost bind; recreating it."
    docker network rm "$NET" >/dev/null
  fi
  docker network create -o "$OPT=127.0.0.1" "$NET" >/dev/null
fi

pnpm exec supabase start "$@"

# Refuse to leave anything listening on all interfaces.
exposed=$(docker ps --filter "name=_${PROJECT_ID}" --format '{{.Names}} {{.Ports}}' | grep -E '0\.0\.0\.0|\[::\]' || true)
if [ -n "$exposed" ]; then
  echo "Some ports are bound to all interfaces; stopping the stack:" >&2
  echo "$exposed" >&2
  pnpm exec supabase stop
  exit 1
fi
echo "Supabase is up. All ports are bound to 127.0.0.1."
