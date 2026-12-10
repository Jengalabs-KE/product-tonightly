# Staging: how to stand it up at zero cost

Staging is a private copy of Plansy that the team and Nilay can open before real users do. This page tells the Mac session, step by step, how to start it on the jenga-cloud server. It costs nothing, needs no new account and stays off the open internet unless Nilay says yes to step 7.

Nothing in this page has been run yet. Every step that changes something waits for Nilay's yes.

## The choice: everything on jenga-cloud (recommended)

| Piece | Where it runs | Cost |
| --- | --- | --- |
| Database | A separate database, `tonightly_staging`, inside the server's one Supabase stack (already running for the build) | $0 |
| API and worker | Two containers from one image, built from this repo | $0 |
| Web app (guest pages, consumer web, venue pages) | One container (`next start`) | $0 |
| Front door | One Caddy container on `127.0.0.1:5188`. `/_api/*` goes to the API, everything else to the web app | $0 |
| Reaching it | From the Mac: an SSH tunnel (no account). For Nilay's phone: optional quick tunnel, step 7 | $0 |
| Sign-in codes | The mock provider: only fake numbers `+254 000 ...`, the code is printed in the API log | $0 |

**Total: $0 a month.** Every cost cap is zero. No paid hosting, database, key, model host or vendor.

Why this and not free cloud tiers:

- **No accounts.** Nothing to sign up for, so it can start the day Nilay says yes.
- **Never pauses.** The free cloud database pauses after a week without use. The server does not.
- **No commercial-use problem.** The best-known free web host's free plan is for non-commercial use only.
- **Same database as the build.** The same migrations and the same checks as the API tests.
- **One place to look.** Logs, backups and rollback all live on one machine.

What it costs us instead: server capacity. The containers are capped at about 1.8 GB of memory and 2.75 cores in total (see `infra/staging/compose.yaml`). Plan/05 keeps one server slot free for staging. If builds slow down, stop staging with `deploy.sh down --apply`.

### Free limits on this route, and what happens when one is hit

| Limit | What happens | What we do |
| --- | --- | --- |
| Server memory (shared with up to 6 build sessions) | A container hits its cap and restarts. Builds slow down | `deploy.sh down --apply` while heavy jobs run. Never during a walk-through |
| Server disk (images about 1–2 GB each, plus backups) | Builds fail with "no space left" | The script keeps 7 backups. Run `docker image prune` for old images |
| Mock SMS | Real phone numbers get no code. Only the fake range works | Fine for staging. A real SMS provider costs money and needs Nilay's yes |
| Quick tunnel (step 7 only) | The link changes on every restart. There is no uptime promise. Cloudflare offers it for testing only, with a cap of about 200 requests in flight | Restart rarely. Send Nilay the new link after each restart. If it is not good enough, see the fallback table |

### Fallback: free cloud tiers (each needs an account, so Nilay decides)

Use these only if the server cannot hold staging. Check every limit on the day you sign up, because free plans change.

| Service and free plan | Limits (check) | When a limit is hit |
| --- | --- | --- |
| Supabase, Free plan (database, Auth, Storage) | About 500 MB database, 1 GB files, 5 GB egress a month, 2 free projects | Pauses after 1 week with no use, and must be restored by hand. Goes read-only or stops over the size limit. No backups you can download on Free |
| Cloudflare Pages / Workers, Free (web app) | 100,000 Worker requests a day, about 10 ms of CPU per request, 500 builds a month | Requests fail with an error until the daily reset. Next.js needs the OpenNext adapter (extra work) |
| Vercel, Hobby (web app) | About 100 GB transfer a month | **Non-commercial use only.** Plansy is a business, so use it only after Nilay checks the terms |
| Render, Free web service (API) | 750 instance hours a month, 512 MB | Sleeps after 15 minutes without traffic. The first request after that takes about a minute. The worker cannot run on Free |
| Tailscale, Personal (private link to the server instead of step 7) | 3 users, 100 devices | New people cannot join until someone is removed |

