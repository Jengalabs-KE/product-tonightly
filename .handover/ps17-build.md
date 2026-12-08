Status: finished
Model and effort I ran as: claude-sonnet-5-5 (Sonnet 5.5), high
What I did: compared four free options and wired the server's own address with a free sslip.io name and automatic certificate (compose profile `fixed-link`, off by default). It does NOT match the first guess: Tailscale's free plan is non-commercial only. It needs Nilay's yes to open ports 80 and 443.
Files changed:
- docs/ops/STAGING.md (step 8: comparison, pick, Nilay's steps, switch on and off; Tailscale row in the old fallback table corrected)
- infra/staging/compose.yaml (service `fixed-link`, two volumes, header comment)
- infra/staging/deploy.sh (fixed-link settings check; `down` also removes the new profile)
- infra/staging/staging.env.example (`STAGING_FIXED_HOST=`, `STAGING_FIXED_BIND=`, both empty)
- infra/staging/test-staging.sh (T17 checks)
- infra/README.md
- .handover/ps17-build.md (this file)
Wiring files touched: infra/README.md

Tests run and result (all on commit 9f738739's content):
- `bash infra/staging/test-staging.sh`: pass, exit 0, no FAIL line. Last lines:
  ok   [T17] example host name is empty
  ok   [T17] example bind address is empty
  ok   [T17] no real server name in git (only the made-up 203.0.113 range)
  ok   [T17] runbook: switch on
  ok   [T17] runbook: switch off
- `bash infra/staging/deploy.sh deploy` (dry run): pass. "Dry run finished: 8 steps listed, nothing changed. Add --apply to run them."
- `bash infra/staging/deploy.sh down` (dry run): pass. "$ compose --profile public --profile fixed-link down" then "Dry run finished: 1 steps listed, nothing changed."
- No image build, no container start, no GitHub Actions.

Self-check against the brief:
- Comparison of four options with cost, Nilay's step, restart, guest experience, business use, dated source: the table in docs/ops/STAGING.md step 8, with a "Not confirmed" list under it.
- Off by default: check "default config has no fixed-link service".
- Profile on, forwards only to the front door: checks "forwards to the front door", "forwards nowhere else", "not on the database network". This IS the public-address route, so it publishes ports 80 and 443 and the files say so. Without STAGING_FIXED_BIND=0.0.0.0 they bind to 127.0.0.1 and the service refuses to run.
- Name kept across restarts: the name comes from STAGING_FIXED_HOST (the server's address); the named volume keeps its certificate (check "certificate kept in a named volume").
- Dry run with nothing set exits 0, nothing real in git: this route has no key and no account. Checks "example host name is empty", "example bind address is empty", "no real server name in git".
- Runbook has one-time steps, switch-on, switch-off: yes. The one switch-on command is `COMPOSE_PROFILES=fixed-link bash infra/staging/deploy.sh deploy --apply` (the script reads .env.staging itself, and the web app needs one rebuild). The `--env-file` compose command is given for starting only the link. The existing runbook check still passes.
- Hand-over finished and committed: this file.

Known limits:
- Nothing was started. Not tried: the Caddy command, getting a certificate, the sslip.io name, the Oracle rules, and that a plain redeploy leaves the link running.
- The caddy 2.10.2 Dockerfile was not read. The 2.11 one declares no ENTRYPOINT, which the start script relies on.
- Not read: the Let's Encrypt subscriber agreement text. Not stated by the provider: terms or uptime for sslip.io. Not confirmed: price of an Oracle reserved address.
- The link changes if the server is rebuilt or gets a new public address.
- Through any public link the API sees all visitors as one address, so they share the per-address rate limits (true of the quick tunnel today).
- The T17 checks need `docker compose` and `python3`.

What is left or risky:
Waits for Nilay (exact steps):
1. Decide: open ports 80 and 443 on the server, yes or no. This goes beyond repo rule 6 (ports 5180-5189), on the server that also runs the build work.
2. If yes: write the yes and the time in STATUS.md (it also covers the Let's Encrypt agreement).
3. In the Oracle Cloud console: note the public IPv4 address; allow inbound TCP 80 and TCP 443 from 0.0.0.0/0; nothing else.
4. On the server, in an editor, in infra/staging/.env.staging: STAGING_FIXED_HOST=<address with dashes>.sslip.io, STAGING_FIXED_BIND=0.0.0.0, STAGING_PUBLIC_URL=https://<same name>.
5. A person runs: `COMPOSE_PROFILES=fixed-link bash infra/staging/deploy.sh deploy --apply`, then opens https://<name>/_api/health on mobile data.
If no: the next best free option is ngrok (no ports, but guests see a warning page). It is not wired; it would be a new part. Tailscale Funnel would cost $8 per user a month.
Ports 80 and 443 had no listener on the server on 8 Dec 2026 (`ss -ltn`).

Risk while on: with STAGING_SEED_SIGNIN=on anyone can sign in as any number, and the name is findable in public certificate logs. Test data only; no staff role on any staging account.

Files outside my list that should change (not touched):
- plan/16-next-sprint-backlog.md C10: replace "A free named tunnel needs a Cloudflare account (Nilay)" with "A Cloudflare named tunnel also needs a domain (money). Free route wired: docs/ops/STAGING.md step 8; needs Nilay's yes to open ports 80 and 443."
- infra/staging/Caddyfile, optional, to give each visitor their own rate limit (untested): add `servers { trusted_proxies static private_ranges }` to the global block, and `header_up X-Forwarded-For {client_ip}` inside the `/_api/*` reverse_proxy.

Merge note for ps12: all staging edits are additive blocks, except one changed line in deploy.sh (`down`) and short comment or table lines.

## Founder said
nothing
