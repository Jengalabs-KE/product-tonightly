# Staging: how to stand it up at zero cost

Staging is a private copy of Plansy that the team and Nilay can open before real users do. This page tells the Mac session, step by step, how to start it on the jenga-cloud server. It costs nothing, needs no new account and stays off the open internet unless Nilay says yes to step 7 or step 8.

Nothing in this page has been run yet. Every step that changes something waits for Nilay's yes.

## The choice: everything on jenga-cloud (recommended)

| Piece | Where it runs | Cost |
| --- | --- | --- |
| Database | A separate database, `tonightly_staging`, inside the server's one Supabase stack (already running for the build) | $0 |
| API and worker | Two containers from one image, built from this repo | $0 |
| Web app (guest pages, consumer web, venue pages) | One container (`next start`) | $0 |
| Front door | One Caddy container on `127.0.0.1:5188`. `/_api/*` goes to the API, everything else to the web app | $0 |
| Reaching it | From the Mac: an SSH tunnel (no account). For Nilay's phone: optional quick tunnel, step 7. A link that stays the same: optional, step 8 | $0 |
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
| Tailscale, Personal (private link to the server instead of step 7) | 6 users (checked 8 December 2026). **Non-commercial use only**, so not for Plansy; see step 8 | A business needs a paid plan |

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
| `STAGING_LANDING_URL` | Empty until the landing site has an address. Then that `https://` address, and rebuild the web app |
| `STAGING_PORT` | Front-door port on the server, 5180–5189. Default 5188 |
| `STAGING_FIXED_HOST`, `STAGING_FIXED_BIND` | Empty. Only step 8 fills them |
| `DATABASE_URL` | Postgres URL for `tonightly_staging` on the host `supabase_db_tonightly`, port 5432, user `postgres` (the stack's Docker network; not exposed) |
| `SUPABASE_JWT_SECRET` | A new random key, 32+ characters. Not the local demo key: the API refuses to start with it |
| `API_HASH_KEY` | A new random key, 32+ characters |
| `SMS_PROVIDER` | `mock` |
| `SMS_COUNTRIES` | `254` |
| `SMS_MAX_PER_HOUR`, `SMS_MAX_PER_DAY` | Low caps (template: 50 and 200) |
| `GOOGLE_CLIENT_IDS`, `APPLE_CLIENT_IDS` | Empty: Google and Apple sign-in stay off |
| `STAFF_GATEWAY_SECRET` | Empty for SSH-tunnel use. **Required for the fixed link (step 8):** 32+ random characters from `openssl rand -hex 32`, typed into the file on the server. `deploy.sh` refuses a real run of the link without it |
| `GUEST_GATEWAY_SECRET` | A new random key, 32+ characters (`openssl rand -hex 32`). Compose gives the same value to the API and the web service, so the two can never differ. With it, the API counts each web guest by their own address; without it, every guest on the guest pages shares one set of limits (wrong link codes then get a much higher one) and the API logs a warning at start. **Required for a public link (step 7 or 8):** `deploy.sh` refuses a real run with a link on if it is empty or too short. A value under 32 characters stops the API starting. Production refuses to start without it |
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

**Before any real person tests:** switch to personal invite codes. The steps are in [TESTER-CODES.md](TESTER-CODES.md).

Check health with `bash infra/staging/deploy.sh status`, and the API at `http://127.0.0.1:5188/_api/health`.

**Step 7 (optional, only after Nilay's yes). A link for Nilay's phone.**

This puts staging on the public internet behind a random link. It uses test data only, and nothing else on the server is exposed. Set `GUEST_GATEWAY_SECRET` first (step 3): the first command below does not check it, and `deploy.sh` then stops without it.

```bash
COMPOSE_PROFILES=public docker compose -p plansy-staging --env-file infra/staging/.env.staging -f infra/staging/compose.yaml --project-directory infra/staging up -d tunnel
docker compose -p plansy-staging --env-file infra/staging/.env.staging -f infra/staging/compose.yaml --project-directory infra/staging logs tunnel | grep trycloudflare.com
```

Then rebuild the web app for that link, because the browser needs the API's public address:

1. Put the link into `STAGING_PUBLIC_URL` in `.env.staging`.
2. Run `COMPOSE_PROFILES=public bash infra/staging/deploy.sh deploy --apply`.

Send Nilay the link. If the tunnel container restarts, the link changes; repeat this step. Step 8 gives a link that does not change.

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
sc() { docker compose -p plansy-staging --env-file infra/staging/.env.staging -f infra/staging/compose.yaml --project-directory infra/staging "$@"; }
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
| `.env.staging` (API) | `STAFF_GATEWAY_SECRET` | Empty for SSH-tunnel use; required for the fixed link (step 8). If set, the console needs the same value |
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

## Step 8 (optional, only after Nilay's yes): a test link that stays the same

The step 7 link changes on every restart. This step gives one link that survives restarts and redeploys. It costs nothing and needs no account. The price is that two ports on the server are opened to the internet.

Nothing here has been run yet.

### The four free options (checked 8 December 2026)

| | Tailscale Funnel, free Personal plan | Cloudflare named tunnel | ngrok, free plan | Server's own address with a free name (picked) |
| --- | --- | --- | --- | --- |
| Cost | $0 for personal use. A business needs Standard, $8 per user a month | The tunnel is $0. A domain is required, and a domain costs money | $0 | $0 |
| What Nilay does once | Make an account, switch on HTTPS and Funnel, make a key | Make an account, buy a domain, add it to Cloudflare | Make an account, copy its token to the server | Say yes, and open ports 80 and 443 in the Oracle console |
| Same link after restart and redeploy | Yes, if its state is kept. A device key ends after 180 days unless expiry is switched off | Yes | Yes. One fixed name is given to the account | Yes, while the server keeps its public address |
| Public or private | Public | Public | Public | Public |
| A guest opens it from WhatsApp | No app. No warning page is mentioned | No app. No warning page is mentioned | No app, but **a warning page first**, again every 7 days | No app. No warning page: it is an ordinary secure web address |
| Business use | **No.** The free plan is "only suitable for non-commercial use" | Terms seen do not ban it. A free site must not collect card details | Terms seen do not ban it, and do not clearly grant it | Terms seen do not ban it |
| Ports opened on the server | None | None | None | **80 and 443** |
| Main limits | Beta. Bandwidth cap with no number given | The free service can be ended at any time | 1 GB sent and 20,000 requests a month | No uptime promise. 5 certificates a week for the same name, **and 50 a week shared by every `sslip.io` name in the world** (see step 8, "Before the yes") |
| Sources, read 8 December 2026 | [pricing](https://tailscale.com/pricing), [Funnel](https://tailscale.com/kb/1223/funnel), [key expiry](https://tailscale.com/kb/1028/key-expiry), [terms](https://tailscale.com/terms) | [get started](https://developers.cloudflare.com/tunnel/get-started/), [DNS](https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-tunnel/routing-to-tunnel/dns/), [terms](https://www.cloudflare.com/terms/) | [free limits](https://ngrok.com/docs/pricing-limits/free-plan-limits), [warning page](https://ngrok.com/docs/faq/browser-warning), [terms](https://ngrok.com/tos) | [free names](https://nip.io/), [certificate limits](https://letsencrypt.org/docs/rate-limits/), [certificate FAQ](https://letsencrypt.org/docs/faq/), [automatic HTTPS](https://caddyserver.com/docs/automatic-https), [Oracle addresses](https://docs.oracle.com/en-us/iaas/Content/Network/Tasks/managingpublicIPs.htm), [Docker and firewalls](https://docs.docker.com/engine/network/packet-filtering-firewalls/) |

Not confirmed, so check before relying on it:

- No option was tried. "No warning page" means the provider's pages mention none.
- Tailscale: its command pages say it forwards only to the same machine. Forwarding to another container was not tried.
- ngrok: whether signing up asks for a card.
- The free name service (`sslip.io`, the same service as `nip.io`) states no price, no terms and no uptime promise. We read it as free because there is nothing to sign up for.
- The text of the Let's Encrypt subscriber agreement was not read.
- **The certificate may not be issued.** Neither `sslip.io` nor `nip.io` is on the Public Suffix List (checked in the round 1 review, list of 7 December 2026). Let's Encrypt counts 50 certificates a week per registered domain using that list, so all names under `sslip.io` share one allowance of 50, and all names under `nip.io` share another. On a busy week the first certificate can fail, and guests would see a browser security error. So `nip.io` is no safe fallback for this.
- Whether Caddy's second certificate provider (ZeroSSL) steps in without an email address was not confirmed from the provider's own pages. Do not count on it.
- Oracle: the pages say the address stays when the server is stopped. That it also stays through a reboot is our reading.
- Whether the Oracle account already lets ports 80 and 443 in.

### The pick, and what we give up

**Picked: the server's own public address, with a free `sslip.io` name and an automatic certificate.**

No free option does everything we want. We wanted: free, nothing for a guest to install or click past, and no ports opened.

- Tailscale Funnel was our first guess. Its free plan does not allow business use.
- Cloudflare needs a paid domain. A free account alone gives no public name.
- ngrok shows guests a warning page.
- Our own address is free and clean for guests. **The trade-off is that ports 80 and 443 are open to the internet** on a server that also runs our build work. This also goes beyond repo rule 6 (ports 5180–5189), so it needs Nilay's yes.

If Nilay says no to open ports, the next best is ngrok, with its warning page. It is not wired here.

### What Nilay does once

0. **Before the yes: check recent certificate issuance for `sslip.io`.** Search a public certificate log (for example crt.sh, search for `sslip.io`) and count the certificates issued in the last 7 days. Let's Encrypt allows 50 a week for all of `sslip.io` together, so if the count is near 50, wait or use the step 7 quick tunnel instead. Send no project detail in that search.
1. Say yes to this, in these words or your own: "Open ports 80 and 443 on the staging server so the test link stays the same." The yes also covers the Let's Encrypt subscriber agreement, which the server accepts by itself on first start. Write the words and the time in `STATUS.md`.
2. In the Oracle Cloud console, note the server's public IPv4 address.
3. First, on the server, check that nothing else listens on 80 or 443: `ss -ltn` and `docker ps`. If something does, stop here and ask Nilay.
4. In the same console, add two inbound rules, TCP port 80 and TCP port 443, from `0.0.0.0/0`. Put them in a **network security group** attached to the server's network card. A security list covers the whole subnet, not one server, unless you have confirmed the server is alone in its subnet. Add nothing else.
5. On the server, open `infra/staging/.env.staging` in an editor and set these five lines. The name is the public address with dashes in place of dots, then `.sslip.io`. The example uses a made-up address. For the two secrets, make a separate value for each with `openssl rand -hex 32` and type it in the editor. If `GUEST_GATEWAY_SECRET` is already set, keep it. Do not paste them into chat or git.

   ```
   STAGING_FIXED_HOST=203-0-113-7.sslip.io
   STAGING_FIXED_BIND=0.0.0.0
   STAGING_PUBLIC_URL=https://203-0-113-7.sslip.io
   STAFF_GATEWAY_SECRET=<32+ characters, typed on the server>
   GUEST_GATEWAY_SECRET=<32+ characters, typed on the server>
   ```

The staff secret means staff tools need a header that the public link never adds. The guest secret means each guest is counted by their own address. `deploy.sh` refuses a real run with the link on if either is empty or under 32 characters. Do not put the real address or the secrets in git.

Leave the server's address as it is. Oracle can also "reserve" an address that outlives the server, but that is a new address, so it would change how you reach the server too. Its price is not confirmed.

### Switch it on (one command)

Staging must already be up (steps 1 to 5). Run the command without `--apply` first. If a line in the file is wrong, it prints "Fixed link not ready" or "Public link not ready".

```bash
COMPOSE_PROFILES=fixed-link bash infra/staging/deploy.sh deploy --apply
```

It rebuilds the web app for the new link, once, and starts the link. Then open `https://<your name>.sslip.io/_api/health` on a phone using mobile data. The first start can take a minute while the certificate is made.

The same checks apply to `rollback --apply`, and to `COMPOSE_PROFILES='*'`, which switches on every profile.

If it does not open, read the log. If the log shows the certificate was refused (a rate limit), Caddy retries by itself. Meanwhile use the step 7 quick tunnel. The log also may show a note about HTTP/3 (UDP 443). That is harmless: only TCP is opened, and browsers fall back to it.

```bash
docker compose -p plansy-staging --env-file infra/staging/.env.staging -f infra/staging/compose.yaml --project-directory infra/staging logs fixed-link
```

A plain `deploy.sh deploy --apply` later should leave the link running.

**The first deploy after the front door got its inner port (8081) needs the link's profile.** A plain deploy does not replace a running link. A link started before that change still points at the old port, so all its visitors share one address and one sign-in limit. Run the command above once, with `COMPOSE_PROFILES=fixed-link` (for the quick link of step 7, `COMPOSE_PROFILES=public`). The quick link then gets a new web address, so follow step 7 again from its first numbered point.

After `deploy.sh down`, switch it on again with the command above. Always use that command to switch it on. Do not start the link with a bare `docker compose ... up`: that skips the `deploy.sh` checks (both secrets, address, name). The link's own start script only refuses a bind other than `0.0.0.0`.

### Switch it off

```bash
docker compose -p plansy-staging --env-file infra/staging/.env.staging -f infra/staging/compose.yaml --project-directory infra/staging --profile fixed-link rm -sf fixed-link
```

Then empty `STAGING_FIXED_BIND`, put `STAGING_PUBLIC_URL` back to `http://127.0.0.1:5188`, remove the two Oracle rules and run `bash infra/staging/deploy.sh deploy --apply`. The certificate stays saved for next time.

### While the link is on

- **Anyone with the link can sign in as any number** when `STAGING_SEED_SIGNIN=on`. Staging holds test data only. No real names, numbers or contacts.
- **A fixed link makes that matter more.** It never changes, and every certificate is listed in public logs. Expect strangers and bots to find it. It is not a secret.
- **Staff tools need the staff secret.** With the link on, `STAFF_GATEWAY_SECRET` is set, so a stranger who signs in as a staff number still gets "staff tools open only through the staff gateway". Still give a staff role only to a made-up test account.
- **Each visitor is counted by their own address.** The link passes the visitor's address to the front door's inner port (8081), and the front door passes that one address on. It ignores any address a caller writes. Never publish port 8081. People on one office or phone network can still share an address. Over the SSH tunnel everyone shares one address.
- **Open only ports 80 and 443 in Oracle.** Docker's open ports skip the server's own firewall (ufw), so the Oracle rules are the gate.
- **If the free name stops answering,** go back to step 7. The same name ending in `.nip.io` is the same service and shares the same kind of certificate limit, so it is no safe fallback.

## Redeploy and check a guest link

Use this after guest changes are merged: a guest with a shared link and no account can open the plan, vote, pitch a spot and ask Tilly. Staging must already be up (steps 1 to 5). A person runs this on the server.

**1. Check the guest secret.** `infra/staging/.env.staging` should set `GUEST_GATEWAY_SECRET` (see the settings table above). With it, each guest is counted by their own address when they come through a public link. With a public link on, `deploy.sh` refuses a real run without it.

**2. Redeploy from `main`.**

```bash
git pull --ff-only
bash infra/staging/deploy.sh deploy            # dry run: read it
bash infra/staging/deploy.sh deploy --apply
bash infra/staging/deploy.sh status
```

Must be seen: the migration step applies `20261212450000_ps11_01_guest_pitches.sql` (and any other new one), and `status` shows `api` as healthy and `web` as running. If a public link is up, add its profile in front of the `deploy` lines: `COMPOSE_PROFILES=public` for the quick link (step 7), `COMPOSE_PROFILES=fixed-link` for the fixed link (step 8). The first deploy after the front door got its inner port needs this, or the link keeps the old port and its visitors share one address (step 8).

**3. Make a test plan.** These calls make the same kind of plan the web and phone apps make (`"mode":"open"`). A phone build made before this change still makes older plans, and a guest link to one of those says "This link has expired". The calls need `STAGING_SEED_SIGNIN=on` (sign-in, above) and `jq`. The number and plan are made up.

```bash
DOOR=http://127.0.0.1:5188
DAY=$(TZ=Africa/Nairobi date -d tomorrow +%F)
KEY=$(curl -s -X POST $DOOR/_api/auth/otp/verify -H 'content-type: application/json' -d '{"phone":"+254000000101","code":"123456"}' | jq -r .accessToken)
CODE=$(curl -s -X POST $DOOR/_api/plans -H 'content-type: application/json' -H "authorization: Bearer $KEY" \
  -d "{\"occasion\":\"dinner\",\"mode\":\"open\",\"planDate\":\"$DAY\",\"proposedWindow\":{\"start\":\"${DAY}T16:00:00Z\",\"end\":\"${DAY}T19:00:00Z\"}}" | jq -r .plan.linkCode)
echo "$DOOR/p/$CODE"
curl -s $DOOR/_api/guest/plans/$CODE | jq '{status, suggest, you}'
curl -s $DOOR/_api/guest/plans/nosuchlink1 | jq .error.code
```

Must be seen: a link ending in a 10-character code (not `null`); then `"status": "gathering"`, `"suggest": "open"`, `"you": null`; then `"link_gone"`.

**4. Open the link as a guest.** Use a private window with no sign-in. Over the SSH tunnel use Chrome or Firefox (the guest cookie is marked secure, and some browsers will not keep it over plain `http`). With a public link, a phone works: open `<public link>/p/<code>`.

| Do this | Must be seen |
| --- | --- |
| Open the link | The plan, "Which places work?", and "Pitch a spot and ask Tilly". Not "This link has expired" |
| Tap **I'm in** in that panel | "Pitch a spot" and "Ask Tilly" |
| **Suggest a place**, type part of a name, **Find**, **Add** | "<name> is on the list", and the place appears under "Which places work?". If nothing is ever found, staging has no places yet (see "places on staging" above) |
| Tap **In** on that place | The button stays filled and totals show |
| Ask Tilly "somewhere for dinner" | A short answer, with places or a plain "I couldn't find that". No booking, no names of people |
| Reload the page | Still in, same vote, "Your place is on the list" |

**Optional: turn on Tilly's free model hosts (plan/19 rows 1.10 and 1.11).** With nothing set, Tilly reads every Ask by its rules, as before. With the free hosts on, Tilly tries Groq, then Cerebras, then Gemini Flash-Lite. When one hits its free limit, the same Ask goes straight to the next, with no waiting. When all are at their limit, the rules answer. The free hosts cost $0.

1. Nilay makes the three free keys (Groq console, Cerebras cloud, Google AI Studio) in his own accounts.
2. On the server, open the settings file in an editor and type the values in. Never on a command line, in chat or in git:
   ```bash
   nano infra/staging/.env.staging
   chmod 600 infra/staging/.env.staging
   ```
   Set these names:
   ```
   TILLY_MODEL_PROVIDER=openai-compat
   TILLY_MODEL_CHAIN=groq,cerebras,gemini
   GROQ_API_KEY=...            CEREBRAS_API_KEY=...            GEMINI_API_KEY=...
   TILLY_GROQ_MODEL=...        TILLY_CEREBRAS_MODEL=...        TILLY_GEMINI_MODEL=...
   TILLY_BOOKING_HOSTS=
   ```
   Pick each model from the host's own models page on the day. On 8 Dec 2026 those pages listed, for example, `openai/gpt-oss-20b` (Groq), `gpt-oss-120b` (Cerebras) and `gemini-3.1-flash-lite` (Gemini); free-tier models change often, so check first. A host with no key or no model is skipped. Leave `TILLY_BOOKING_HOSTS` empty: no free host reads venue booking replies until one passes the booking bake-off (plan row 1.13). After a pass, copy the report's line as it is. Each entry is `host:model`: change the model and that host reads no bookings until it is run again. Never write the line by hand.
3. Redeploy: `bash infra/staging/deploy.sh deploy --apply`. Only the `api` and `worker` containers read these settings.
4. Check: Ask something on staging. It should answer, and it should still answer if every host is at its limit. (`describeLive` in `services/agents/src/live/config.ts` reports `chain: groq ready, ...` without keys, but the API does not print it at start yet.) A typo in `TILLY_MODEL_CHAIN` stops the API at start: read `deploy.sh status` and the API log.

To switch it off again, empty `TILLY_MODEL_PROVIDER` and redeploy. To change a key, see `docs/runbooks/rotate-a-key.md`.

## Roll back

| Problem | Command |
| --- | --- |
| Close the fixed public link | Step 8, "Switch it off" |
| The new version misbehaves; the database is fine | `bash infra/staging/deploy.sh rollback --apply` (the previous images, no rebuild) |
| A migration broke the data | `bash infra/staging/deploy.sh rollback --restore-db --apply` (the previous images plus the newest backup) |
| Stop staging altogether | `bash infra/staging/deploy.sh down --apply` (the database, images and backups stay) |
| Start over from zero | Take a backup, drop `tonightly_staging` by hand, then run step 4 again. Only with Nilay's yes |

Each command shows its plan first if you leave out `--apply`.

## Rules this set-up keeps

- **Nothing runs by itself.** No GitHub Actions, no schedule, no agent deploys (repo rule 11). A person runs `deploy.sh` on the server.
- **Dry run is the default.** Without `--apply` the script runs only `docker compose config`, which reads files, and prints the steps.
- **One port, localhost only.** The front door binds to `127.0.0.1:5188`. The API, web and database have no host port. The one exception is step 8, off until Nilay says yes.
- **Secrets by name only.** Values live in `infra/staging/.env.staging` on the server (mode 600, git-ignored). The script never prints them.
- **No personal data in git.** Backups stay in `infra/staging/backups/` on the server, git-ignored, and only the last 7 are kept. Staging has test people only. No copy of production data, ever (plan/01).
- **Search engines stay out.** Every response carries `X-Robots-Tag: noindex`.

## Known limits

- **An old public link shares one rate limit.** A link started before the front door got its inner port shows the API every visitor at the same address, so one bot can use up the sign-in limit for every tester. Deploy once with the link's profile to fix it (step 8).
- **The fixed link may not get a certificate.** All `sslip.io` names share one Let's Encrypt allowance of 50 a week (step 8, "Not confirmed").
- **Map pins on the web map are off.** `/api/places` reads through Supabase's REST API, and the stack's REST API serves the main local database, not `tonightly_staging`. Search, place pages and Plans go through our API and work.
- **Live vote totals use polling** (every 15 s on web). Supabase Realtime serves the main local database only. Both apps already fall back to polling.
- **The mobile app** can point at staging through `EXPO_PUBLIC_API_URL=<STAGING_PUBLIC_URL>/_api` in a test build. Building the Android test build is B36's job, not this one.
- **The API connects as `postgres`** on the stack's private network. A dedicated login, a member of `service_role`, `authenticated` and `anon`, is the production way (`apps/api/.env.example`). Do that before real users, not for staging.
- **Images are large** (the whole workspace with its dependencies). Fine for staging. Production images should be slimmed later.
