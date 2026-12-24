# PXCLOSEVOTE: voting that closes near the start decides the plan straight away

Status: finished
Branch: `pxclosevote-build-test-s8ekyc`, from `main` at `dfcf13d55`.
Ran as: model, effort as set by the session (the brief asks for medium).

## The rule

Nilay, 23 Dec 2026 (approved in the brief): when voting closes near the plan's start, the plan is decided straight away and the organiser's 15 minutes to confirm is skipped.

"Near" is under 20 minutes before the start. The brief gives no number. `main` already used this one: 15 more minutes would leave the group under 5 minutes' notice. I kept it and wrote it down as the builder's reading.

## What main did already

- **The server, for app and web plans:** done by PXSTALE2 and before. It locks as the vote closes, does not ask the organiser, and tells everyone once. No server code changed here.
- **Missing:** the web told the organiser only "it locks on its own after the voting time ends". The phone said nothing. WhatsApp always waited 15 minutes. The decision was not recorded.

## What changed

- **Web.** The organiser's "Ready to decide?" card says: "The plan starts soon after voting closes, so it's decided straight away then. You won't be asked to confirm." The new-plan page says it when the chosen closing time is that near. So does the plan page behind a shared link, for an organiser.
- **Phone.** The same line for the organiser on the Huddle screen, and on New plan. Friends do not see it; they were never asked.
- **WhatsApp.**
  - Under 20 minutes to the start the leader is locked as the vote closes. Everyone hears "It's on" once. The organiser's copy says "It starts soon, so I locked it straight away. Book a table?"
  - The first message no longer says "ask you to confirm" for such a plan.
  - "Lock now", or a switch to another place, that close to the start locks at once. Before, a switch could push the lock past the start.
  - No place named: the organiser is still asked.
- **WhatsApp closing time.** For a plan very soon (the organiser was slow to say yes to the notice) the vote now closes at the same minute as in the app: 20 minutes after, or 5 minutes before the start. Before, it could be closed before anyone could vote.
- **One shared rule for the words:** `packages/contracts/src/vote-close.ts`. API tests check it, and the WhatsApp copy, against the engine minute by minute.
- `DECISIONS.md` #58, `plan/12` K2 row, WhatsApp people README.

No migration, route or engine change.

## Tests

On a real database with all 146 migrations.

| What | Result |
| --- | --- |
| API plans and scenarios, part 1 | `Test Files  1 failed \| 12 passed (13)`, `Tests  1 failed \| 233 passed \| 4 expected fail (238)`: see below |
| API plans and scenarios, part 2 | `Test Files  13 passed (13)`, `Tests  192 passed \| 3 expected fail (195)` |
| API plans and scenarios, part 3 | `Test Files  12 passed (12)`, `Tests  183 passed \| 3 expected fail (186)` |
| `plans-late-close.test.ts` again, after the fix | `Tests  36 passed (36)` |
| API module: whatsapp | `Tests  82 passed (82)` |
| API module: whatsapp, offline, with a database | `Tests  30 passed (30)` |
| API module: ask | `Tests  124 passed (124)` |
| API module: takes | `Tests  143 passed (143)` |
| API modules: advisory, consents, editorial, freshness, seen | `39`, `31`, `6`, `20`, `20` passed, none failed |
| Huddle engine | `Test Files  20 passed (20)`, `Tests  273 passed (273)` |
| WhatsApp service, `test/people` | `Test Files  6 passed (6)`, `Tests  242 passed (242)` |
| Contracts, vote files | `Test Files  2 passed (2)`, `Tests  10 passed (10)` |
| Web, plan pages and link flow | `Test Files  25 passed (25)`, `Tests  696 passed (696)` |
| Phone, plan feature | `Test Files  12 passed (12)`, `Tests  168 passed \| 2 skipped (170)` |
| Phone `flow.test.tsx` again, one test added | `Tests  21 passed (21)` |

Type checks: API, web, phone, WhatsApp, contracts and engine clean. Lint of the changed folders: clean.

**The one failure is not from this change.** "A vote that lands before the worker's lock look does not put it off" fails on `main`'s own copy too when run between midnight and about 2am in Nairobi: moving the plan back 121 minutes makes it "made yesterday", which has another closing time. The test now sets the time of day, as others in the file do.

Not run: the full suite (brief), GitHub Actions, the rest of the WhatsApp, web and phone tests. Screens were checked by tests, not looked at in a browser or on a phone.

## Done when

- Checked what main does: done, above.
- Web, phone, WhatsApp and words: done.
- Decision recorded in `DECISIONS.md` and `plan/12`: done.
- Tested through the server: done. 19 minutes before locks as it closes, nobody is asked, both people are told; 21 minutes before, the organiser is asked first.
- API plans and scenarios, all API module tests, engine, type checks: done, with the one test fixed.
- This hand-over: done.

## Known limits

- With "We'll pick a fair time" on the web's new-plan page, the line shows on the plan page after it is made, not before.
- WhatsApp, vote closing after the start has passed (the worker was down, or a very late yes): as before, the organiser is asked and it locks 15 minutes later. The app says "the time came" instead and announces nothing.
- WhatsApp plans already open keep the times they were given; the 20-minute check still applies when their vote closes.

## What is left

- A review by a session that did not write this.
- Nilay: is under 20 minutes the right "near"?
- If another branch also took decision number 58, renumber one when landing (also in `plan/12` and the code comments that name it).
- `main` moved to `d08d1609e` while this was built. It merges with no conflicts; the merged result was not tested.
- `STATUS.md` is left to the landing, as the last ones were.
