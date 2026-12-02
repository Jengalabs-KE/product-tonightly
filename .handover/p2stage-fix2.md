Status: finished
Model and effort I ran as: Sonnet 5.5 (sonnet), medium
What I did: Fixed the web image build (blocker 1). Built both images for real with Docker and ran shellcheck, with the output below (major 2). Nothing deployed, no container left running.
Files changed: infra/staging/web.Dockerfile, infra/staging/web.Dockerfile.dockerignore, infra/staging/test-staging.sh, .handover/p2stage-fix2.md

| Finding | What I changed | Test |
| --- | --- | --- |
| 1 blocker (web image does not build) | `.dockerignore`: added `!brand/tokens.json`. Dockerfile: install also has `--filter "@tonightly/api..."` | `test-staging.sh --build` (real `docker build` of both images). Before the fix the web build failed on `brand/tokens.json`; after, it passes. Plus two static checks `[r2-1]` |
| 2 major (no shellcheck, no real build) | `test-staging.sh --build` added, so the proof can be re-run; shellcheck and both builds run here | output below |

Tests run and result:

Before the fix, `heavy -- docker build -f infra/staging/web.Dockerfile ...`: exit 1
```
#9 26.59 packages/ui-web build: Error: ENOENT: no such file or directory, open '/repo/brand/tokens.json'
ERROR: failed to build: failed to solve: process "/bin/sh -c pnpm install ... && pnpm --filter \"@tonightly/web...\" build" did not complete successfully: exit code: 1
```
Only the first cause showed there, because the build stopped at it. The second cause (API contract files) is as the review reproduced it; I did not reproduce it separately.

After the fix, `heavy -- bash infra/staging/test-staging.sh --build` (Docker 29.10.0, aarch64), selected lines:
```
#9 3.720 Scope: 4 of 24 workspace projects
#9 18.35 apps/api build:   dist/server.js      346.9kb
#9 18.35 apps/api build:   dist/worker.js      140.8kb
#11 naming to docker.io/library/plansy-staging-api:test done
ok   [r2-1] api image builds
#9 5.219 Scope: 10 of 24 workspace projects
#9 37.65 packages/ui-web build: Wrote dist/tokens.css and dist/styles.css
#9 58.49 apps/web build: ✓ Compiled successfully in 19.7s
#9 81.45 apps/web build:   Finished TypeScript in 23.0s ...
#9 85.67 apps/web build: ✓ Generating static pages using 3 workers (17/17) in 1668ms
#9 85.85 apps/web build: Done
#12 naming to docker.io/library/plansy-staging-web:test done
ok   [r2-1] web image builds
```
`docker run --rm --network none plansy-staging-web:test node_modules/.bin/next --version`: `Next.js v16.4.6`

`bash infra/staging/test-staging.sh` (static), exit 0:
```
ok   [1] api install ignores build-script block
ok   [2] api builds its workspace packages
ok   [1] web install ignores build-script block
ok   [2] web builds its workspace packages
ok   [10] web image owned by node
ok   [5] backup limited to app schemas
ok   [5] backup written as .partial
ok   [5] restore limited to app schemas
ok   [5] restore failure does not stop the restart
ok   [4] runbook has no bare compose command without --env-file
ok   [3] runbook states sign-in is not possible yet
ok   [3] runbook no longer says to read the code in the API log
ok   [r2-1] web image keeps the brand tokens
ok   [r2-1] web image installs the API's packages
ok   dry run deploy exits 0
```

shellcheck 0.11.0 (`docker run --rm -v <infra/staging>:/mnt:ro koalaman/shellcheck:v0.11.0 deploy.sh test-staging.sh`): exit 1 because of info notes only:
```
In deploy.sh line 107:      SC2012 (info): Use find instead of ls ...
In deploy.sh line 186:      SC2012 (info): Use find instead of ls ...
In test-staging.sh line 27: SC2016 (info): Expressions don't expand in single quotes ...
In test-staging.sh line 28: SC2016 (info)
In test-staging.sh line 29: SC2016 (info)
In test-staging.sh line 36: SC2015 (info): Note that A && B || C is not if-then-else.
```
(condensed to one line each). The same command with `--severity=warning`: no output, exit 0.

Compose, `COMPOSE_PROFILES=public docker compose --env-file <placeholder file> -f infra/staging/compose.yaml --project-directory infra/staging config --services`, exit 0:
```
api
worker
web
front
tunnel
```

Deploy dry run, `bash infra/staging/deploy.sh deploy`, exit 0:
```
Note: not set yet: DATABASE_URL SUPABASE_JWT_SECRET API_HASH_KEY (fine for a dry run).
    compose.yaml is valid.
Command: deploy   Mode: DRY RUN   Front door: 127.0.0.1:5188   Database: tonightly_staging
[1] Check the server's Supabase stack is up and bound to 127.0.0.1
[2] Check the staging database exists (if not: run 'init' first)
[3] Keep the running images as :previous so rollback has something to go back to
[4] Build the API and web images from this checkout (d84fadb)
[5] Back up tonightly_staging to infra/staging/backups/ (keep the last 7)
[6] Apply new migrations from supabase/migrations to tonightly_staging (each once, in order, recorded in staging_ops.applied)
[7] Start or replace the containers (front door on 127.0.0.1:5188 only)
[8] Wait for the API health check, then show status
Dry run finished: 8 steps listed, nothing changed. Add --apply to run them.
```
(step headings only).

Lint, typecheck, unit tests (turbo): not run. I changed only `infra/` and this file; `infra/` is not a workspace package and no app, package or service file changed. Its tests are the ones above. The type check inside `next build` passed.

`git diff --stat main` is not useful here (main lacks the whole p2stage branch). Against this part's start, `git diff --stat c3a894e`:
```
 .handover/p2stage-fix2.md                 | (this file)
 infra/staging/test-staging.sh             |  27 ++++++-
 infra/staging/web.Dockerfile              |   3 +-
 infra/staging/web.Dockerfile.dockerignore |   2 +
```

Self-check against the brief:
- Each blocker and major has a fix and a test: the table above; both builds and shellcheck were run here.
- No file outside the list changed: the stat above lists only infra/** and this hand-over.
- Hand-over says finished and is committed: yes. Not pushed (server session: commit only).

Known limits:
- Containers were not started together (that would be a deploy): front door, health checks, database connection and web-to-API calls are untested.
- The web image is 1.82 GB and the API image 1.09 GB; the web one now also holds the API's packages. STAGING.md already says 1 to 2 GB.
- Minors 3, 4, 5 and low 6 from review 2 are untouched: none sits on a line I changed.
- Sign-in on staging still waits for part p2seed (round 1 finding 3).
- I pulled the public `koalaman/shellcheck:v0.11.0` image (free) to run shellcheck; it stays on the server. I removed my two `:test` images.

What is left or risky: nothing beyond the limits above.
Blocked on (only if blocked): not blocked.

## Founder said
nothing
