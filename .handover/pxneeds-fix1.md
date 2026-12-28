# pxneeds-fix1: the terms at sign-up, repair of round 1

Status: finished
Ran as: the model the brief set, medium effort as the brief says (the name is left out, repo rule 8).
Branch: `pxneeds-fix1-lycl7z`, from main `37d60549e`, joined with `pxneeds-fix-wjn1fi` (`3abad479c`). `.review/pxneeds-r1.md` is copied in. No database step. No switch changed. WhatsApp and booking stay off.

The join: `STATUS.md` and `docs/OPEN-ITEMS.md` clashed. Main's side is kept for the rows it closed or added, the branch's side for the food and terms rows. The code did not clash.

## Findings

| # | Result | Test |
| --- | --- | --- |
| 1, major | closed: phone, web, plan and party links | `shell/termsGate` (phone), `terms-record` "somebody who left the terms step…", `link-terms` "opened by somebody who left the terms step", `browserKeys` |
| 2 | closed, phone and web | `termsRecord`, `terms-record`: "with a record and no name yet…" |
| 3 | closed, API, phone and web | `terms` (API); `termsRecord`, `terms-record`: "is asked when the API says nothing…" |
| 4 | closed | `link-terms`: "a tick that did not reach the API goes again when it is opened…" |
| 5 | closed | `termsRecord`: 15 of 15 runs green, five side by side |
| 6 | closed | `needsAnyOrder`: four new sets |
| 7 | closed | `link-terms`: "when going on fails after the tick…" |

## What changed
- **The note (1).** Every sign-in whose answer says "ask" keeps the note, before the app or another tab sees the sign-in. The tick takes its place. It belongs to one account, goes at sign-out and is never sent.
- **Phone (1).** It is looked at when the app opens, on every page the name gate covers, and when a link or a tapped notification arrives. The link waits and opens after the tick. Settings stays open, as it does without a name.
- **Web (1).** It is looked at where the name gate looks: every page that needs an account, in every tab. The person comes back to the page they wanted. The privacy page and public pages stay open.
- **Links (1).** It is looked at when a plan or party link opens with a sign-in. After the tick the page opens as for anyone signed in before: the tick puts nobody in a plan. The main site's sign-out no longer takes the note of somebody else who is signed in on a link.
- **API (3).** Sign-in now says `askTerms: false` when there is a record. "Has" is noted only then. An installed app or page from before reads false as "do not ask", so it stays right.
- **Links (4, 7).** A waiting tick is sent when a link opens. The step waits for the page after it; if that fails it says so, and Next works again.

### With no connection, or an API that does not answer
The person sees the same step: "Welcome back, (name). One thing before you go on.", the box, Next and "Use another number". It is read from the device, so nothing has to load. They tick, tap Next and go on. The tick is kept and sent later. A phone or browser that can keep nothing new does not send them round in a circle. If the step itself cannot load on a link, the page opens and the next opening asks.

## People signed in from before
They have no note, and nothing changes for them. A sign-in lasts 60 days from its last use, so somebody who keeps using the app is not found by waiting. Four ways:

| Way | Cost |
| --- | --- |
| Wait for their next sign-in | Nothing. Active people may never be asked. |
| The apps ask the API once on each device that has no note | A small new API call and a new phone build. One call for each device, once. Older builds are not reached. |
| The API says it at each renewal of a sign-in too | One small database read at each renewal, about every 15 minutes of use, for everybody. A change in the phone's session file and the web's, and a new phone build. |
| End the sign-ins of everybody with no record, once | One text message for each person, which is paid. They have to sign in again, and what waits unsent on the device goes. Reaches every build. |

My advice is the second. It is the owner's choice.

