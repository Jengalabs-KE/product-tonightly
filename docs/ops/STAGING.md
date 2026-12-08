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

**Optional: places on staging.** The Nairobi place import (`services/ingest`) loads into the database named in its own settings. Point it at `tonightly_staging` only after the data plan (`docs/product/08-places-data-plan.md`) allows that source on staging.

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
