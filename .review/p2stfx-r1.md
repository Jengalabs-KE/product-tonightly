Round: 1
Findings: 8
Blockers: 0
Majors: 1
1. [major] infra/staging/deploy.sh:151-167 (and :119) `:previous` is taken from the `:current` tag, not from the image the containers really run, and it is overwritten even when the new build is the same image. Two normal cases lose the last good rollback target: (a) a deploy whose backup or migration fails after the build leaves `:current` on a new image that never ran; the next deploy then tags that never-run image as `:previous`, and the image staging really ran is gone; (b) a re-deploy of the same commit (the runbook tells you to deploy just to switch `STAGING_SEED_SIGNIN` on or off) builds the same image ID, so `:previous` becomes the running image and `rollback` changes nothing. In (a) the backup failure also says "nothing was changed" although both tags have already moved. Fix: read the running image IDs from the containers (`docker inspect -f '{{.Image}}' "$(compose ps -q api)"`, same for web), and skip the tag when that ID equals the freshly built `:current`; say "the image tags moved, the database and containers did not" in the backup and migration stop messages. Add stand-in tests: "backup fails after a good build, then a good re-run keeps the first image as :previous" and "a same-image re-deploy keeps :previous".
2. [minor] infra/staging/deploy.sh:190, :244, :246 Under `set -e` a failed `compose up --wait` (health not reached in 180 s) ends the run with only compose's own error. In `deploy` there is no plain message and no "roll back with ..." hint, after the database has already been migrated. In `rollback --restore-db` after a bad restore, the F1 message on :246 never prints (the error lines on :236-237 did print, so the exit is still non-zero). Fix: `compose up ... || die "the containers did not become healthy in 180 s; roll back with: deploy.sh rollback --restore-db --apply"` in deploy; in rollback, capture the up result (`|| up_rc=$?`) and print the restore message before exiting.
3. [minor] infra/staging/deploy.sh:51-82, :190, :244 `--wait-timeout` needs Docker Compose v2.17 or newer and nothing checks the server's version. On an older compose the deploy stops at the "start" step, after the backup and the migrations already ran, so staging is left with a new schema under old containers. Fix: in `ensure_stack` (before any build), stop with a plain message unless `docker compose up --help` lists `--wait-timeout`; add a stand-in test.
4. [minor] infra/staging/deploy.sh:211-223 `rollback --restore-db --apply` with no backup file moves both `:current` tags (:219) and only then stops on "no backup in infra/staging/backups" (:223), without restarting containers. The run says nothing about the tags it already changed (older behaviour, but F4's "changes nothing" promise is worded for rollback). Fix: check for the newest backup before the tag loop when `--restore-db` is given; add a stand-in test.
5. [minor] docs/ops/STAGING.md:112-117 Step 5's list still says the script "Keeps the running images as :previous" before "Builds the new images", and "Starts or replaces the containers" without the health wait. The script now builds first, moves `:previous` only after a good build, and waits up to 180 s for health. Fix: reorder the list to match `deploy.sh` and add "waits up to 180 seconds for the health checks".
6. [minor] docs/ops/STAGING.md:129 "The API says in its log whether it is on, or set but ignored." On staging a value that is not exactly `on` (for example `ON` or `true`) gives no log line at all (`apps/api/src/runtime.ts:17-18`; the "ignored" line only fires for `on` outside staging). A typo silently leaves sign-in off. Fix: "After the deploy, the API log says `STAGING_SEED_SIGNIN is on`. If that line is missing, it is off: check the value is exactly `on`."
7. [low] docs/ops/STAGING.md:131 "Sign-in attempts are still counted per IP address." Behind the Caddy front door (and the quick tunnel) every tester reaches the API from the same container address, so it is one shared count for all testers. Fix: add "behind the staging front door all testers share one count" (the shared bucket is already listed as out of this part in the hand-over).
8. [low] infra/staging/test-staging.sh:85-89 F1 has no stand-in case for a non-zero restore with no `pg_restore: error:` line (for example `docker exec` itself failing). The code handles it (:234 `[ -z "$errors" ]`), but no test would catch a regression. Fix: add a case with `FAKE_RESTORE_RC=1` and an output file holding only "Error response from daemon: ...".
Tests: pass (the three brief tests; not run: `test-staging.sh --build`, the real image build, which is not in this round's test list and is not counted as passed)
Verdict: fix needed

## Was the round earned

| Needed | Found | Verdict |
| --- | --- | --- |
| Definition of done with a test per edge case | `.handover/p2stfx-fix1.md` "Self-check" maps F1-F6, the dry run and shellcheck to named tests in `test-staging.sh` | yes |
| Builder's targeted tests pasted | Results given with the key lines quoted (34 `ok`, 0 FAIL, the dry-run line, both build "naming to ..." lines); not the full raw output | yes (summarised) |
| Self-check with known limits | "Known limits" and "What is left or risky" name the scratch-copy build, the unrun seeded sign-in and the untested `--wait` | yes |

## What must be true

| Line | Verdict | Proof |
| --- | --- | --- |
| Both staging images build from today's main, or the exact outside blocker is named | partly: blocker named, real `--build` not run | Hand-over: scratch copy of main at 599bc093 built both images (FROM line and a proxy CA changed); the real `test-staging.sh --build` hit Docker Hub 429 and the sandbox proxy CA. Not run in this review (not in the brief's test list). Main has moved 15 commits since 599bc093 (head 09eab08): I found no new workspace import by path in `apps/api/src` or `apps/web` (only `packages/ranking`, `analytics`, `contracts`, all in the build context; `analytics` has no runtime dependencies), and `huddle-engine` is a declared API dependency. Reasoned, not built. |
| F1: only "cannot drop" errors exits 0; any other error restarts, then exits non-zero with a plain message | yes, with finding 2 (message lost if the restart itself fails) | `deploy.sh:230-246`; tests "[F1] a restore with only 'cannot drop' errors ..." and "[F1] any other restore error ..." |
| F2: STAGING.md and staging.env.example no longer say the code is printed in the API log; sign-in section says what is true on main | yes, with findings 6 and 7 (wording) | `STAGING.md:16,127-135`, `staging.env.example:16-17`; checked against `apps/api/src/config.ts:63-70,99,106-108`, `runtime.ts:9-18`, `modules/auth/otp.ts:33-37,110-158` on this branch |
| F3: a cut-off backup leaves no `.partial` | yes | `deploy.sh:112-121` (stale `.partial` cleared, EXIT/INT/TERM/HUP traps); tests "[F3] a failed dump ...", "[F3] a dump cut off by a kill signal ...", "[F3] an old .partial is removed ..." |
| F4: failed build leaves `:previous`; good build moves it; rollback with no `:previous` stops and changes nothing | build cases yes; but `:previous` can still be lost (finding 1); rollback yes, `--restore-db` with no backup no (finding 4) | `deploy.sh:148-170,182-186,211-219`; three "[F4]" tests |
| F5: with `--apply`, database not `running` or network not on 127.0.0.1 stops before any build | yes | `deploy.sh:90-103`, matches `scripts/db-start.sh:11-19`; two "[F5]" tests check no ` build` call |
| F6: health step waits for health, or its words match | yes, with findings 2 and 3 | `deploy.sh:189-191,244`: `up -d ... --wait --wait-timeout 180`; only `api` has a health check, the others are waited on to be running |
| Dry run is the default, changes nothing, exits 0 | yes | `bash infra/staging/deploy.sh deploy`: "Dry run finished: 8 steps listed, nothing changed.", exit 0; `git status --short` empty afterwards |
| shellcheck has no warning | yes | `shellcheck --severity=warning` on the three scripts: no output, exit 0 (shellcheck-py installed in the session scratch folder, outside the repo) |
| Ports 5180-5189 | yes | `deploy.sh:61-62`, `compose.yaml:93` |
| Secrets by name only | yes | Tests write made-up values only (`test-staging.sh` "Made-up values only"); no value printed by `deploy.sh` |
| Nothing under `.github` changes | yes | `git diff --stat 2de7710a origin/oracle/p2stfx -- .github` is empty |
| Zero spend | yes | No paid service, account or key added |
| Only `infra/staging/**`, `docs/ops/STAGING.md`, tests and the hand-over changed | yes | `git diff --stat 2de7710a origin/oracle/p2stfx`: 10 files, all in those paths |

## Test output (run in this review, each under `timeout 900`)

`bash infra/staging/test-staging.sh` (exit 0):

```
ok   [1] api install ignores build-script block
ok   [2] api builds its workspace packages
ok   [1] web install ignores build-script block
ok   [2] web builds its workspace packages
ok   [10] web image owned by node
ok   [5] backup limited to app schemas
ok   [5] backup written as .partial
ok   [5] restore limited to app schemas
ok   [4] runbook has no bare compose command without --env-file
ok   [F2] runbook explains how a tester signs in (seeded switch)
ok   [F2] runbook names the seeded sign-in setting
ok   [F2] runbook no longer says sign-in does not work
ok   [F2] runbook no longer says to read the code in the API log
ok   [F2] env example no longer says the code is printed in the API log
ok   [F2] compose passes the seeded sign-in setting to the API
ok   [r2-1] web image keeps the brand tokens
ok   [r2-1] web image keeps the brand v2 tokens
ok   [r2-1] web image installs the API's packages
ok   [r2-1] api image installs ranking (imported by path)
ok   dry run deploy exits 0
ok   stand-in docker is first on PATH
ok   [F5] stopped database container stops the deploy before any build
ok   [F5] network not on 127.0.0.1 stops the deploy before any build
ok   [F5] healthy stack lets a deploy finish
ok   [F6] deploy starts the containers with --wait (waits for the health check)
ok   [F6] no step claims a health wait while only running ps
ok   [F1] a restore with only 'cannot drop' errors ends with exit 0 and no warning
ok   [F1] any other restore error restarts the containers, then exits non-zero with a message
ok   [F3] a failed dump leaves no .partial and no .dump
ok   [F3] a dump cut off by a kill signal leaves no .partial
ok   [F3] an old .partial is removed and a good dump is kept
ok   [F4] a failed build leaves :previous as it was
ok   [F4] a good build moves :previous to the image that was running
ok   [F4] rollback with no :previous stops with a plain message and changes nothing
exit=0
```

`shellcheck --severity=warning infra/staging/deploy.sh infra/staging/test-staging.sh infra/staging/test-fake-docker.sh`: no output, `exit=0`.

`bash infra/staging/deploy.sh deploy` (dry run): 8 steps listed, each "(dry run: not run)", last line "Dry run finished: 8 steps listed, nothing changed. Add --apply to run them.", `exit=0`. `compose config -q` ran against this container's Docker Compose (v5.7.1) and said "compose.yaml is valid."

Not run: `bash infra/staging/test-staging.sh --build` (real image build; outside this round's test list). No `--apply` was run anywhere.

The F4 test "a good build moves :previous" passes because the stand-in's build always makes a new image ID and nothing fails between build and start; it does not cover the two cases in finding 1.

## Look-for answers

1. `deploy.sh` logic: error capture under `set -e` is right for the restore (`&& restore_rc=0 || restore_rc=$?`) and the stack checks (`|| die`). Traps are right for a TERM/INT/HUP (the trap runs after the foreground `docker exec` returns, then the EXIT trap removes the `.partial`); a SIGKILL is covered by the stale-file sweep at the next backup. Tagging order: finding 1. Rollback: finding 4.
2. `STAGING_SEED_SIGNIN`: off when empty (`config.ts:99`, only the exact string `on` is true; `compose.yaml:24` passes empty by default). Refused in production for any non-blank value (`config.ts:70`); `compose.yaml:12` hard-codes `TONIGHTLY_ENV: staging`, so it can only ever be active on staging. Exposure is as the runbook says: any number and any code sign in (`otp.ts:34-37,114`), new accounts get an audit row `auth.staging_seed_account` (`otp.ts:156-158`). The control while the quick tunnel is on is a manual one (switch off or close the link), which the runbook states. The worker also receives the variable (shared `x-api-env`); harmless, it only logs the warning.
3. Stand-in docker: `test-fake-docker.sh` answers every call `deploy.sh` makes and exits 1 on anything else; the harness puts it first on PATH and checks that. The earlier static dry-run check (`test-staging.sh:41`) still calls the real `docker compose config -q`, which only reads files. Each F-test would fail against the old script (old F1 printed a WARNING and exited 0; old F3 had no traps or sweep; old F4 tagged before the build and ran `image tag` and `up` with no `:previous`; old F5 only printed the inspect output).
4. No secrets and no hard-coded personal paths in the diff. Backup path override `STAGING_BACKUPS_DIR` is used only by the tests.
