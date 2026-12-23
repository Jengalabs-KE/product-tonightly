# Runbook: rotate a key or password

## You are here because

- A key or password may have leaked (it was pasted in chat, committed, sent in an email, or a laptop was lost), or
- it is a planned change (someone left, or the key is old).

If it may have leaked: **change it first, investigate after.** A leaked key stays dangerous until it is replaced.

## First two minutes

1. Write down **which key, by name only** (never the value) and how it may have leaked.
2. Find where it is used (table below).
3. If it was committed to git, it is public for good. Rotate it. Do not rewrite or force-push history: tell Nilay, he decides.

| Name | Used by | Made by | What happens when it changes |
| --- | --- | --- | --- |
| `SUPABASE_JWT_SECRET` | API (signs access tokens) | You, `openssl rand -hex 32` | Every access token signed with the old key stops working. Apps refresh and carry on. Short sign-out blips |
| `API_HASH_KEY` | API (hashes of sign-in codes, device IDs, rate-limit buckets) | You, `openssl rand -hex 32` | Hashes made with the old key no longer match: pending sign-in codes stop working, rate-limit counters start again, and anything that compares a stored device hash may ask for a new sign-in. Test it on staging first |
| `STAFF_GATEWAY_SECRET` | API and the staff access gateway | You, `openssl rand -hex 32` | Staff routes refuse until the gateway has the new value. Empty on staging |
| `SUPABASE_SERVICE_ROLE_KEY` | API file-deletion queue | The Supabase stack | Empty on staging. In production: rotated in the host's secret store |
| `DATABASE_URL` (the password in it) | API and worker | The database | On staging it is the shared stack's `postgres` login, used by the whole build. **Do not change it for staging alone**: ask Nilay. Production gets its own login |
| `ALERT_SMTP_PASS`, `WHATSAPP_TEST_ACCESS_TOKEN`, `NTFY_TOPIC`, `HEARTBEAT_PING_URL` | `infra/monitoring/monitoring.env` | The mailbox, Meta console, you, the watcher service | Alerts on that route stop until the new value is in |
| `GROQ_API_KEY`, `CEREBRAS_API_KEY`, `GEMINI_API_KEY` | API and worker on staging (Tilly's free model hosts, plan/19 row 1.11) | Groq console, Cerebras cloud, Google AI Studio, in Nilay's accounts | **Revoke at the host first.** Until the new key is in, that host is skipped and Tilly uses the next one, or its rules. Each key goes only to its own host and is never shown in logs or errors |
| `GOOGLE_PLACES_API_KEY`, `AI_MODEL_API_KEY`, `PARTNER_BOOKING_API_KEY`, `PARTNER_TICKETS_API_KEY`, `MAP_TILES_API_KEY` | Not on staging yet | The vendor's console, in Nilay's account | **Revoke at the vendor first**, then replace. Only Nilay can log in there |

Check what is set, by name only (never print values):
```bash
grep -o '^[A-Z_]*=' infra/staging/.env.staging | sort        # names present
grep -c '^SUPABASE_JWT_SECRET=.\+' infra/staging/.env.staging  # 1 = set, 0 = empty
```

## Fix (keys made on the server)

1. **Make the new value on the server**, and put it straight into the file in an editor. Do not type it on a command line (shell history keeps it) and do not paste it into chat.
   ```bash
   openssl rand -hex 32          # shows the value on screen: copy it into the editor, then clear the screen
   nano infra/staging/.env.staging
   chmod 600 infra/staging/.env.staging
   ```
2. **Restart what reads it.** `deploy.sh` reads the settings file itself; a hand-run `docker compose` does not. Use a subshell so the values never stay in your shell:
   ```bash
   ( set -a; . infra/staging/.env.staging; set +a; \
     docker compose -p plansy-staging -f infra/staging/compose.yaml --project-directory infra/staging up -d --force-recreate api worker )
   ```
   Keys read only at build time do not exist here: the web image holds public addresses only, no secrets.
3. **Alert keys:** edit `infra/monitoring/monitoring.env`, then test the route alone:
   ```bash
   echo test | ALERT_ROUTES=email bash infra/monitoring/alert.sh TEST "Plansy key rotation test"
   ```
   (swap `email` for `whatsapp` or `ntfy`). The route must say `sent` or `N of N delivered`, not `skipped` or `FAILED`.
4. **Vendor keys:** revoke the old key in the vendor's console first (Nilay), create the new one, put it in the settings file by name, restart as in step 2.
5. **Old copies:** delete the old value from anywhere it was kept (a notes app, a chat, an email). If it was in chat, ask whoever holds the chat to delete the message; assume it was read.

## Check it worked

```bash
bash infra/monitoring/healthcheck.sh       # api, web, database, worker all OK
```
Sign in on staging with a fake number. For the old value, confirm it no longer works: a request that used the old token or key must now be refused.

## Tell people

Tell Nilay: which key by name, when, why, and whether the old value was exposed anywhere public. One line in `STATUS.md`. Never write the value, even the old one.

If personal data could have been reached with the leaked key, this is a breach: stop and tell Nilay at once. Kenya's Data Protection Act 2019 sets notice duties and he decides what we send.

## Production later

Production keys live in the host's secret store, not in a file. Rotation there is the same steps with a staged roll (new key accepted alongside the old, then the old removed) where the service allows it. Write that plan before the beta.

## Walked once

Not yet. When walked on staging (rotate `API_HASH_KEY` and one alert key): date, who, minutes taken, what was wrong in this page.
