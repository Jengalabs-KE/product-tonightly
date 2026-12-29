# pxterms: the apps ask the API once whether the terms are agreed

Status: finished
Model: opus, effort: medium, as set by the brief.
Branch: the one this session was given, from main `db6d0bc89`. No database step. No switch changed. Both rows of `docs/OPEN-ITEMS.md` are closed and taken out.

## What changed
- **API.** One small new read, `GET /me/terms` (`getMyTerms`). It answers `{ agreed, version }` for the terms of use: yes or no, and the newest version on record. Only the person's own record, read under the database's own-rows rule. Full accounts only, like the write beside it.
- **Phone.** The start screen asks before it decides where the app opens. The gate asks too, for a page reached without the start screen. A record is noted, and nobody is asked. No record: the terms step. The same for somebody who left the step here and agreed on another device, also after "Keep my account".
- **Web.** The same, on every page that needs an account and on the sign-in page.
- **Plan and party links.** The same, for a full account that is signed in there. The brief does not name them, but the terms are asked there too, so without this both rows would have stayed half open.
- **No clear answer.** No connection, a refusal, an API from before, an answer that is not ours, or none within 3 seconds: nothing is noted, the app goes on as before, and the next opening asks again. A late answer is dropped.
- **Lists.** The read is in the contracts, in the route and coverage tests, and in the list of the "nobody sees somebody else's data" test. The cost list holds paid calls only, and this one is free, so it has no row there.

"Opening" means: the app started afresh, or the page loaded. Coming back to an app that is still running does not ask again, so nobody is taken off a page they are busy on.

## Tests run
| What | Count |
| --- | --- |
| Whole phone app, once | `Test Files  1 failed \| 192 passed (193)`, `Tests  1 failed \| 3058 passed \| 2 skipped (3061)` |
| The red file, after the repair | `Test Files  1 passed (1)`, `Tests  19 passed (19)` |
| Whole web app, once, after the phone | `Test Files  232 passed (232)`, `Tests  3099 passed (3099)` |
| Web page size, part of that run | `67 measured, 0 over 300.0 KB; biggest … at 299.6 KB` (the plan page) |
| API, fresh database (169 steps): terms, people, privacy, consents, auth, no-leak, coverage, route table, cost map | `Test Files  18 passed (18)`, `Tests  260 passed (260)` |
| Contracts | `Test Files  30 passed (30)`, `Tests  378 passed (378)` |
| Types: contracts, api, web, mobile | clean |
| Lint: contracts; api `src/modules` and the changed tests; web `src/consumer` and the guest pages; mobile `src/shell` and onboarding | clean |

The one red test in the phone run is the list of what the app keeps in memory: the new store was not on it. It is on the list now, with a test that it goes when the person leaves. Only that test file changed after the run, so the whole phone app was not run a second time.

### New tests red without their change
| Taken out | Phone | Web and links |
| --- | --- | --- |
| The whole change | `18 failed \| 8 passed (26)` | `33 failed \| 35 passed (68)` |
| The 3 second limit | 1 failed | 1 failed |
| Only a plain yes or no counts | 1 failed | 2 failed |
| A tick made meanwhile stands | 1 failed | 1 failed |
| One question for each opening | 2 failed | 1 failed |
| A device that keeps nothing new | 1 failed | 1 failed |
| Not for an account that waits to be deleted | 1 failed | 2 failed (links) |
| The answer is for the person who was signed in | 17 failed | 1 failed |
| A refused read does not end the sign-in on a link | | 2 failed |
| "Keep my account" asks the API first | 1 failed | |
| The question goes when the person leaves | 1 failed | |

The tests that stay green without the change guard what must not change. The new API tests were not run without the read: there is nothing to call then.

### Older tests
No expected result was changed. The made-up APIs of the phone and of the link tests got the new read; left alone, they answer like an API from before. The "no-leak" list got one more call.

## Done when
- No note: the API is asked once, before the person: yes. `termsAsk` (phone), `terms-check` (web), `link-terms` (links).
- Never an invented yes; a failed, slow or refused read changes nothing and is asked again: yes. The same three files, "no clear answer…".
- The answer counts for the person who was signed in: yes. The same three files.
- Older app with the new API: yes. Sign-in and the write are unchanged; `terms` (API), "an installed app from before…".
- New app with the older API: yes. "an API from before", phone and web; the older gate tests run against such an API too.
- The new read: own record only, with its own sign-in test: yes. `terms` (API), "reading your own record".
- An account that waits to be deleted: not asked, no new question: yes, all three.
- Both rows closed: yes.
- Counts here, pushed, no test runs any more: yes. The database and Docker started here are stopped.

## To know when landing
- This file name was taken: main had the hand-over of the first pxterms work here. The brief asked for this name, so the older text is kept, unchanged, in `.handover/pxterms-1.md`.
- Order: API, web, then a new phone build. Another order does no harm: the question fails and people go on as before.
- After the update, everybody signed in from before with no record is asked at their next opening. That is the aim, but it may be many people on one day.
- On a slow connection the first opening can wait up to 3 seconds, until there is one answer. The web shows a loading page; the phone shows an empty page.
- `apps/web/app/(guest)/_lib/store.ts` now marks a link sign-in whose account waits to be deleted, so that it is not asked.
- No file of the session beside this one was touched: `arrival.ts`, `session.ts`, `SeenPages.tsx`, `features/ask` and `features/plan` are as on main.
- The branch name was given to this session. It does not follow decision 146, so join under another name.

## Known limits
- Somebody whose connection always needs more than 3 seconds is not asked until one opening is faster, or until they sign in again.
- An older phone build does not ask. Those people are asked at their next sign-in, as today.
- Public web pages do not ask, as before.
- The plan page is at 299.6 KB of 300.

## Left
- To see on a real phone: the first opening after the update, with a slow connection.
- Not run: browser tests, the screens by eye.