## Before you start (the Mac checks these)

1. Nilay has said yes to standing up staging on jenga-cloud. Write his words and the time in `STATUS.md`.
2. The branch with `infra/staging/` is merged into `main`, and the server checkout is on that `main`.
3. The server's Supabase stack is up: `pnpm db:start` reports every port on 127.0.0.1.
4. Nobody else is using port 5188 on the server (repo rule 6: ports 5180–5189 only). If 5188 is taken, set `STAGING_PORT` to another free port in that range.

## Step by step (run on jenga-cloud, from the repo folder)

**Step 1. Look at the plan.** This changes nothing.

```bash
bash infra/staging/deploy.sh
```

It lists every step. Read it before you go on.

**Step 2. Make the settings file on the server.**

```bash
cp infra/staging/staging.env.example infra/staging/.env.staging
chmod 600 infra/staging/.env.staging
```

Git ignores this file. It never leaves the server.

**Step 3. Fill in the settings, on the server only.** Make the two keys with `openssl rand -hex 32`, typed straight into the file in an editor. Never paste them into chat or a commit, and never copy them to the Mac.

| Variable | What to put (by name; values stay on the server) |
| --- | --- |
| `STAGING_PUBLIC_URL` | The address people open. Leave the default for SSH-tunnel use. After step 7, the tunnel's link |
| `STAGING_PORT` | Front-door port on the server, 5180–5189. Default 5188 |
| `DATABASE_URL` | Postgres URL for `tonightly_staging` on the host `supabase_db_tonightly`, port 5432, user `postgres` (the stack's Docker network; not exposed) |
| `SUPABASE_JWT_SECRET` | A new random key, 32+ characters. Not the local demo key: the API refuses to start with it |
| `API_HASH_KEY` | A new random key, 32+ characters |
| `SMS_PROVIDER` | `mock` |
| `SMS_COUNTRIES` | `254` |
| `SMS_MAX_PER_HOUR`, `SMS_MAX_PER_DAY` | Low caps (template: 50 and 200) |
| `GOOGLE_CLIENT_IDS`, `APPLE_CLIENT_IDS` | Empty: Google and Apple sign-in stay off |
| `STAFF_GATEWAY_SECRET` | Empty on staging |
| `GUEST_GATEWAY_SECRET` | A new random key, 32+ characters (`openssl rand -hex 32`). Compose gives the same value to the API and the web service, so the two can never differ. With it, the API counts each web guest by their own address; without it, every guest on the guest pages shares one rate-limit bucket and the API logs a warning at start. A value under 32 characters stops the API starting. Production refuses to start without it |
| `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` | Empty (see known limits) |
| `ADMIN_AUTH_URL`, `ADMIN_AUTH_ANON_KEY` | Empty until someone sets up staff actions (see "Staff actions" below) |

**Step 4. Build the staging database, once.**

```bash
bash infra/staging/deploy.sh init            # dry run: read it
bash infra/staging/deploy.sh init --apply    # builds tonightly_staging from every migration
```

`init` refuses to run if `tonightly_staging` already exists. It never overwrites staging.

**Step 5. Deploy.**

```bash
bash infra/staging/deploy.sh deploy            # dry run: read it
bash infra/staging/deploy.sh deploy --apply
```

The script does this, in order:

1. Checks that the Supabase stack is up.
2. Keeps the running images as `:previous`.
3. Builds the new images. If the build fails, staging is left exactly as it was.
4. Backs up the app schemas of the database to `infra/staging/backups/` (written as `.partial`, renamed only on success).
5. Applies only the new migrations, each in its own transaction.
6. Starts or replaces the containers.

**Step 6. Open it from the Mac.**

```bash
ssh -N -L 5188:127.0.0.1:5188 jenga-cloud
```

Then open `http://127.0.0.1:5188` on the Mac.

**Sign-in on staging (decision 44).** Set `STAGING_SEED_SIGNIN=on` in `.env.staging`: any phone number signs in with no code (the app asks for 6 digits and takes any). Use made-up numbers only. Anyone who can open staging can sign in as any number, so with a public link (step 7) treat everything on staging as visible to whoever has the link. The API refuses to start with this switch in production.

Check health with `bash infra/staging/deploy.sh status`, and the API at `http://127.0.0.1:5188/_api/health`.

**Step 7 (optional, only after Nilay's yes). A link for Nilay's phone.**

This puts staging on the public internet behind a random link. It uses test data only, and nothing else on the server is exposed.

```bash
COMPOSE_PROFILES=public docker compose --env-file infra/staging/.env.staging -f infra/staging/compose.yaml --project-directory infra/staging up -d tunnel
docker compose --env-file infra/staging/.env.staging -f infra/staging/compose.yaml --project-directory infra/staging logs tunnel | grep trycloudflare.com
```

Then rebuild the web app for that link, because the browser needs the API's public address:

1. Put the link into `STAGING_PUBLIC_URL` in `.env.staging`.
2. Run `COMPOSE_PROFILES=public bash infra/staging/deploy.sh deploy --apply`.

Send Nilay the link. If the tunnel container restarts, the link changes; repeat this step.

**Optional: places on staging.** The place import (`services/ingest`) loads into the database named in `INGEST_DATABASE_URL`. **Without `INGEST_DATABASE_URL` it writes to the server's LOCAL `postgres` database, not to staging.** Point it at `tonightly_staging` only after the data plan (`docs/product/08-places-data-plan.md`) allows that source on staging. OpenStreetMap is one of its lawful sources.

### OpenStreetMap hours and phones

This joins OpenStreetMap venues to the Overture places already on staging, so a place with no hours or phone can get them. It does two more things: venues with no twin are **added as new places**, and doubtful matches go to the review queue (due in 7 days).

Run on jenga-cloud, from the repo folder, with the Supabase stack up. Use one shell for all the steps.

**A. Name the staging database.** Read the URL the app itself uses from `infra/staging/.env.staging`. Nothing is typed, so no password reaches your shell history, and the password is already in the right form. It is read the same way `deploy.sh` reads it, so quotes in the file are handled. Never write it into a file in git.

```bash
export INGEST_DATABASE_URL="$(set -a; . infra/staging/.env.staging; printf '%s' "$DATABASE_URL")"
staging_guard() { local u="${INGEST_DATABASE_URL:-}"; u="${u%%\?*}"; [ "${u##*/}" = tonightly_staging ] || { echo "STOP: not staging"; return 1; }; }
staging_guard && echo "ok: staging"
```

If it prints `STOP: not staging`, do not go on. The guard drops any `?query` suffix and checks that the database name is `tonightly_staging`. The host in that URL (`supabase_db_tonightly`) must be reachable from the ingest container, which `bin/run.sh` joins to the stack's network. A new shell loses the variable and the guard, so run A again there. Without the variable, `bin/run.sh` writes to the LOCAL `postgres` database.

**B. Check that staging holds the Overture places** (read only). Expect about 57,837. If it prints 0, stop: every venue would be added as new.

```bash
docker exec supabase_db_tonightly psql -U postgres -d tonightly_staging -tAc "select count(*) from public.places where source_ids ? 'overture'"
```

**C. Dry run.** Nothing is written to any database.

```bash
bash services/ingest/bin/run.sh overture --area nairobi --release 2026-11-18.0 --dry-run    # saves the Overture extract the next line needs
bash services/ingest/bin/run.sh osm --area nairobi --fetch overpass --dry-run
```

`--release 2026-11-18.0` is the Overture release staging holds. Without it the command pulls the latest release, and the counts below would compare a different place set. If staging was loaded from another release, use that one instead; the release is printed by the run that loaded it.

`osm --dry-run` matches against the saved Overture file in `services/ingest/data/`, not against staging. It takes the newest file by name, so if `services/ingest/data/` holds an `overture-*-nairobi.parquet` from a later release, move it away first. Without a file it stops with "No Overture extract". It pulls OpenStreetMap once and saves it; the real run reads the same file.

Measured on 8 Dec 2026 (Overture 2026-11-18.0): `loaded` 3,630, `matched` 968, `new` 2,266, `unsure` 396. The three after `loaded` add up to it. Later days differ a little. Stop and ask if the counts are far from these.

**D. Back up, then load.** One block: the load runs only if every step before it worked (the guard, the backup, a non-empty file). If a file `tonightly_staging-before-osm.dump` already exists, the block stops and leaves it alone, because it may be the good backup from before an earlier load. If you are sure the earlier load never ran, move that file away by hand first.

```bash
BK=infra/staging/backups/tonightly_staging-before-osm.dump
staging_guard && [ ! -e "$BK" ] && mkdir -p infra/staging/backups && rm -f "$BK.partial" \
  && docker exec supabase_db_tonightly pg_dump -U postgres -Fc -n public -n private -n pseudo -n ranking -n wh_export -n staging_ops -d tonightly_staging > "$BK.partial" \
  && mv "$BK.partial" "$BK" && [ -s "$BK" ] && ls -lh "$BK" \
  && bash services/ingest/bin/run.sh osm --area nairobi --fetch overpass --review-file data/osm-review-nairobi.jsonl
```

If it stops before the load, one of those steps failed. The guard prints `STOP: not staging`; the other steps print nothing, so check the file with `ls -l "$BK"`. `deploy.sh` keeps only the 7 newest dumps, so a later deploy can delete this file. Copy it somewhere safe if you need it for longer.

Expect `loaded`, `matched`, `new` and `unsure` close to the dry run, and `refreshed`, `waiting` and `skipped_removed` at 0 (`skipped_removed` counts venues we took down). The load is one transaction: if it fails, nothing is written. Running it again is safe: `matched`, `new` and `unsure` drop to about 0, and the earlier ones show as `refreshed` and `waiting`.

**E. Hours.**

```bash
staging_guard && bash services/ingest/bin/run.sh hours --area nairobi
unset INGEST_DATABASE_URL
```

It prints `places`, `filled`, `no_text` and `unparsed`. `filled` 0 is normal straight after step D, which already stored the hours it could read. This step catches places that hold a map record and still have no hours.

**To undo step D.** This puts the database back exactly as the step D backup had it. Do not use `deploy.sh rollback` for this: it needs a `:previous` image, restores the newest dump (not this one) and swaps the app images.

```bash
BK=infra/staging/backups/tonightly_staging-before-osm.dump
sc() { docker compose --env-file infra/staging/.env.staging -f infra/staging/compose.yaml --project-directory infra/staging "$@"; }
if [ -s "$BK" ]; then
  sc stop api worker
  docker exec -i supabase_db_tonightly pg_restore -U postgres --clean --if-exists --no-owner -n public -n private -n pseudo -n ranking -n wh_export -n staging_ops -d tonightly_staging < "$BK" || echo "pg_restore reported errors: read them above"
  sc up -d --no-build api worker
  sc ps
else echo "STOP: no backup at $BK"; fi
```

What to expect:

- It **loses everything done on staging after the backup**, not only the OpenStreetMap load.
- A few "cannot drop" lines are normal with `--clean`. Read anything else.
- `--clean` puts back every table that was in the backup. A table created after the backup is not dropped. The OpenStreetMap load only adds and changes rows, so this does not matter here.
- api and worker are started again even if the restore printed errors, so staging is never left stopped. Check the errors, then check the app.
- If the backup file has been rotated out (see step D), there is nothing to restore from; the block stops and changes nothing.

## Staff actions (publishing collections)

The API serves the admin console's collection actions at `POST /admin/actions/{name}`. It is **closed** until both settings below are filled. Staging does not run the console, and **the console cannot yet be pointed at staging** (see the last point), so filling these settings does not by itself put any collection on staging.

What the API checks on every call: the token with the auth server; an active account with the curator or founder role in `tonightly_staging`; and a second factor (`aal2`). The app's own sign-in, including the seeded sign-in, is never accepted.

| Where | Name | What to put (values stay on the server) |
| --- | --- | --- |
| `.env.staging` (API) | `ADMIN_AUTH_URL` | The base address of the auth server staff sign in to, as the API container reaches it (for the server's stack: its gateway on `supabase_network_tonightly`) |
| `.env.staging` (API) | `ADMIN_AUTH_ANON_KEY` | That auth server's public anon key |
| `.env.staging` (API) | `STAFF_GATEWAY_SECRET` | Empty on staging. If set, the console needs the same value |
| Console | `ADMIN_API_URL` | The API's address (`<STAGING_PUBLIC_URL>/_api`) |
| Console | `NEXT_PUBLIC_SUPABASE_URL`, `SUPABASE_ANON_KEY` | The same auth server and anon key |
| Console | `STAFF_GATEWAY_SECRET` | Only if the API has one (production requires it) |
| Console | `ADMIN_GATEWAY_HEADER`, `ADMIN_REQUIRE_MFA` | As the console's own settings file says: a production build opens only behind an access gateway |

Steps for the person who sets it up (each changes staging, so each waits for Nilay's yes):

1. Turn on TOTP (the second factor) on the auth server. Without it every call is refused.
2. Make the staff account on the auth server and note its user ID. Never put the email or ID in git or chat.
3. In `tonightly_staging`, add that same ID to `auth.users`, `public.users` (active) and `public.staff_roles` (`founder` to load the rules, `curator` to build and publish).
4. Fill the two API settings in `.env.staging` and run step 5 (deploy).
5. **Still to be solved before a curator can use the console on staging:** the console reads its screens through the stack's REST API, which serves the main local database, not `tonightly_staging` (the same limit as the web map below). It needs a REST and auth service on the staging database, or a console that reads through our API.

## Roll back

| Problem | Command |
| --- | --- |
| The new version misbehaves; the database is fine | `bash infra/staging/deploy.sh rollback --apply` (the previous images, no rebuild) |
| A migration broke the data | `bash infra/staging/deploy.sh rollback --restore-db --apply` (the previous images plus the newest backup) |
| Stop staging altogether | `bash infra/staging/deploy.sh down --apply` (the database, images and backups stay) |
| Start over from zero | Take a backup, drop `tonightly_staging` by hand, then run step 4 again. Only with Nilay's yes |

Each command shows its plan first if you leave out `--apply`.

## Rules this set-up keeps

- **Nothing runs by itself.** No GitHub Actions, no schedule, no agent deploys (repo rule 11). A person runs `deploy.sh` on the server.
- **Dry run is the default.** Without `--apply` the script runs only `docker compose config`, which reads files, and prints the steps.
- **One port, localhost only.** The front door binds to `127.0.0.1:5188`. The API, web and database have no host port.
- **Secrets by name only.** Values live in `infra/staging/.env.staging` on the server (mode 600, git-ignored). The script never prints them.
- **No personal data in git.** Backups stay in `infra/staging/backups/` on the server, git-ignored, and only the last 7 are kept. Staging has test people only. No copy of production data, ever (plan/01).
- **Search engines stay out.** Every response carries `X-Robots-Tag: noindex`.

## Known limits

- **Map pins on the web map are off.** `/api/places` reads through Supabase's REST API, and the stack's REST API serves the main local database, not `tonightly_staging`. Search, place pages and Plans go through our API and work.
- **Live vote totals use polling** (every 15 s on web). Supabase Realtime serves the main local database only. Both apps already fall back to polling.
- **The mobile app** can point at staging through `EXPO_PUBLIC_API_URL=<STAGING_PUBLIC_URL>/_api` in a test build. Building the Android test build is B36's job, not this one.
- **The API connects as `postgres`** on the stack's private network. A dedicated login, a member of `service_role`, `authenticated` and `anon`, is the production way (`apps/api/.env.example`). Do that before real users, not for staging.
- **Images are large** (the whole workspace with its dependencies). Fine for staging. Production images should be slimmed later.
