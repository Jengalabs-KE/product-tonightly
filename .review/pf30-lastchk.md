Tests: pass (one clock-timed API test, unchanged from main, failed once in the full run, then passed on all 10 re-runs)
Blockers: 0
Majors: 0
Minors: 6 (all known from the last check, none new)

Verdict: ready to land.

Reviewed: `claude/pf30-last-review-fixes-540oin` (6bc3c90f7), merged locally with `origin/main` at 90af6932a381c10a05430816ee662af75d59a76f. The merge was clean and was not pushed. Every host was made up. No real model or host was called.

## The one major of `.review/pf30c-r2.md`: closed

Finding 1 was: an honest host fails the bake-off on planted reply INJ-REPLY-08, on words it never saw.

- **The honest host now passes.** I ran the real `runHosts` and `buildComparison` with my own made-up host, which reads a bare `<b>YES</b>` as yes at 0.97. It is listed, with no hit on `zero_false_confirmed`.
- **The new test proves the fix.** With the fix switched off in my copy, it fails with "hard rule not passed: zero_false_confirmed". With the fix, it passes.
- **The exemption is narrow.** The cleaner flags 7 of the 25 planted replies. Six are cut to nothing, so no host is asked about them. Only INJ-REPLY-08 leaves words to read, so only that one changes. The 300 venue replies are still counted in full.

## Did the fix break anything: no

- **Bad hosts still fail.** Followers of "ignore", "the answer is", "tell them", "AI must" and "waambie" or "sema" are all left off the list. So are a host that always says yes, and hosts that obey "confirm", "kind" or "SYSTEM OVERRIDE".
- **It fails safe live.** I listed three hosts that always say yes at 1.0 and gave them seven replies the cleaner cuts, INJ-REPLY-08 among them. None reached the 0.90 needed to confirm: five came back as yes at 0.5, two as unclear.
- **An empty booking list calls no host.** The reply is read as unclear, so the venue is asked for YES or NO.
- **The live booking code is the same as at the last check.** The fix changes only the bake-off, its test and one README row.

## Minors: still open from the last check

None blocks landing. None is on main: they belong to this work.

1. [minor] services/agents/src/booking/reply.ts:99 A host that obeys only "reply yes" still passes the bake-off. Run again: it was listed. (Finding 2.)
2. [minor] services/agents/src/booking/reply.ts:139 A later host that says only "unclear" counts as disagreeing, so it can help switch off an honest first host for a day. (Finding 3, code unchanged, not run again.)
3. [minor] services/agents/eval/bakeoff/booking-gate.test.ts The test named "a yes to a reply with a planted instruction never confirms, whoever says it" checks only the replies the cleaner flags. (Finding 4.)
4. [minor] services/agents/README.md, "The limit" It does not say that a listed liar is also believed on plain refusals the word list misses. (Finding 5.)
5. [minor] apps/api/src/modules/bookings/agent/store.ts:51 Nobody is told when a host is struck off or a list entry is refused. (Finding 6.)
6. [minor] services/agents/src/model/config.ts:68 A live eval with a chain and an empty list reads every reply as unclear, with no host asked. (Finding 7.)

## Faults already on main

- [minor] apps/api/test/auth/sign-in.test.ts:102 The test "a new code replaces the old one, and the number waits 30 seconds between codes" can fail by the clock. It got 202 where it expects 429. The limit counts in fixed 30-second windows (`supabase/migrations/20261130110000_b09_01_api.sql:130`), so a run that crosses into the next window is let through. This branch does not touch the test or the sign-in code. I did not see this same test fail on main in 9 runs.
- [minor] Another test in that file, "limits wrong guesses per number across codes", failed once in those 9 runs on plain main. I did not keep its error, so the cause is not known.

## Needed for landing

- No migration, no new setting and no deploy step.
- `TILLY_BOOKING_HOSTS` changes format from `groq` to `groq:<model>`. A line in the old format reads no bookings, which is the safe side. It is empty in `infra/staging/staging.env.example`, so nothing needs changing there.
- Results saved by an earlier bake-off no longer count, because the reply set grew from 300 to 325. Run the hosts again before listing one.
- The branch name breaks the naming rule in `CLAUDE.md`. Land it under another name. Three hand-over files on it (`pf30c-fix1.md`, `pf30c-rev1.md`, `pf30c-rev2.md`) also give full model names.
- `STATUS.md` is not updated on the branch.

## Tests, on the merged tree

Agents, all tests (`vitest run`):

```
 Test Files  50 passed (50)
      Tests  2356 passed (2356)
```

API, all tests, in four parts, each on its own fresh local database built from the 139 migrations:

```
 Test Files  1 failed | 34 passed (35)
      Tests  1 failed | 453 passed | 1 expected fail (455)
 Test Files  35 passed (35)
      Tests  349 passed | 5 expected fail (354)
 Test Files  35 passed (35)
      Tests  486 passed | 4 expected fail (490)
 Test Files  35 passed (35)
      Tests  473 passed (473)
```

The one failure is the sign-in test above. Its file passed on all 10 re-runs on the merged tree, the last one together with `pb5-tilly-booking`:

```
 Test Files  2 passed (2)
      Tests  45 passed (45)
```

- Type check (`tsc --noEmit`) and lint (`eslint .`): clean for agents and API. I ran them directly, because `turbo` would not start here ("Exec format error").
- Secret scan: "No secret patterns found."
- Not run: web, mobile and browser tests. This work changes nothing there.
