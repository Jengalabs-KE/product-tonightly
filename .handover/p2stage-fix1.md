Status: finished
Model and effort I ran as: sonnet, medium
What I did: Fixed findings 1, 2, 4, 5 and 10 (Dockerfiles, backup/restore scope, runbook compose commands). Finding 3 (sign-in) cannot be fixed in my files: the runbook now says honestly that sign-in does not work. Finding 6: shellcheck and the real build run are not done (see limits).
Files changed: infra/staging/api.Dockerfile, infra/staging/web.Dockerfile, infra/staging/deploy.sh, infra/staging/test-staging.sh (new), docs/ops/STAGING.md, .handover/p2stage-fix1.md

| Finding | What I changed | Test |
| --- | --- | --- |
| 1 blocker | both installs: `--frozen-lockfile --config.strict-dep-builds=false` | test-staging.sh [1] (api, web) |
| 2 blocker | both builds: `pnpm --filter "@tonightly/api..." build` and `"@tonightly/web..."` | test-staging.sh [2] (api, web) |
| 3 blocker | Goes to a later fix part (orchestrator, 2 Dec: covered by part p2seed on oracle/p2seed, seeded staging sign-in, off by default). Not in my files. What I did here only: Needs Nilay's call and an API change (apps/api is outside my files). Runbook: removed "read the code in the API log"; added "Sign-in does not work on staging yet" with the two options (staging-only code read for +254 000, or seeded test sign-in) and a warning not to use TONIGHTLY_ENV=local | quoted line: "**Sign-in does not work on staging yet.** The API shows mock sign-in codes only when `TONIGHTLY_ENV=local`..."; test-staging.sh [3] |
| 4 major | every compose command in the runbook (logs, tunnel up, tunnel logs) now has `--env-file infra/staging/.env.staging --project-directory infra/staging` | test-staging.sh [4] (no bare compose line) |
| 5 major | pg_dump and pg_restore limited to `-n public -n private -n pseudo -n ranking -n wh_export -n staging_ops`; dump written to `.partial`, renamed on success, removed on failure; a failed restore warns and the script still restarts the containers | test-staging.sh [5]; proved on a throwaway database built from all 40 migrations (dropped after): scoped dump ok, scoped restore ran with 16 "cannot drop" lines (inherited constraints, one function with dependents), old whole-database restore ran with 758 errors |
| 6 major | Not fully done: `bash -n deploy.sh` passes; shellcheck not installed and I was not allowed to fetch it; the real install+build commands were queued behind the heavy gate for 40+ minutes (both slots held by other sessions) and had not started | see limits |
| 10 minor (line I changed) | web image `COPY --from=build --chown=node:node /repo /repo` | test-staging.sh [10] |

Tests run and result:
- `bash infra/staging/test-staging.sh`: 13 ok, 0 FAIL, exit 0. Against the old files (changes set aside): 12 FAIL.
- `bash infra/staging/deploy.sh deploy` (dry run): exits 0, 8 steps, "compose.yaml is valid", step 5 shows the `-n` schema list and `.partial`. "Dry run finished: 8 steps listed, nothing changed."
- Docker compose config: validated inside deploy.sh with placeholders (the example env file has empty required values, so a bare `config` on it correctly refuses).
- Full turbo lint/typecheck/test: not run; no application code changed (only infra and docs).
- git diff --stat 86f0438 HEAD (my changes only): docs/ops/STAGING.md 12, api.Dockerfile 4, deploy.sh 17, test-staging.sh 26 (new), web.Dockerfile 6, .handover 1. `git diff main` is not useful: main lacks the whole p2stage branch.

Self-check against the brief:
- Each blocker and major has a fix and a test or quote: 1, 2, 4, 5 yes. 3 moved to a later fix part by the orchestrator (stopgap doc line only). 6 only partly (no shellcheck; real build run still queued).
- No file outside the list changed: yes, the stat above lists only infra/**, docs/ops/STAGING.md and the hand-over.
- Hand-over says finished: yes, finding 3 handed to the later fix part on the orchestrator's instruction.

Known limits:
- Finding 3 goes to a later fix part (p2seed on oracle/p2seed). The runbook line "Sign-in does not work on staging yet" is a stopgap: the later part should replace it once the seeded sign-in is merged.
- Finding 6: shellcheck not run. The install+build run outside Docker was started in the background as a clean copy but is still waiting for a heavy-test slot; the reviewer ran the same commands with the fixes and both passed (.review/p2stage-r1.md). Logs when it finishes: `.../scratchpad/{api,web}-{install,build}.log`, status in `done.log`.
- The restore still exits non-zero with 16 benign "cannot drop" lines; the script warns and carries on. I did not compare row counts after the restore.
- Real image builds, `deploy --apply`, front door and the web chown (10) not run (no deploys allowed).
- Minors 7, 8, 9, 11 and lows 12, 13 untouched, as the brief says.

What is left or risky: finding 3 (later fix part); finding 6 evidence; review 2 should re-run the build commands.
Blocked on (only if blocked): not blocked. Finding 3 handed to the later fix part.

## Founder said
nothing
