# stack-e: sixteen checked pieces put together

Base: `origin/main` at `232fbb6a3`. One squashed commit for each piece, then a few small ones for the joined result.

## What is in

| # | Commit | Piece |
| --- | --- | --- |
| 1 | `4939352d` | pwfix-chk-i: five web and server fixes |
| 2 | `fee25915` | pwfix-chk-h: six phone fixes |
| 3 | `ee8ed095` | pwfix-signin |
| 4 | `7d844c96` | pwfix-collections |
| 5 | `b6fffbef` | pxclosevote |
| 6 | `2587f300` | pxneworg (organizer-deletion-cleanup) |
| 7 | `fa9498f9` | pxanyage |
| 8 | `becbeafc` | pxrep2 |
| 9 | `98d7613b` | pxnight2 |
| 10 | `737e4013` | pvlink |
| 11 | `d7c38d95` | pfw5m (product-tonightly-fix) |
| 12 | `2a27516d` | pxterms2-fix1 |
| 13 | `0a463466` | pxstaletests |
| 14 | `1023b70e` | pxwaoff: the three named commits only |
| 15 | `442f703f` | pf20m and pxrules, from stack1-merge |
| 16 | `90eadd26` | pwfix-chk-k: the new-plan fix |

The three commits of 14 are not on the branch the brief names, which holds only the check report. They are on `whatsapp-consent-retrying-da5jzo`. They were taken by their numbers.

For 15, main's own changes and pt4 inside that range were left out, because main has both already.

## Left out

