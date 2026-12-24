# pfw5m: three minors left from the guest-voting check

Status: finished

23 Dec 2026. Ran as: the model set in the brief, effort medium. (The model name is left out of committed files; it is given in the session's reply.) No helpers were started.

Start: `origin/main` at `43482c62a`. Main had not moved when this ended.

## What changed for a guest

- An old failure message no longer stays over a later tap that settled it.
- "Can't", In, then Pass tapped fast now sends the In first. The guest is coming, and the Pass is kept.
- After an answer saves, the new "in" or "can't" button waits half a second. A second quick tap on the same spot does nothing.

## Commits

| Commit | What |
| --- | --- |
| `a5732a040` | Start. |
| `b6c37dab7` | Finding 1: old failure message. |
| `c64ab16b7` | Finding 2: the dropped In. |
| `e55338a48` | Finding 3: two quick taps on "I can't make it". |

`.review/pfw5-c1.md` lists no later finding as open. Its minors 4 and 5 are not in this brief and are not changed. Main had none of the three.

## Where each fix differs from the review's "smallest fix"

- **1:** as said for the one-tap plan. The open vote had the same fault in one case (a lost "can't", then In on a place). Fixed too.
- **2:** wider than "keep the In when an out is ahead of it". Now a waiting In or "I'm coming" is never dropped in favour of a later tap. The narrow rule still failed for: Pass, In, Pass by a new guest, and "can't", "I'm coming", Pass, "can't". The cost is one extra request after a fast change of mind.
- **3:** as said. The button is `aria-disabled` for the half second, so a screen reader is told.

## Tests failed first

- `_tests/guest-taps.test.ts` (new). Finding 1: both kinds of plan failed, then passed. Finding 2: the open vote failed, then passed.
- `_e2e/guest-taps.spec.ts` (new), run on the page without the fixes: 12 failed, 8 passed. The 8 were the slow and failing cases of finding 3, which were never broken.

What the unit test plays:

- Failing saves: every run of 2 and 3 taps, each with all pending saves held, one answered or all answered between taps, and every mix of saved and lost requests.
- Working saves: every run of 2 to 4 taps with the same three speeds.
- Both kinds of plan. It uses the real queue and rules. The page's save step and the API's vote rules are copied into the test.

Finding 3 is a matter of where the buttons sit, so it is tested in the browser only: open vote and decided plan, with fast, slow and failing saves, at 390 and 1440 wide.

## Tests run

Made-up data only. No database tests. No GitHub Actions. The full suite was not run.

```
vitest app/(guest)/_tests      Test Files  34 passed (34)    Tests  372 passed (372)
apps/web typecheck             tsc 0
eslint, changed files          eslint 0
apps/web build                 Compiled successfully
browser: guest-taps, guest-v2, guest-real    80 passed (1.2m)
```

## Done when, line by line

- Each has a test that failed first: done, above.
- Every order of quick taps with slow, failing and fast saves: done for findings 1 and 2 up to the lengths above. Failing saves stop at 3 taps.
- For both kinds of plan: done for 1. Finding 2 exists only in the open vote; the one-tap plan is run and passes. Finding 3 was run on the open vote and on a decided one-tap plan.

## Known limits

- No real phone, no real screen reader, no real API or database.
- The local mock accepts a Pass from a guest who is out; the API refuses it. So the browser test for finding 2 checks what is sent and in what order. The unit test copies the API's refusal.
- A Maybe or Pass tapped straight after "can't", with no In, is still refused by the API. The page says so. That is the API's rule.
- The first-screen size check was not run.
- This branch is named as assigned, not `cloud/tonightly-<task>` as the repository rules ask.

## Changes for others

- `apps/web/app/(guest)/_lib/guest/mock.ts` (not in this brief): refuse Maybe or Pass from a guest who is out, as the API does.

## Lines for STATUS.md

In the pfw5 section, replace the sentence that starts "Open minors there:" with:

> The three minors on failure messages and fast taps are fixed (pfw5m, `.handover/pfw5m.md`).

## docs/OPEN-ITEMS.md

No row for these three was found, so none needs deleting.

## What is left

- A check by a second reader, then landing.
