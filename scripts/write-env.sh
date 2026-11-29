#!/usr/bin/env bash
# Write .env.local files for the apps from the running local Supabase stack.
# Local keys only (the stack's built-in demo keys). Files are git-ignored.
set -euo pipefail
cd "$(dirname "$0")/.."

status=$(pnpm exec supabase status -o env 2>/dev/null) || { echo "Supabase is not running. Run pnpm db:start first." >&2; exit 1; }
get() { echo "$status" | grep "^$1=" | cut -d= -f2- | tr -d '"'; }
API_URL=$(get API_URL); ANON=$(get ANON_KEY); SERVICE=$(get SERVICE_ROLE_KEY); DB_URL=$(get DB_URL)

sed -e "s#^SUPABASE_URL=.*#SUPABASE_URL=$API_URL#" \
    -e "s#^SUPABASE_ANON_KEY=.*#SUPABASE_ANON_KEY=$ANON#" \
    -e "s#^SUPABASE_SERVICE_ROLE_KEY=.*#SUPABASE_SERVICE_ROLE_KEY=$SERVICE#" \
    -e "s#^DATABASE_URL=.*#DATABASE_URL=$DB_URL#" \
    -e "s#^NEXT_PUBLIC_SUPABASE_URL=.*#NEXT_PUBLIC_SUPABASE_URL=$API_URL#" \
    -e "s#^NEXT_PUBLIC_SUPABASE_ANON_KEY=.*#NEXT_PUBLIC_SUPABASE_ANON_KEY=$ANON#" \
    -e "s#^EXPO_PUBLIC_SUPABASE_URL=.*#EXPO_PUBLIC_SUPABASE_URL=$API_URL#" \
    -e "s#^EXPO_PUBLIC_SUPABASE_ANON_KEY=.*#EXPO_PUBLIC_SUPABASE_ANON_KEY=$ANON#" \
    .env.example > .env.local

for app in apps/web apps/mobile services/ingest; do
  if [ -d "$app" ]; then cp .env.local "$app/.env.local"; echo "Wrote $app/.env.local"; fi
done
echo "Wrote .env.local"
