# Review: pex50, round 2

Reviewed: `git diff 18071316..a1285f10` on `oracle/pex50` (`services/agents/src/live/social-recent.ts`, `services/agents/test/social-recent.test.ts`, `.handover/pex50-fix1.md`), against round 1 (`.review/pex50-r1.md`), doc 20 part 5 (line 370 and the `social_recent` table), `finder/limits.ts`, the finder's own `paidStep` (`finder/router.ts:436`) and `CLAUDE.md`.
Reviewer: a fresh session (did not build, did not do round 1), opus, effort high. Report only: nothing was fixed.

## Round 1 majors

| Major | State | Proof |
| --- | --- | --- |
| 1. The paid refresh booked no cost first | **Partly fixed.** The company half is done and sound. The per-person half is still open (finding 1). | Code: `social-recent.ts:268` to `:291` reserves `social` before `refresh`, settles after, and returns `skipped: budget` with no refresh on a null or throwing reserve. Tests `:375`, `:393`, `:405`, `:414`, `:433` pass. My probes (below) agree, and found no money booked twice and no refresh without a reservation. Doc 20 line 370 asks for both books: "per person (`private.b28_month_reserve`) and for the company (`private.b28_budget_reserve`)". The tool takes no user and no `UsagePort`, so the person's month is never booked. |
| 2. `isOptedOut` optional | **Fixed.** | `isOptedOut` is required in the type (`:99`). `optedOut()` (`:218`) counts anything but exactly `false` as opted out. Test `:265` covers throw, reject and missing. My probes add: a sync throw, a non-function value, and the answers `true`, `0`, `""`, `null`, `undefined`, `"false"`, `"no"` and `1` all give `opted_out: 1`, no posts, and no store, budget or refresher call. Only `false` lets the account through. |

## Findings

