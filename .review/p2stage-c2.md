Check: 2
Fixed: 2
Still open: 0
Tests: pass

Scope: only the round 2 fix (`git diff c3a894e 21701f4`, merged into oracle/p2stage at 2d47a96) and its test. The two findings come from `.review/p2stage-r2.md`. Minors 3 to 5, low 6 and staging sign-in are out of scope and not counted. Reviewer: chk4 (opus, high), a fresh session that did not write this code. I used chk3's report (`.review/p2stage-c1.md`) only as a guide. Every output below comes from my own runs in this session.

`git diff --stat 21701f4 HEAD` (HEAD = oracle/p2stage b3cc0e8 plus this part's two files): `.claude/settings.json`, `.handover/p2stage-chk3.md`, `.handover/p2stage-chk4.md`, `.review/p2stage-c1.md`. Nothing under `infra/` changed after the fix, so the fix commit is the code on the branch.

How I ran the builds: this cloud container has no Docker daemon (`docker info`: "failed to connect to the docker API at unix:///var/run/docker.sock"). I exported each commit with `git archive` into its own scratch folder. Then I pruned each copy with a small script I wrote. It follows Docker's .dockerignore rules: `**` spans folders, the last matching pattern wins, a match on a parent folder counts, and `!` re-includes. I then ran each Dockerfile's exact install and build commands with its env values (`CI=1`, `NEXT_TELEMETRY_DISABLED=1`, the three `NEXT_PUBLIC_*` values from compose's default build args). Local Node v22.23.5 and pnpm 12.23.0, the same pnpm the repo pins and the image's corepack uses. The repo has no root `.dockerignore`, so each Dockerfile's own ignore file is the only one Docker applies.

What the prune left:
```
web, fixed ignore (21701f4):  kept 2197 files, removed 541;  brand/ holds: tokens.json
web, old ignore (c3a894e):    kept 2195 files, removed 542;  brand/: 0 files kept
api (21701f4):                kept 2196 files, removed 542;  brand/: 0 files kept
.env* files kept (all copies): only .env.example files (7)
```

## 1. [blocker] The web image did not build: fixed

I reproduced both causes before the fix. Both pass with it.

Cause (a), brand tokens. Pre-fix copy (c3a894e, old ignore, old filter), `pnpm --filter "@tonightly/web..." build`:
```
packages/ui-web build: Error: ENOENT: no such file or directory, open '.../ctx/web-before/brand/tokens.json'
packages/ui-web build:     at loadTokens (.../packages/ui-web/scripts/sync-tokens.mjs:15:21)
Error: ERR_PNPM_RECURSIVE_RUN_FIRST_FAIL                       exit 1
```

Cause (b), the API contract files. This copy has the fixed ignore but the old install filter `--filter "@tonightly/web..."` (install: `Scope: 8 of 24`). ui-web now builds, and `next build` stops at the type check:
```
apps/web build: ✓ Compiled successfully in 7.7s
apps/web build: ../api/src/modules/takes/contract.ts(7,87): error TS2307: Cannot find module '@tonightly/contracts' ...
apps/web build: ../api/src/modules/takes/contract.ts(8,19): error TS2307: Cannot find module 'zod' ...
  (+ 4 x TS7006 in takes/contract.ts; 2 x TS2307 and 3 x TS7006 in whatsapp/contract.ts: 11 errors in all)
apps/web build: Failed to type check.                          exit 1
```

With the fix (21701f4 copy, fixed ignore), the exact web.Dockerfile commands:
```
pnpm install --frozen-lockfile --config.strict-dep-builds=false --filter "@tonightly/web..." --filter "@tonightly/api..."
  Scope: 10 of 24 workspace projects ... Packages awaiting approval: esbuild ... Done in 21.1s     exit 0
pnpm --filter "@tonightly/web..." build
  packages/ui-web build: Tokens are up to date.
  packages/ui-web build: Wrote dist/tokens.css and dist/styles.css
  apps/web build: ✓ Compiled successfully in 7.2s
  apps/web build:   Finished TypeScript in 9.6s ...
  apps/web build: ✓ Generating static pages using 3 workers (17/17) in 829ms
  apps/web build: Done                                                                           exit 0
```
The start command's files exist afterwards: `apps/web/node_modules/.bin/next` and `apps/web/.next/BUILD_ID`.

The API image is unchanged by the fix and still builds from its own pruned copy:
```
pnpm install ... --filter "@tonightly/api..."   Scope: 4 of 24 workspace projects ... Done   exit 0
pnpm --filter "@tonightly/api..." build         dist/server.js 346.9kb, dist/worker.js 140.8kb   exit 0
```

The fix hand-over pasted a real `docker build` from the server. It shows the same scopes (4 and 10 of 24), the same dist sizes, the ui-web "Wrote dist/tokens.css" line and 17/17 pages. That last line shows Docker kept `brand/tokens.json` through the `!` re-include. My runs agree with it. I count the blocker fixed.

## 2. [major] The earlier fix ran no shellcheck and no real build: fixed

The fix part ran both images' builds with Docker and ran shellcheck, and pasted the output in `.handover/p2stage-fix2.md`. It also added `test-staging.sh --build`, so anyone can re-run the proof on the server. I checked that `--build` cannot report a broken build as passing. I put a stand-in `docker` first on PATH: it fails or passes `docker build` on demand and sends every other command to the real CLI.
```
every build fails:     FAIL [r2-1] api image does not build / FAIL [r2-1] web image does not build   exit=1
only web build fails:  ok   [r2-1] api image builds      / FAIL [r2-1] web image does not build   exit=1
both builds pass:      ok   [r2-1] api image builds      / ok   [r2-1] web image builds           exit=0
--bogus:               Unknown argument: --bogus                                                  exit=2
```
With the real CLI and no daemon, `--build` prints "failed to connect to the docker API" and FAIL for both images. It does not pass silently.

shellcheck 0.11.0 (free: the `shellcheck-py` wheel, put in a scratch folder, not in the repo):
```
shellcheck --severity=warning infra/staging/deploy.sh infra/staging/test-staging.sh    -> no output, exit 0
shellcheck -f gcc (all levels): six info notes, no warnings or errors:
  deploy.sh:107 SC2012, deploy.sh:186 SC2012,
  test-staging.sh:27, 28, 29 SC2016, test-staging.sh:36 SC2015
```
These are the same six notes the fix hand-over pasted. The SC2016 notes are on purpose: the `$` in those single-quoted grep strings must stay literal.

## New problems caused by the fix

None that count.

Notes, not counted:
- The new `[r2-1]` static checks are still string greps. The real proof is `--build`, which needs Docker, so it runs on the server, not in a plain `bash test-staging.sh` run. The script header says so.
- The web image now also holds the API's dependencies (the builder measured 1.82 GB; STAGING.md already says 1 to 2 GB). No secret file is added: only `.env.example` files survive the prune.
- `deploy.sh` builds with `compose build api web`. `--build` uses `docker build`. Both point at the same Dockerfiles from the same context (compose.yaml:34-35, 66-67) and use the same build-arg names (compose.yaml:70-71). No `docker compose build` has run anywhere yet. The first real `deploy --apply` on the server will be the first time.

## Checks this run did, and could not do
- Read: the fix diff in full, the fix hand-over, the round 2 review, chk3's report, both Dockerfiles and both ignore files.
- Pruned-copy install and build, each under `timeout 900`: API with fix (pass), web with fix (pass), web before the fix (fail, cause a), web with the fixed ignore but the old filter (fail, cause b).
- `timeout 900 bash infra/staging/test-staging.sh`: 15 ok, 0 FAIL, exit 0.
- `test-staging.sh --build` with the stand-in docker: exit 1 when a build fails, 0 when both pass, 2 on an unknown argument.
- shellcheck 0.11.0, as above.
- `bash infra/staging/deploy.sh deploy` (dry run, placeholder settings from staging.env.example): "compose.yaml is valid." and "Dry run finished: 8 steps listed, nothing changed.", exit 0.
- Not run: a real `docker build` or `docker compose build` (no Docker daemon in this container); the lean turbo run (the fix touches only `infra/` and a hand-over, not a workspace package, and `next build`'s type check passed). No GitHub Actions, no deploy, nothing paid.
