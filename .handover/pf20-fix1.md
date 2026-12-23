# pf20-fix1: the high-harm screen claims

Status: finished
Model: opus. Effort: medium.
Branch: `claude/pf20-fix1-place-check-l4m4ta` (assigned by the session; its name breaks rule 8 of CLAUDE.md, so rename it when merged). `origin/main` at 71d9a0ed is merged in.

## Founder said

Nothing.

## What changed

| Row | Now |
| --- | --- |
| M1 | WhatsApp: over any connection that can reach a real phone, Tilly's invented places are dropped, whatever the settings or the list given. Plans saved by a test run lose them before any message goes. Only the in-memory stand-in may carry them. |
| M2 | Web: example data shows only on `local`, `test` or `staging`, never when the environment is missing or misspelt, and each such page says it is example data. |
| M3 | Phone: the new Explore with example data cannot open in a store build, even with its setting on. Where it opens, it says it is an example. |
| M4 | Phone: a store build never plays a pretend venue answer, and never shows invented "More like this" places. |
| U1 | "So we can filter places for you. Always tell the venue about an allergy." |
| U2 | Cancelled, Postponed, Sold out or Moved comes first on vote cards and on the decided page (web, guest page, guest link, phone, phone Night). Phone Night never says "Leave now" for an event that is off. |
| U3 | Home and Today cards show their warnings and the last check. "Each with its source" is gone from Home. |
| U4 | "Open now" only when a person or the venue checked in the last 7 days. Older: "Usually open till 11pm", with the last check date on the place page. Search engines get hours only when they are fresh. |
| U5 | Tilly: "usually open 5pm to 11pm" for old or unchecked hours. |
| U6 | Special days (Christmas, a closure) count on web, in Tilly and in plans. |
| U7 | The row is called "Open now, or hours not checked". |
| U8 | Hours and group-size warnings are worked out each time the plan is read. Warnings that come from a person's own needs stay as stored, so a change never shows whose need it is. |
| U9 | Travel is said only when everyone's start is known, as "about N minutes, our estimate". |
| U10 | The guest link shows the winner's own area, or none. |
| U11 | A saved Tilly answer drops events that are cancelled, sold out or started, and works out "checked 5h ago" again. |
| U12 | A price, or a day and time, from a web page is kept only if the page has it. |
| U13 to U16 | Booking and called-off lines say only what the plan holds. |
| U17 | Only "in" counts as coming. Maybe and invited are said apart. Table sizes follow. |
| U18, U19 | Phone vote cards show an event's day and time. A failed count says "Couldn't load the votes", not 0. |
| U20, U21 | "A booking for 4 at X was cancelled … Ask them if the table is free." and "X at 8pm. Time to get ready." |
| U22 | Phone Night lists the one reminder that is really sent. |
| U23 | "Off" clears weights, tags, the vector and the worked-out neighbours at once. People who already said no are cleared by the migration. |
| U24 | A nightly job (3:30am) deletes visit checks older than 7 days. |

## Tests

Each new test was run on the old code first. Failures there (old code) and passes here:

| Where | Old code | Now |
| --- | --- | --- |
| WhatsApp made-up places (M1) | 3 failed (3) | 846 passed (846), whole suite |
| Web (M2, U3, U4, U6, U14 to U17) | 23 failed, 41 passed (64) | see below |
| Web plan page (U2, U17) | 6 failed, 71 passed (77) | see below |
| Phone (M3, M4, U1 to U4, U6, U13, U18, U19, U22) | 19 failed, 324 passed (343) | see below |
| API with database (U2, U3, U6, U8, U10, U20, U23, U24) | 11 failed, 18 passed (29) | see below |
| API, saved answers (U11) | 1 failed (1) | 1 passed (1) |
| Tilly (U5, U6, U12) | 20 failed (20) | 2183 passed (2183), whole suite |
| Ranking (U5, U7) | 2 failed, 46 passed (48) | 345 passed (345) |
| Group decision (U8, U9) | 5 failed, 33 passed (38) | 238 passed (238) |
| Notify (U20, U21) | 3 failed, 37 passed (40) | 268 passed (268); database 95 passed (95) |

Whole suites, now:

```
web            Tests  1730 passed (1730)
phone, half 1  Tests  725 passed (725)
phone, half 2  Tests  992 passed | 2 skipped (994)
API, half 1    Tests  606 passed | 6 expected fail (612)
API, half 2    Tests  771 passed | 4 expected fail (775)
contracts      Tests  278 passed (278)
database       5335 checks, 0 failed
```

The API halves ran just before `origin/main` was merged in. After the merge its types and lint passed and the four test files nearest this work passed again: `Tests  44 passed (44)`. In one phone run, with three suites going at once, a "Take after a plan" picture test failed once; it passed alone (35 of 35) and in the full half above.

Types and lint: no errors in every package and app changed. First screens: `57 measured, 0 over 300.0 KB`.

Not run: a real phone or a real WhatsApp number, the browser tests in `e2e/`, GitHub Actions.

## Done when

- **Each has a test that failed first:** yes, M1 to M4 and U1 to U24, as above. U3's Home line and U16 are checked by reading the page's source, not by drawing it.
- **Made-up places can never be sent to a real person whatever the switches say:** yes. The block sits below every setting, in the WhatsApp gateway: a connection counts as real unless it says it is the in-memory stand-in.

## Known limits

1. Real WhatsApp chats now get no place ideas from Tilly at all. Friends add their own.
2. Few places have a check by a person or venue yet, so most will say "usually open" and "opening hours not confirmed". That is true, and it will be common.
3. A card can say "Usually open now" and "Checked 2 days ago" together: some cards still take "Checked" from the day a source listed the place (question 3).
4. U12 is strict. An event whose page gives a day but no time is dropped from live finds.
5. The biggest web first screen is 299.3 KB of 300 (the plan booking page). The next addition there will fail the check.
6. Failing on `main` before this work too: `ask/test/level1.test.ts` (1 test, free hosts at their limit), `b25_001_rights_test.sql` (2 checks), and the WhatsApp package's `build` (its evals sit outside the source folder).
7. `scripts/db-start.sh` fails on newer Docker ("network not found"). I made the network by hand and did not change the script.

## Questions for Nilay

1. Which real place list should WhatsApp use, before `WA_PEOPLE_FLOW=1`?
2. Should a reminder use a real travel time ("leave now"), or stay "time to get ready"?
3. Should a card say "Checked" only for a check by a person or the venue?
4. Should the "Open now" filter hide places with old hours, or keep them marked "usually"?
5. Should a guest see who marked the plan as booked: the venue or the organiser?
6. "Fits everyone's budget" is said even when nobody gave a budget. Change it like the travel line?

## Shared files other sessions may touch

- `STATUS.md` (one entry at the top)
- `packages/contracts/src/{index,plans,discovery}.ts`, new `event-status.ts`
- `packages/ranking/src/today.ts` and `engine/suggest.ts`; `packages/huddle-engine/src/{types,filters,decide,scoring}.ts`
- `apps/api/src/modules/plans/engine.ts`, `pitches/routes.ts`, `places/today.ts`, `ask/{catalog,stream}.ts`, `worker/handlers.ts`
- `services/agents/src/finder/{explore,router,extract}.ts`, `services/notify/src/templates.ts`
- `supabase/tests/015_b09_api_test.sql` (the job count is now eight) and two new migrations

## What is left

Landing, the six questions, and the lower-harm rows of the audit.
