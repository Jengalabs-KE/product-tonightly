# pwalk14, round 1: our staff, content pages

Walk still running. This part holds the set-up only, so the other walks can use it.

Sha walked: `9f6e3dfc7f785c47a50a99e0ec2a627a6d82a830` (`origin/oracle/stack-1224a`), not `origin/main`.
On 23 Dec 2026 `origin/main` (`dfcf13d55`) held six of the eight parts; `optout2` and `pt5` were missing. The orchestrator
session said to walk this commit in place of stopping. I checked it: it is that main plus exactly those two commits.

## Set-up lines: what was wrong, and what works

Set-up took under 10 minutes on a clean cloud machine. In order:

1. **`pnpm db:start` stops with "network supabase_network_tonightly not found".** As the brief warned. It always happens on a
   machine that never had the network. The script then says it is "recreating" a network that is not there. This works:
   `docker network create -o com.docker.network.bridge.host_binding_ipv4=127.0.0.1 supabase_network_tonightly`, then `pnpm db:start` again (about 1 minute).
2. **Do not run `db:apply`.** The migrations already hold all of it. **But then one row is missing, and the console looks empty without
   saying why.** Sign-in works and the menu opens, but Today shows 0 everywhere, the queue and the claims are empty, and a queue item opened
   by address says "Not here". Do not report that as a fault: only `db:apply` writes the row, and the brief and the README do not say so.
   (Correction: the first push of this file said staff are refused at sign-in. That was wrong; I had not tested it. This is what I saw when I
   took the row away and put it back.) Add it by hand on the local database, once, before you walk:
   `insert into public.app_config (scope, key, value, is_public, note) values ('global', 'admin.require_aal2', 'false', false, 'LOCAL ONLY') on conflict do nothing;`
3. **Docker was not running.** `dockerd` started by hand works.
4. **Browser:** plain `chromium.launch()` from the machine's own Playwright works; `PW_CHROMIUM` was not needed for that.
5. **`pnpm env:local` does not write a file for `apps/admin` or `apps/api`.** Give those two their settings yourself:
   - API (port 5185, `tsx src/server.ts`): `TONIGHTLY_ENV=local`, `DATABASE_URL`, `SUPABASE_JWT_SECRET`, `SUPABASE_URL`, and for the console
     `ADMIN_AUTH_URL` and `ADMIN_AUTH_ANON_KEY` (without these two, staff actions are closed).
   - Console (5186, `next dev`): `NEXT_PUBLIC_SUPABASE_URL`, `SUPABASE_ANON_KEY`, `ADMIN_LOCAL_DB_URL`, `ADMIN_REQUIRE_MFA=false`.
     **Leave `ADMIN_API_URL` empty for almost every page** (corrected: the first push said to set it). With it set, the API answers
     "Unknown action." to every staff action except collections and tester codes. Without it, the console's local stand-in does the
     work. Restart the console with `ADMIN_API_URL=http://127.0.0.1:5185` only for `/weekly` and `/testers` (both
     open that way). `/trending` works only with it empty, and its "Run now" works neither way (see the faults).
   - Web (5180): run `node scripts/copy-maplibre-worker.mjs` first, then `next dev`, with `NEXT_PUBLIC_API_URL` and `NEXT_PUBLIC_SITE_URL`.
6. **Packages to build first:** `pnpm --filter '@tonightly/api^...' --filter '@tonightly/web^...' --filter '@tonightly/admin^...' run build`.
7. **The sign-in email's own link does not open the console** (it goes to the auth server, then to port 5180). Take the `token` from it and open
   `http://127.0.0.1:5186/sign-in/link?token_hash=<token>&type=magiclink`. The email shows no code to type.
8. **The seed gives the console 41 places, 12 events and 70 queue items, but no repeating events, collections, kinds to sort or trending items.**
