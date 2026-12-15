# Hand-over: pb7rev review, round 1 (pb7rev-rev1-a1)

Status: finished
Model: opus, effort high

## Founder said

Nothing in this session.

## What was reviewed

`oracle/pb7-takes` at `dfea672d727bd729712cb69ae216a89e93a18c3c`. The head was confirmed with `git fetch origin
oracle/pb7-takes` and had not moved. It was read in a detached worktree of dfea672 under the run folder. Diff
`ae8eaeb...dfea672`, 12 files. Report: `.review/pb7rev-r1.md`. This branch holds only the report and this hand-over.

Result: 9 findings, 0 blockers, 2 majors. Verdict: fix needed.
- Major 1: the new edge cases have no test (web container logic; phone failed delete, failed More Takes, repeated page).
- Major 2: when a friends' page holds no Takes, both apps say "No Takes from friends yet" and show no More Takes, though
  older pages have Takes. When a later page holds only visits, More Takes adds nothing.
- 7 minors (the phone paging race, dropped web reaction taps, the phone's failed-delete message off screen, a stale
  phone Undo error, the raw web Undo error, the phone error line kept across tabs, missing kit paperwork).

## Round 1 earned? (decision 144 (6))

- Definition of done with a test per edge case: no. There is no builder brief or DoD, and several edge cases have no
  test (major 1). The missing paperwork alone is minor 9.
- Builder ran the touched tests plus typecheck and lint: yes, per the STATUS entry (web 1,621 + 48 Takes + 11 Seen,
  mobile 1,657; typecheck and lint clean on both).
- Self-check with known limits: yes (STATUS open minors).

## Look for 5

- Deleting your own Take (phone and web): checked. Finding 5 (and 1).
- More Takes paging: checked. Findings 2 and 3 (and 1).
- Reactions on web: checked. Finding 4 (and 1).
- After posting: checked. Findings 6 and 7.
- Web Yours place-name fill-in: checked. No finding (untested, under finding 1).
- Privacy: checked. No finding.
- Error lines: checked. Finding 7.

## Tests (at dfea672)

`pnpm install --frozen-lockfile` ran once in the review worktree: "Done in 4.9s".

1. Web Takes tests, through the gate:
   `heavy -- timeout 900 pnpm --dir <rev>/apps/web exec vitest run --config "app/(consumer)/takes/vitest.config.ts" "app/(consumer)/takes/_tests/feed.test.tsx" "app/(consumer)/takes/_tests/compose.test.tsx"`
   Result: `heavy: got slot 1 after 207 s` … `Error: Failed to resolve entry for package "@tonightly/ui-web"` …
   `Test Files  2 failed (2)` / `Tests  no tests`. Workspace packages are not built in a fresh checkout, so no test
   ran. This is not the change's fault. Note: the Takes web tests live outside `apps/web`'s vitest config and need
   `--config`, so the brief's suggested command would not pick them up.
2. Dependency build, through the gate:
   `heavy -- timeout 900 pnpm --dir <rev> --filter "@tonightly/web^..." --filter "@tonightly/mobile^..." build`
   Result: never got a slot. The first try hit the 10-minute call limit. A queued retry waited another ~40 minutes
   (`heavy: all 2 heavy test slots are in use; waiting (not failing)`), then this session stopped it.
3. Mobile, through the gate: `pb7takes.test.tsx`, plus the other test files that import `b17Fake.ts` directly
   (`didYouGo.test.tsx`, `dishes.test.ts`, `photoConsent.test.ts`, `seen.test.tsx`, `rules.test.ts`). Result: never got
   a slot; stopped by this session. Left out: `screens.test.tsx`, `reskin.test.tsx`, `shell-walk.test.tsx` and the
   other users of `harness.tsx`. The fake's change only touches `GET /me/seen` with `page=1`, which none of them asks
   for while `seenPages` stays at 1.

Why the gate is stuck: two orphaned processes hold both lock files, `~/Work/state/heavy/slot1.lock` and `slot2.lock`
(`lsof`): `sleep 9871846763` (PID 1846801) and `sleep 9871176789` (PID 1176849). Their parent is PID 1. They had held
the slots for 44 minutes and 2 hours when checked at the end. The pattern `987<pid>` looks like a lock-holder left
behind by an orchestrator gate test (slots were last seen with `orchestrator/tests/dry-run.sh`, `factory_admit.sh`,
`fastsetup.sh` and `runall.sh`). They are not this session's processes, so they were not stopped. **Someone with the
right to do so should stop those two PIDs, or every heavy run on the server waits for ever.** Round 2 should run the
same targeted set: build `"@tonightly/web^..."` first, then the web command with `--config`.

## Cleanup

This session stopped the two queued runs it had started (PIDs 1875501 and 1907627). It also removed its review
worktree, `~/Work/run/pb7rev-rev1-a1/rev`.