Round: 2
Findings: 6
Blockers: 0
Majors: 1
1. [major] services/agents/src/live/social-recent.ts:268 The refresh books the company breaker but not the person's month. Doc 20 line 370 says every paid step books its cost first "per person (`private.b28_month_reserve`) and for the company (`private.b28_budget_reserve`)", and the finder's own `paidStep` (`finder/router.ts:436`) does both, all or nothing. The tool has no user id and no `UsagePort`, so once a refresher is wired, one person's refreshes never meet their monthly cap. Probe: one person, 20 Asks each refreshing 3 accounts, spent $2.40 through the tool against the MVP monthly cap of $0.50; nothing refused them. A caller cannot safely add the person's side around the tool either: a `paidStep`-style wrapper would reserve the `social` line a second time, and the tool reports `costUsd: 0` after a failed refresh (finding 2), so the person's side would settle at nothing. Fix: give the tool the person's side too, either as `usage: UsagePort` plus the user id and monthly cap (reserve the person first, then the company; release the person's hold if the company refuses; settle both with the same amount), or as one injected "paid step" port that the finder builds from its own `paidStep`. A refused person returns `skipped: budget` as well. Add tests: a person at their cap gets no refresh; both holds are settled with the same amount on success and on a failed refresh.
2. [minor] services/agents/src/live/social-recent.ts:281 The `costUsd` the tool returns can differ from what it booked. On a failed refresh it books the reserved amount (or the error's cost) but returns `costUsd: 0` (`:286`). Probe with a real `BudgetBreaker`: 3 accounts, refresh throws, ledger `social` = 0.12, result `costUsd` = 0. On a successful refresh the refresher's number is returned unchecked: `NaN`, `undefined` and `-1` come back as `costUsd`, while the ledger books 0.04, 0.04 and 0. Doc 20 says the cost "counts against the `social` service", and anything that bills from the result (the person's month, `agent_tool_calls`) gets the wrong figure. Fix: check the success cost the same way as the error cost (not a finite number of 0 or more: use the reserved amount), and return in `costUsd` exactly the amount passed to `settle`, on both paths. Add a test for a failed refresh (result equals ledger) and for a `NaN` success cost.
3. [minor] services/agents/src/live/social-recent.ts:277 A refused reservation drops the stored copy, which costs nothing to read. Probe: with `social` tripped the tool returns `skipped: budget`; the same Ask with `refresh: false` returns the post. It also skips when the breaker is not tripped but only full of open reservations (probe: state `ok`, answer `skipped: budget`). A failed refresh, by contrast, answers from the stored copy. This matches the words of doc 20 line 370 ("a tripped service means the tool returns `skipped: budget`"), so it is a spec choice, not a code slip. Fix: either skip only the refresh and answer from the store with a flag (for example `refreshSkipped: 'budget'`) so Tilly can still say so, or write in doc 20's `social_recent` table that a refused refresh skips the whole tool, stored posts included.
4. [low] services/agents/src/live/social-recent.ts:31 The estimate matches `stepEstimates` only by coincidence of numbers. Three accounts at 0.04 is 0.12, the same as level 3's `social` line (`limits.ts:140`, `socialPerPull ?? 0.12`), so at the defaults they agree. But the constant is not tied to `socialPerPull`: set that price in config and the two drift apart. And level 3's line prices the vendor social pull, which doc 20 line 35 refuses, not the official Meta API. Nothing stops a settle far above the booking either (probe: reserved 0.04, refresher said 5, settled 5, the `social` breaker tripped), while `limits.ts:126` says a step should never settle above its booking. Fix: take the per-account price from the same config that feeds `stepEstimates` (one named setting for the official API), and note in the doc comment that it is a placeholder until the Meta price is known.
5. [low] services/agents/test/social-recent.test.ts:414 There is no test for a `settle` that throws or rejects, although the fix hand-over lists it as handled. My probes show it is handled: a sync throw, a throw and a rejection each keep the answer, with exactly one `reserve` and one `settle` and no `record`. Fix: add that test, and one for a refresher that resolves to `null` (probe: caught, reserved amount settled once, stored copy returned).
6. [low] (merge commit a1285f10, outside the fix diff) The merge message on `oracle/pex50` names the source branch, `Merge claude/pex50-fix1-a1-ua6ddv into oracle/pex50`, which puts the AI vendor's name in a commit message (`CLAUDE.md` rule 8, decision 146). The branch name was assigned to the session, not chosen by the fixer. Fix: have the merge step name the part (`Merge pex50 fix1 into oracle/pex50`), not the source branch.
Tests: pass
Verdict: fix needed

## What the fix did, and nothing extra

The fix changed only what the two majors needed: the budget port, the reserve, refresh and settle order, the `skipped: budget` result, the required `isOptedOut` and its fail-closed wrapper, and their tests. No other behaviour changed. Round 1's minors 3 to 14 were not touched, as expected (they do not start a new round).

## Attacks re-run (temporary probe file, deleted, not committed)

Major 1, with a recording budget port and with the real `BudgetBreaker`:

| Attack | Result |
| --- | --- |
| Reserve returns null (tripped) | `skipped: budget`; no refresh, no store read, no queue write (also the existing test at `:393`) |
| Reserve full of open reservations, breaker not tripped | `skipped: budget` (finding 3) |
| Reserve throws | `skipped: budget`; no refresh, no settle (test `:405`) |
| `budget` missing at run time, with a refresher | `skipped: budget`, no refresh. With no refresher the budget is never touched and the answer is `ok` |
| Refresh throws, no `costUsd` | One settle of the reserved amount (0.04 an account); stored copy returned with `refreshFailed` |
| Refresh throws with `costUsd` 0.01 | One settle of 0.01 (test `:414`) |
| Refresh throws with `costUsd` `NaN`, `-1`, `"x"`, `Infinity`, `null` | One settle of the reserved amount each time |
| Refresh resolves to `null` | Caught; one settle of the reserved amount; stored copy returned |
| Refresh succeeds with `costUsd` `NaN`, `undefined`, `-1`, 9 | Ledger safe (0.04, 0.04, 0, 9); the result echoes the raw number (finding 2); 9 settles above the booking and trips `social` (finding 4) |
| `settle` throws (sync), throws (async), rejects | Answer kept; calls exactly `reserve, settle`; no `record`, no second settle |
| Zero accounts to refresh | All handles refused: returns at `:262`, no reserve. `refreshAccounts` cannot be 0 (a limit under 1 turns the tool off, `:62`), so a reservation of $0 cannot happen |
| One person, 20 Asks of 3 accounts | $2.40 spent, no per-person check (finding 1) |

Major 2: see the table at the top.

Switch off: with every dependency present (store, curated and opt-out checks, budget, refresher, queue) and the setting `{ enabled: "true" }`, the tool returned `skipped: not_enabled` with zero calls to any of them. The existing tests (`:178`, `:200`) also assert no budget and no `fetch` call.

## Rules

- `CLAUDE.md`: the fix diff touches only the three files above. Fixtures are made up (handles, venues, links). No secrets, no personal data. `main` is not touched. The fix commits carry no vendor or model name; the merge commit does (finding 6).
- Rule 1 (takedowns within 24 hours): the opt-out check now fails closed in the tool. The stored-post purge path is still unbuilt (round 1 minor 10).

## Test run (this session)

The set-up (`pnpm install --filter @tonightly/agents... --frozen-lockfile`) added all 232 packages, then exited 1 with `ERR_PNPM_IGNORED_BUILDS` (esbuild build scripts), as in round 1. The checks ran anyway. From `services/agents` (run with `pnpm --dir services/agents exec ...`, `timeout 900` each):

```
$ timeout 900 pnpm exec vitest run test/social-recent.test.ts
 Test Files  1 passed (1)
      Tests  41 passed (41)

$ timeout 900 pnpm exec tsc --noEmit
(no output, exit 0)

$ timeout 900 pnpm exec eslint src/live/social-recent.ts test/social-recent.test.ts
(no output, exit 0)
```

The probe file (`test/zz-probe-r2.test.ts`, 32 probes, all ran) was deleted before commit. No database test applies to this diff.
