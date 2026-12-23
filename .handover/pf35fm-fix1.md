# pf35fm-fix1: "Nobody voted" by three other routes

Status: finished

Model: sonnet. Effort: medium.

Start point: `origin/claude/guest-link-lock-messages-gbnt6m` (a85283041) with `origin/main` (b6934a8d4) merged in.
Review: `.review/pf35fm-r1.md` (copied from `origin/claude/pf35fm-rev-3k15s2`).

## The merge

`main` already holds the pf35f part as one commit (`eab21769f`), so five files conflicted. The two code and test conflicts and `loop.ts` took the branch's version (main's was the earlier part of it). `.handover/pf35f.md` and `pf35f-fix1.md` took main's version.

## What changed

- `apps/api/src/modules/plans/loop.ts`: the plan now also reads the votes and picks on places taken off the list (`allVotes`). They do not count in the result. The lock line uses them only to decide what it may claim: if anyone who is in voted, it no longer says "Nobody voted"; if anyone who is in picked, it no longer says "Nobody picked", also after a "was turned down" sentence.
- New wording, as the review suggested: "a place still in the running" (was "a place that still fits everyone"). It no longer hints that someone's need took the place out (minor 4).
- `apps/api/test/contract/plans-lock-line.test.ts`: a test for each of the three routes, by the organiser and by the timer, one guard (turned down, nobody picked: it still says nobody picked), and the new wording in the four older tests.

## Tests run

Local database (Supabase in Docker), 139 migrations.

Before the fix (lock-line file):

```
      Tests  11 failed | 15 passed (26)
```

Of the 11: six are the new route tests, four are the older tests with the new wording, one was the guard with a wrong expected line (corrected before the fix).

After the fix:

```
 Test Files  1 passed (1)
      Tests  26 passed (26)
```

API, whole package, in 3 parts (each on its own database):

```
 Test Files  46 passed (46)
      Tests  552 passed | 1 expected fail (553)
 Test Files  1 failed | 45 passed (46)
      Tests  1 failed | 540 passed | 9 expected fail (550)
 Test Files  2 failed | 44 passed (46)
      Tests  2 failed | 653 passed (655)
```

The three failures (privacy, crews-link, security-t9) pass when those files run on a fresh database:

```
 Test Files  3 passed (3)
      Tests  75 passed (75)
```

API module suites:

```
advisory  39 passed (39)    consents 31 passed (31)    editorial 6 passed (6)
freshness 20 passed (20)    seen     20 passed (20)    takes   143 passed (143)
ask       1 failed | 116 passed (117)
whatsapp  2 failed | 71 passed (73);  offline 20 passed | 9 skipped (29)
```

The `ask` and `whatsapp` failures are the same tests the review reports failing on `main` alone. I did not rerun them on `main`.

Web: `app/(guest)/_tests/why-once.test.tsx` (a conflicted file): 2 passed (2).

API lint and type check: clean.

## Done when

The brief has no "Done when" list. Line by line from the task:

- Start from the fix branch and merge current main: done.
- Read the review and copy it into the branch: done.
- Fix the major, each route with a test that failed first: done (turned down; turned down plus ruled out; place taken back).
- Run all tests of each package changed: done for `apps/api`, the only package this session changed. The web change that came with the branch was not rerun as a whole.
- Write this hand-over: done.

## Known limits

- Someone who picks a place and then taps "Not this one" on it has their pick deleted, so if they were the only picker the line still says "Nobody picked". The same for a vote a person removed themselves.
- If the only voter dropped out, the line still says "Nobody voted" (accepted by the earlier check).
- Plans already locked keep the line stored at the time.
- Not tried in a browser or on a phone. Journey tests not run.

## Left

- The review's minors 2, 3 and 5 to 8.
- Branch names: the start branch, and the one assigned to this session, carry an AI vendor's name, against decision 146. So do earlier merge commit messages in this history, and this session's own merge commit `375134f93` (git wrote the branch name into it; not rewritten, as that needs a force-push). The review suggests cherry-picking when landing: take `a85283041` and this session's fix commit (not the merges).
- No STATUS.md edit. Suggested line: "pf35fm-fix1: the lock line no longer says nobody voted or picked when people did."
