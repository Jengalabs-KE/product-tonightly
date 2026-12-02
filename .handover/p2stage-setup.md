Status: finished
Model and effort I ran as: opus, medium
What I did: chose the zero-cost route (everything on jenga-cloud: API, worker, web and a Caddy front door in Docker compose, database tonightly_staging inside the server's existing Supabase stack, reached by SSH tunnel; optional no-account quick tunnel for Nilay's phone, off by default). Wrote infra/staging (compose, two Dockerfiles, Caddyfile, settings template, deploy.sh with dry run as the default) and the runbook docs/ops/STAGING.md (steps for the Mac, variables by name, rollback, cost $0, free limits and free-tier fallbacks). Nothing was deployed, no account made.
Files changed: infra/README.md, infra/staging/{compose.yaml,Caddyfile,api.Dockerfile,api.Dockerfile.dockerignore,web.Dockerfile,web.Dockerfile.dockerignore,staging.env.example,deploy.sh,.gitignore}, docs/ops/STAGING.md, .handover/p2stage-setup.md
Tests run and result:
- bash infra/staging/deploy.sh (dry run, plan): pass. Last lines:
```
    $ for each file not in staging_ops.applied: psql -U postgres -d tonightly_staging < file; record it
    (dry run: not run)

[7] Start or replace the containers (front door on 127.0.0.1:5188 only)
    $ compose up -d --remove-orphans
    (dry run: not run)

[8] Wait for the API health check, then show status
    $ compose ps
    (dry run: not run)

Dry run finished: 8 steps listed, nothing changed. Add --apply to run them.
```
  Also dry-run: deploy.sh init (4 steps listed, nothing changed), deploy.sh rollback --restore-db (3 steps listed, nothing changed), deploy.sh deploy (8 steps listed, nothing changed).
- docker compose config: pass. "docker compose config -q (all profiles, placeholder values): valid, exit 0". Without the three required settings it fails on purpose ("required variable DATABASE_URL is missing a value"). The rendered config shows the only host port as 127.0.0.1:5188.
- bash -n infra/staging/deploy.sh: pass. shellcheck: not installed here, not run.
- pnpm turbo lint/typecheck/test --filter='...[origin/main]': not applicable, no workspace package changed (only infra/, docs/ops/, .handover/). No image build was run: this container has no Docker daemon.
Self-check against the brief:
- Dry run lists each step without touching anything outside the machine: the pasted output; in dry mode `run` only prints, the only command executed is `docker compose config -q` (reads files) and `git rev-parse` (local).
- STAGING.md names every variable by name only and states zero cost: grep for secret-like values (24+ char tokens, postgres:postgres, sk_, eyJ) finds none; the cost table says "Total: $0 a month. Every cost cap is zero."
- No file under .github changed: `git diff --stat 1788b1b -- .github` prints nothing (0 lines).
- Hand-over says Status: finished and is pushed: this file, pushed to claude/p2stage-setup-a1-7sl82r.
- Brief Step 2 items: route picked and recommended with limits (STAGING.md "The choice" and both limit tables); compose + deploy script run only by a person, with dry run (deploy.sh); Mac steps, variables by name, rollback, cost zero (STAGING.md).
Known limits:
- Images were not built here (no Docker daemon in this cloud container); first real build on jenga-cloud may need small fixes (pnpm install filter, node:22.23-slim tag, cloudflared tag 2024.12.2).
- Web map pins (/api/places via Supabase REST) and Realtime only serve the stack's main database, so on staging the map pins are off and vote totals poll (both apps already poll).
- The quick-tunnel link changes on every restart and the web must be rebuilt with it (API URL is baked at build time).
- API connects as postgres on the stack's private network; a dedicated login is for production.
- Free-tier limits in STAGING.md are from memory, marked "check on the day".
What is left or risky: plan/13 lists `.github/` for B34b; this part left it untouched per rule 11. Running deploy.sh --apply needs Nilay's yes and a free server slot (caps total about 1.8 GB memory, 2.75 cores). Step 7 (public link) needs a separate yes.

## Founder said
nothing
