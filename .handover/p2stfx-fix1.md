Status: finished
Model and effort I ran as: sonnet, medium
What I did: Proved both staging images against today's main with a real `docker build`; two new breaks found and fixed (ranking packages missing from both installs, brand/v2/tokens.json dropped from the web context).
Closed F1 to F6 in `deploy.sh`, each with a test that uses a stand-in docker (`test-fake-docker.sh`); each test failed on the old script and passes on the new one.
F2 also found that `compose.yaml` never passed `STAGING_SEED_SIGNIN` to the API, so I added it (off when empty) and rewrote the sign-in section of the runbook.
Files changed: infra/staging/api.Dockerfile, web.Dockerfile, web.Dockerfile.dockerignore, deploy.sh, test-staging.sh, test-fake-docker.sh (new), compose.yaml, staging.env.example; docs/ops/STAGING.md; .handover/p2stfx-fix1.md
Wiring files touched: none
Main commit proved against: 599bc0933b5f42f6f01bb4d717d8bc4f7c5ccd30; proof: docker build, but on a scratch copy (see Known limits). The real `test-staging.sh --build` was not run as written.
Tests run and result:
- `bash infra/staging/test-staging.sh`: pass, 34 `ok` lines, 0 FAIL, exit 0. Includes `ok   dry run deploy exits 0`.
- `shellcheck --severity=warning` on deploy.sh, test-staging.sh and test-fake-docker.sh: no output, exit 0 (shellcheck-py installed outside the repo).
- `bash infra/staging/deploy.sh deploy` (dry run): "Dry run finished: 8 steps listed, nothing changed.", exit 0.
- Image build proof (second-best, scratch copy of origin/main with my infra/staging copied in): api: build exit 0 ("naming to docker.io/library/plansy-staging-api:test done"); web: build exit 0 ("naming to docker.io/library/plansy-staging-web:test done", then DONE 41.0s). Before my fixes the same builds stopped: api with `Could not resolve "@tonightly/geo"` (from packages/ranking/src/client.ts), web with `ENOENT ... /repo/brand/v2/tokens.json`.
- `docker image ls` for plansy-staging: none left (I removed `:test` images). I started a Docker daemon in this container for the proof and stopped it afterwards.
Self-check against the brief:
- Both images build from main: yes, with the scratch-copy caveat below. `[r2-1] api image builds` and `[r2-1] web image builds` from the real `--build` run are "not run as written": the first real `--build` run failed only on the sandbox (Docker Hub 429 on node:22.23-slim, then the proxy CA breaking corepack). Re-run `bash infra/staging/test-staging.sh --build` on the server.
- F1: two stand-in cases pass: only "cannot drop" gives exit 0 with no warning; any other error restarts the containers (`up -d --no-build` is in the call log), prints the error lines, then exits non-zero.
- F2: `STAGING.md` table row and `staging.env.example` line 16 no longer say the code is printed in the API log; the sign-in section is now "How a tester signs in" (set STAGING_SEED_SIGNIN to the word `on`, deploy, enter any phone number and any 6 digits). `absent` and `check` lines are in test-staging.sh and failed against the old files.
- F3: stand-in pg_dump failing and being killed (SIGTERM sent to deploy.sh) leaves no `.partial`; an old stale `.partial` is removed at the start of a backup.
- F4: failed build leaves :previous as it was; good build moves :previous to the image that was running; rollback with no :previous stops with "no plansy-staging-api:previous image ..." and makes no tag or compose call.
- F5: stopped database container and a network on 0.0.0.0 each stop `deploy --apply` before any build.
- F6: `compose up -d --remove-orphans --wait --wait-timeout 180` (also on rollback); the old "Wait for the API health check" wording is gone.
- Dry run changes nothing and exits 0: yes (above).
- shellcheck clean: yes.
- `:test` images removed: yes.
Known limits:
- The image proof used a scratch copy where I changed only the FROM line (mirror.gcr.io copy of the same node:22.23-slim) and added the sandbox proxy CA to the build stage. Install and build commands, the ignore files and the repo are exactly as committed. The real `--build` is still to be run on the server.
- The seeded sign-in text is read from the API code on main, not run. `compose.yaml` did not pass the variable before this change; the first real deploy should check that sign-in works.
- F4 and F6 are in one commit, and the F5 commit also holds the new stand-in docker and test harness.
- `compose up --wait` assumes the compose services that have health checks report healthy within 180 seconds. Not run against real compose.
What is left or risky:
- Not in this part: the shared rate-limit bucket behind the proxy (`compose.yaml:26`, `Caddyfile:13`), a half-built database after a failed `init`, the hand-kept schema list, and `GIT_COMMIT` not passed to the API.
- While the seeded sign-in is on, anyone who can reach staging signs in as any number. The runbook says to switch it off when the phone link (step 7) is open.
- main moves fast: another import of a not-installed workspace package would break the images again. The real `--build` on the server is the check.
Blocked on (only if blocked): n/a

## Founder said
nothing