## Tests run
| What | Count |
| --- | --- |
| Whole phone app, nothing beside it, final code | `Test Files  188 passed (188)`, `Tests  2941 passed \| 2 skipped (2943)` |
| Web, `src/consumer/test` | `Test Files  35 passed (35)`, `Tests  520 passed (520)` |
| Web, guest pages and Me | `Test Files  57 passed (57)`, `Tests  549 passed (549)` |
| API, fresh database (169 steps): auth, people, privacy, consents, terms, route table, coverage, cost map | `Test Files  19 passed (19)`, `Tests  269 passed (269)` |
| API, fresh database: plans list and rules, pitches, guests, a whole plan | `Test Files  7 passed (7)`, `Tests  130 passed (130)` |
| Contracts | `Tests  378 passed (378)` |
| Cost map, services | agents `Tests  61 passed (61)`; notify, whatsapp, payments, trust `Tests  1 passed (1)` each |
| Types: api, contracts, mobile, web | clean |
| Lint: web `app` and `src`; the changed parts of api; the changed files of mobile | clean |
| Largest web page | `67 measured, 0 over 300.0 KB; biggest … at 299.4 KB` (the plan page; 299.3 before) |

The report ran 22 API files and does not name them. I chose the 26 above to cover its list.

A first whole phone run had one red test: `Tests  1 failed, 2940 passed, 2 skipped (2943)`. The list of places that write to the phone knows them by the name of a variable, and I had used another. The name is mended, and the run in the table is the one after it.

### New tests red without their change
| Finding | Count |
| --- | --- |
| 1, phone (no note kept at sign-in) | `Tests  8 failed \| 10 passed (18)` |
| 1, web and links (the pages as before) | `Tests  14 failed \| 43 passed (57)` |
| 2 | phone `Tests  1 failed \| 20 passed (21)`, web `Tests  1 failed \| 18 passed (19)` |
| 3 | phone `Tests  1 failed \| 19 passed (20)`, web `Tests  1 failed \| 17 passed (18)`, API `Tests  1 failed \| 7 passed (8)` |
| 4 | `Tests  5 failed \| 19 passed (24)` |
| 7 | `Tests  1 failed \| 24 passed (25)` |
| 6, with a planted fault that takes off an earlier allergy | the four new sets all red; of the twelve older ones, one |

For 5 no red run was seen here; the report saw 1 in 15 without the change. The new tests that stay green without the change guard what must not change: who is not asked.

### Older tests changed, none weakened
- `terms` (API): "with a record" expected no word about it. It now expects `false`, which is the change itself.
- `termsRecord`, `terms-record`: the made-up API says `false` where there is a record, as the real one now does.
- `needsAnyOrder`: the twelve older sets keep their orders.

## To know when landing
- **A mistake of mine, mended.** Commit `d98794e` holds one wrong line in `apps/mobile/src/features/onboarding/save.ts`: the fault planted to test finding 6. With it, taking off "Nut allergy" also takes off an allergy that was there before. The next commit puts the line back, and the file is the same as main's. Never build or land from `d98794e` alone; joining the commits into one avoids it.
- Order: API, web, then a new phone build.
- A development build of the phone app from before checks every answer strictly and would refuse the new `false`. Builds given to people do not check, and stay right.
- A new local machine: `scripts/db-start.sh` stops at the first start because its network is not there yet. I made the network by hand and left the script alone.

## New or changed words, for the owner
No new words. Two that exist already now show in a new place, on the terms step of a link when going on fails: "That didn't work on our side. Try again in a moment." and "We can't reach the internet. Check your connection and try again."

## Known limits
- Somebody who left the step on one device and agreed on another is asked once more on the first. The note does not check with the API. A second tick adds no second record. Row in `docs/OPEN-ITEMS.md`.
- Public web pages, such as the home page, do not ask, as with the name gate.
- Two tabs that both show the step: the second still shows it after a tick in the first, until it is ticked or loaded again.
- The sign-in on the venue pages does not ask. It was not in the brief.

## Left
- The owner's choice about people signed in from before. Row in `docs/OPEN-ITEMS.md`.
- The checks on a real phone named in the report, and: close the app at the terms step, open it again, also from a plan link.
- Not run: the whole web and API suites, browser tests, the screens by eye.

## Done when
- Every finding closed with its test or named as left: yes, all seven closed.
- The counts are in the hand-over: yes.
- Pushed: yes.
- No test runs any more: yes. The database and Docker started here are stopped.