| Piece | Why |
| --- | --- |
| pwfix-chk-g (squarephone, takeundo) | The report came while this was being tested. It is not clean: 1 major on takeundo. Squarephone alone has no blocker or major and can land by itself (keep main's `SquareUp.tsx`, as the report says). A fix for the major is on `pwfix-takeundo-fix1-1zi208`, with no check yet. |
| pwfix-chk-j (takedowns, pause, console facts) | The report is not clean: 1 blocker for the three together, 1 major on takedowns, 1 major on pause. Console facts alone has no blocker or major and can land by itself. |
| pt3-chk2 (tester data loss) | The report has 1 major: the "View as" page no longer opens on staging. So `tester-data-loss-fixes` was not taken. |

## Clashes, and how each was settled

| Where | Clash | Settled |
| --- | --- | --- |
| `DECISIONS.md` | Three pieces each took number 58 | pxclosevote keeps 58, pxneworg is 59, pxanyage is 60. Every mention in code and documents follows. |
| `STATUS.md`, `docs/OPEN-ITEMS.md` | Entries added in the same place | Every entry of both sides kept, checked line by line. |
| `plans-late-close.test.ts` (5) | Both sides fixed the same time-of-day failure | Main's fix kept, and the new vote-close tests added. |
| `Decided.tsx` (5) | Imports | Both. |
| Guest card, plan preview, WhatsApp card (6) | Main shows the booked time; pxneworg hides the name of someone who asked to be deleted | Both in each query. |
| Guest options, pitches, plan pitch contract (7, 15) | Place status, age limit and check date each added to the same lines | All three. |
| Event page data (7) | Main reads the organiser from the shared card; pxanyage takes the stricter age limit | Both. |
| Event share card (7) | Main says "called off" and refreshes sooner; pxanyage makes the card the same for everyone | Both. |
| Plan routes (7, 15) | Main's time check, the under-18 words and the new reasons for a ruled-out place | All kept. A place too small for the group says so first; then the under-18 words. The old "tell us you're 18" words are gone. |
| `onboarding/finish.ts`, `Code.tsx` (10) | Main goes back to Save from a link after sign-in; pvlink goes back to any waiting link | One rule in `shell/arrival.ts`. A waiting plan opens first, with Save from a link on top. The same share kept both ways opens once, with the picked place still there. Two new tests. |
| Sign-in on web and phone (12) | pxterms2 opens the terms in a new tab but still said "18 or older"; pxanyage took that out | New tab kept, age words gone. The phone still works in a build with no privacy address. |
| Site privacy page (12) | What happens to plans when an account goes | pxterms2's fuller list, with pxneworg's rule: a plan with other members goes to a new organiser at once. |
| Web child safety and delete account pages (12, no Git clash) | New pages that copied the site's old words: "18 and over", and nothing about a new organiser | Brought into line with the site, which a test compares word for word. |
| Editorial, trending, picks, takes, plan engine (15) | Imports and one query line each | Both. |
| Phone "best time" card (15) | Both sides stopped it saying "most of you" too early | Main's fuller version kept (it also counts who has not answered). pf20m's test passes on it. |
| Pitch lines on web, guest page and phone (15) | Age label, and "about" prices with a check date | Both, in that order. |
| Finder cards (15) | Age flags, and "not checked yet" on sources | Both. |
| Activity list (15) | Expired messages left out; 18+ ideas left out for people under 18 | Both. |
| `NewPlan.tsx` (16) | Imports | Vote-close words kept, the switch for Tilly's picks gone. |
| `views.test.tsx.snap`, phone `screens.test.tsx.snap` | Saved pictures of screens | Written again. Each difference was read: only the two sides' words together. |

## Database steps

| Was | Now |
| --- | --- |
| `20261224090000_pwfix_resend_01_client_ids` | `20261224060400` |
| `20261224020700_pxneworg_01_new_organiser` | `20261224060500` |
| `20261224030000_pxanyage_01_said_under_18` | `20261224060600` |

- pxneworg and pxanyage stopped on a second run. Both are now safe to run again.
- pxanyage read the latest consent by its time. Main reads it by its order since `20261224060100`, so this step does too.
- On a database of main filled by main's own tests (324 made-up people, 174 plans, 194 plan changes) the three steps ran three times. No old value in people, plans, messages or results changed. The structure is the same after runs 1, 2 and 3, and the same as a database built from nothing.

**Order of release:** database, then API, then web and phone.

## Open majors added to docs/OPEN-ITEMS.md

- The booking draft that shows as sent (only with Tilly's live booking on).
- A WhatsApp off job dropped after 6 failures.
- WhatsApp off not reaching people who came only by a 1:1 plan (flow switched off).


The first of these comes from the check of piece 2. Its report says the piece can land while Tilly's live booking stays off.

Vendor names that came with the pieces' own hand-overs (branch prefixes, model names) were taken out of 16 files. Nothing else in those files changed.

## Tests changed for the joined result

| Test | Why |
| --- | --- |
| `plans-group-size.test.ts`, "a place out for someone's own need is not named" (15) | It counted on the old rule, where a friend who had not said their age ruled an 18+ place out. By decision 60 only someone who says they are under 18 does. The friend now says so, and the test checks the same thing as before. |
| `feedback.test.tsx`, pages with no name of their own (12) | The four new legal pages are added to its list, beside `/terms`. |
| `arrival.test.tsx` (10) | An option that pxanyage removed is gone. |

## Counts

Each API part had its own database.

| What | Result |
| --- | --- |
| Web, all | 194 files, 2706 passed, 1 failed: the feedback list above. After the fix that file: 7 passed |
| Web first-screen check | 66 pages measured, 0 over 300.0 KB. The plan page is the biggest: 298.2 KB |
| Phone, all | 156 files, 2372 passed, 2 skipped |
| API part 1 | 24 files, 342 passed |
| API part 2 | 24 files, 292 passed, 4 expected fail |
| API part 3 | 25 files, 334 passed |
| API part 4 | 24 files, 281 passed (first run: 1 failed, the group-size test above) |
| API part 5 | 24 files, 322 passed, 1 expected fail |
| API part 6 | 24 files, 304 passed, 4 expected fail |
| API part 7: sign-in, privacy, submissions | 10 files, 208 passed |
| API part 8: admin, weekly, worker | 10 files, 203 passed |
| API modules | ask 129, consents 31, editorial 6, seen 20, takes 150, whatsapp 95, whatsapp offline 29 (9 skipped): all passed |
| Console | unit 214 passed (21 files); `test:db` 250 passed (10 files) |
| Database tests (pgTAP), 74 files | 5815 ok, 2 not ok. Both are in `pdttc_tiktok_trend_counts_test.sql` and came from files running side by side in one database. Alone: 38 ok, 0 not ok, twice |
| Contracts | 376 passed (29 files) |
| Fixtures | 37 passed (2 files) |
| Huddle engine | 275 passed (20 files) |
| Ranking | unit 357 passed (19 files). Database and SQL: see below |
| Agents | 1163 passed (42 files) |
| Notify | unit 280 passed (15 files); database 124 passed (9 files); SQL 27 checks, 0 failed |
| WhatsApp service | 622 passed (26 files) |
| `tests/` | 163 passed (18 files) |
| Site | build and check clean, 37 passed |
| Meet-up scraper (Python) | passed, 1 skipped |
| Type checks | api, web, phone, console, site, and every package and service that has one: no errors |
| Lint of changed files | no errors |

## Failures that main has too

| What | Here | Main |
| --- | --- | --- |
| Ranking database tests | 8 files failed, 2 passed. The set-up deletes menus that a newer rule keeps | The same 8 and 2 |
| Ranking SQL | 299 checks, 2 failed | The same |
| `services/whatsapp` build | Fails on a folder setting | The same; already in `STATUS.md` |

With that menu rule switched off in a throwaway copy, all 10 ranking files pass (139 tests).

## Not run:

- Browser walks, a real phone or a simulator, and phone builds.
- Anything on staging, and the staging scripts.
- The API modules this stack does not touch (advisory, freshness).
- 9 WhatsApp offline tests and 1 scraper test, which need a database address this machine did not have set.
- The whole web suite a second time after its last fix, which changed one test file.
- The full CI run.

## Verdict:

**Ready for the merge session.** All 15 named pieces and pwfix-chk-k are in. No failure found in these tests comes from this stack. Put the database steps in first, then the API, then web and phone. Keep Tilly's live booking and the 1:1 plan flow off until their open majors are fixed.
