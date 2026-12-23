# Check: voting that closes near the start (pxclosevote) and a new organiser (pxneworg)

23 December 2026. One check of two branches, by a session that wrote neither.

| Branch | Blockers | Majors | Minors |
| --- | --- | --- | --- |
| pxclosevote, `dd72444d7` | 0 | 0 | 1 |
| pxneworg, `1063c4957` | 0 | 0 | 4 |
| The two together, on `oracle/stack-1224c-land` at `43482c62a` | 0 | 0 | 1 |

**Tests: pass**

Both can land. Each does what its hand-over says. In every case tested, nobody got a right they should not have and nobody lost a plan.

## How it was checked

Both branches were merged onto the stack in a local copy. Nothing of that merge was pushed. The code was read, the branches' own tests were run on the merged copy, and 12 extra tests were written and run on a real database. Those extra tests are not in the repository.

## pxclosevote

**It does what it says.**

- A vote that closes 19 minutes before the start is decided as it closes. Nobody is asked, and each person is told once. At 21 minutes the organiser is asked first.
- The words on the web and the phone use the same rule as the server at every minute from 0 to 60.
- Only the organiser reads "You won't be asked to confirm".
- On WhatsApp only the organiser can lock or switch a place, as before. With no place named, nothing is decided and the organiser is asked.

**Minor**

1. On the web, with "We'll pick a fair time", the organiser reads the line only after the plan is made. The hand-over says so too.

## pxneworg

**Rights**

| Who | Result |
| --- | --- |
| The old organiser, while the account waits to be deleted | Calling the plan off and removing someone are both refused: signed out |
| The old organiser, after keeping the account | An ordinary member. Cannot lock, call off or remove anyone |
| The new organiser | Can call the plan off |
| Another member | Cannot lock or call off |
| Someone still waiting to be let in, or a suspended person | Never chosen, not told |

**Plans**

- Alone in a plan, then keeps the account: the plan is untouched.
- Nobody else may run it: it waits. A friend who joins in that week takes it over at the nightly pass, and it is not called off.
- Two workers at the same moment: one hand-over, each person told once, one line in the chat.

**The database step**

- On a database with plans, members, chat and 18,000 plan changes already in it: applied in about 0.1 seconds, nothing lost or changed.
- It also applies after the later-numbered claims step that is already on the stack.
- Run a second time: refused, and everything in that run is undone. See minor 3.

**Minors**

1. **Old plans get the message too.** A plan nobody decided never closes by itself. If its night was weeks ago and its organiser deletes the account, the members are still told "There's a new organiser for dinner". From the code, if nobody can take over they are told it is called off. Fix: leave out plans whose night has passed (`organiser-gone.ts`, the first query).
2. **Two people with the same first name.** When one Brian's account goes, "Brian picked Baobab Terrace" becomes "A former member picked ..." even when the other Brian picked it. No name leaks; a line is only less exact.
3. **The database step cannot be run twice by hand.** It uses plain `create`. The deploy script runs each step once and records it, and many earlier steps are the same, so this blocks nothing. `create or replace` and `drop ... if exists` would make it safe to repeat.
4. **The question to confirm is not asked again.** If the old organiser was asked and then deletes the account, the new one hears "You run this plan now" but is not asked to confirm. The plan still locks 15 minutes after the vote closed.

## Together

**They work together.**

- Vote closing 15 minutes before the start, and the organiser deletes the account first: the new organiser takes over, and the times the page reads say they won't be asked. The plan locks as the vote closes, and both remaining members are told once.
- The organiser deletes the account after it locked: the plan stays locked, with a new organiser, also after the account is gone.
- Nobody else may run it: it still locks on time while it waits.

**Minor**

1. **Both took decision number 58.** Landing has to renumber one, also in `plan/12` and the code comments. Three files conflict, all simple:
   - `DECISIONS.md`: keep both rows.
   - `apps/web/src/consumer/plan/Decided.tsx`: keep both sets of imports.
   - `apps/api/test/contract/plans-late-close.test.ts`: keep both sets of imports, and the stack's `dinnerToday()` in the test both sides fixed.

## Already so on `main`

The next organiser is the co-organiser, else whoever was added to the plan first. That can be a friend who was invited and never answered, ahead of one who said yes. The rule for an organiser who leaves is the same. Nilay may want people who said yes to come first in both.

## Tests

All on the merged copy.

| What | Result |
| --- | --- |
| API: plans (all), guests, scenarios, integration, worker, parties, privacy, consent, wiring, album, approvals | `264 passed (264)`, `422 passed (422)`, `435 passed \| 10 expected fail (445)` |
| API module: WhatsApp | `82 passed (82)` |
| API module: WhatsApp offline, with a database | `38 passed (38)` |
| Extra tests for this check | `12 passed (12)` |
| Database, 11 files | 483 checks, 0 failed |
| Notify, its database tests, its SQL | `279 passed (279)`, `116 passed (116)`, `total 27 checks, 0 failed` |
| Contracts | `365 passed (365)` |
| Huddle engine | `273 passed (273)` |
| WhatsApp service, `test/people` | `242 passed (242)` |
| Web: plan views | `684 passed (684)` |
| Web: guest pages and account privacy | `556 passed (556)` |
| Phone: plan and settings | `177 passed \| 2 skipped (179)` |
| Site | 26 pass, 0 fail; `astro check` 0 errors |
| Type checks: API, web, phone, WhatsApp, notify, contracts, engine | clean |
| Lint of the changed files | clean |
| Web first screens | `63 measured, 0 over 300.0 KB`; biggest a plan page at 297.0 KB |

Two first runs failed because of this check's own set-up, and passed when run again: one WhatsApp test passed its 5-second limit while three suites ran at once, and 18 web files could not load before the payments package was built.

Not run: the other API modules, the rest of the phone and web tests, and GitHub Actions. No screen was looked at by eye.
