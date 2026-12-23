Round: last check
Blockers: 0
Majors: 0
Minors: 3 (none made by this work's last fix; two are already on main)
Tests: pass

The one major from the check before is closed, and the fix broke nothing. The branch can land.

1. [minor, Nilay's choice, not a fault] `apps/web/src/consumer/components/TodayRows.tsx:17`, `apps/mobile/src/features/tonight/today/model.ts:17`. This work shows the match percentage. The pf20m branch, not landed, removes it. Both change the same lines, so whichever lands second has a conflict there.
2. [minor, already on main] `apps/web/app/(guest)/_components/plan/PlanHome.tsx:206`. The guest plan page says "You're offline" for almost any failed first load, also when our own server returned an error. This work only made the sentence after it true.
3. [minor, already on main] `apps/mobile/src/features/tonight/today/model.ts:21`. Event cards on the phone's Today show no day. The pf20m branch fixes it.

Verdict: land it. No further fix round.

## What was checked

`pxlooks-last-xebe6g` at `a0bbc4d15`, merged locally with main twice. The merges were not pushed.

- First with `origin/main` at `90af6932a`.
- Main moved during the check, so again with `origin/main` at **`936f6ee3e`**. This is the merge that counts.

Neither merge had a conflict. The second one joins changes from both sides in `views.test.tsx.snap`; the result is right and its test passes.

## The major from the check before

| Finding | State | How it was checked |
| --- | --- | --- |
| 1: the plan page's stored picture still had the old offline words, so the web tests failed every time | Closed | The branch changes one line of that picture, and only the vote sentence goes. All web tests pass on the merge. |

## Did the fix break anything

No. Since the check before, the branch's own app, package and brand changes are the same but for that one line of a test picture. Everything else that moved came from main.

Looked at again in the built app, on the merge with `936f6ee3e`, light and dark, phone width:

- Signed in, a plan with the API cut off: "You're offline. We can't reach the internet. Try again." Nothing about a vote.
- Today: the banner's chips are still white on the dark banner.
- Me: the rows keep their padding.

Not looked at again: the Area and When chips (they need data), Me > Privacy, and the phone app on a device. The check before saw the first two in the built app, and their code has not changed since.

## Tests

On the merge with `936f6ee3e`:

- apps/web, all: `Test Files  152 passed (152)` `Tests  2374 passed (2374)`
- apps/web, first-screen check: `First screens: 63 measured, 0 over 300.0 KB; biggest /me at 298.5 KB.`
- packages/ui-web, all: `Test Files  19 passed (19)` `Tests  1359 passed (1359)`
- apps/mobile, all, run in four parts:
  - `Test Files  32 passed (32)` `Tests  415 passed (415)`
  - `Test Files  31 passed (31)` `Tests  439 passed (439)`
  - `Test Files  31 passed (31)` `Tests  587 passed (587)`
  - `Test Files  31 passed (31)` `Tests  555 passed | 2 skipped (557)`
- Type checks: clean in ui-web, web and mobile.
- `eslint` on the eight changed TypeScript files: clean (run on the merge with `90af6932a`; those files are the same in both).

On the merge with `90af6932a`:

- apps/web, first run: `Test Files  1 failed | 148 passed (149)` `Tests  1 failed | 2273 passed (2274)`
- apps/web, second run: `Test Files  149 passed (149)` `Tests  2274 passed (2274)`
- packages/ui-web: `Test Files  19 passed (19)` `Tests  1359 passed (1359)`
- apps/mobile, four parts added up: 125 files, 1 failed, 1995 passed, 2 skipped.
- An earlier phone run was stopped part way because it was slow. It had one failure by then.

## Unsteady tests

Three tests failed once each and then passed. This work touches none of these files or the code they test.

| Test | Failed | Then | On main |
| --- | --- | --- | --- |
| `apps/web/src/consumer/test/pf27fix.test.tsx`, "a refused refresh clears kept plans..." | 1 full run | passed 8 of 8 alone, and in the next two full runs | **Fails there too:** 2 of 8 at `90af6932a` |
| `apps/mobile/src/features/onboarding/__tests__/pf27fix.test.tsx`, "asks for the terms with no address to say so..." | 1 full run | passed 10 of 10 alone, and in the next full run | passed 10 of 10; not seen to fail |
| `apps/mobile/src/features/me/__tests__/reskin.test.tsx`, "Take after a plan" | the stopped run | passed 4 of 4 alone, and in both full runs after | passed 4 of 4; not seen to fail |

All failures came while other tests ran beside them. The cause was not looked for. They are worth a small task of their own, because they can stop a landing for no reason.

## For landing

- No conflict with `936f6ee3e`. No database step, no new setting, no deploy order.
- If main moves again and touches the plan pages, run the web tests once more: the stored picture is shared.
- `STATUS.md` has no entry for this work yet. Add one when landing.
- The branch name breaks the naming rule in `CLAUDE.md`. Land it without the branch name in the merge message.
- Tell whoever lands pf20m that it will conflict here (finding 1).
