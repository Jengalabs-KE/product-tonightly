# pxwalk15: the small findings of the staff-console walk

Status: finished

Model and effort: sonnet, high.
Branch: the one assigned to this session. Base: origin/main 4671622554.
Source: `.review/pwalk15-r1.md`, its 36 minor findings (N1 to N36). Blockers and majors are not part of this piece.

## Counts

- 36 minor findings, each looked at on today's code.
- Closed already before this piece: 2 (N13, N27). Half of N6 was also closed already.
- No longer true: 0.
- Still open before this piece: 34.
- Mended here: 34. One of them (N32) only in the console; the rest of it needs a database step and has a row.
- Rows now in `docs/OPEN-ITEMS.md`: 2 (N32, N36), in place of the one row of this walk.

## The table

"Test" for a mended row is in `apps/admin/test/unit/walk15-pages.test.tsx` (P), `walk15-reads.test.tsx` (R) or `apps/api/test/admin/walk15.test.ts` (A).

| No. | Finding, short | On today's code | What holds it |
|---|---|---|---|
| N1 | Takedowns show code words | open, mended | P N1 |
| N2 | Empty "Recently closed" | open, mended | P N2 |
| N3 | Unsaved ticks not mentioned | open, mended | P N3 |
| N4 | Search with no match is silent | open, mended | P N4 |
| N5 | "from a other", ticket codes, "Do it" | open, mended | P N5 |
| N6 | Remove and correct take no reason | remove: closed already (bd7c3143f; `takedowns.test.tsx`, "remove needs a reason"). Correct: open, mended | P N6, A N6 |
| N7 | Long name drops under its box | open, mended | P N7 |
| N8 | Failed run is only a number | open, mended | P N8 |
| N9 | Paused twice, no word | open, mended | P N9 |
| N10 | Pause everything asks nothing | open, mended | P N10 |
| N11 | Ops offered a Lift it cannot use | open, mended | P N11 |
| N12 | Venue is a raw ID; ended pauses have no name | open, mended | P N12 |
| N13 | Advisory slow to reach Today page | closed already (bd7c3143f; `apps/web/test/listing-reads.test.ts`, "lists", Home) | that test |
| N14 | Message need not name its area | open, mended (a hint on the form) | P N14 |
| N15 | Two messages for one area and day, no word | open, mended (said in the list) | P N15 |
| N16 | Who raised it is not shown | open, mended | P N16 |
| N17 | Raw errors on the cap; limit not said | open, mended | P N17, A N17 |
| N18 | Code words on Cost | open, mended | P N18 |
| N19 | Empty week shows 0 and "held back" | open, mended in words (the small-group rule is unchanged) | P N19, A N19 |
| N20 | A future week "not ended yet" | open, mended | P N20 |
| N21 | A name typed as staff ID is ignored | open, mended | R N21 |
| N22 | No match gives an empty table | open, mended | R N22 |
| N23 | Filters need the exact start and full ID | open, mended | R N23 |
| N24 | Rows do not say area, decision or person | open, mended | R N24 |
| N25 | Stops at 200 rows without saying | open, mended | R N25 |
| N26 | Founder role given with no question | open, mended | P N26 |
| N27 | "Invalid uuid" | closed already (fb3aa690c: no ID box any more; `staff-names.test.tsx`, "the Staff page adds a person by first name and work email") | that test |
| N28 | Appeals do not show the first reason | open, mended | P N28, R N28 |
| N29 | No "Take over", no why | open, mended | P N29 |
| N30 | "Someone else" has it, not who | open, mended | P N30 |
| N31 | Code words on Bookings | open, mended | P N31 |
| N32 | Curator can answer founder rows | open; console mended, database part left (row) | P N32 |
| N33 | "Goes to the other areas" when there are none | open, mended | P N33 |
| N34 | "Never stored" beside stored rows | open, mended | P N34 |
| N35 | Light theme contrast under 4.5 | open, mended | P N35 (computes the ratios) |
| N36 | Page does not say Explore keeps hidden places | open, mended (the page says it); the behaviour has a row | P N14 and N36 |

## Changed words, for the owner

Takedowns (list and one request):
- Codes are now words. Asked: "remove a listing", "correct a fact", "stop reading their pages", "remove content", "remove my data", "something else", "one listing", "a whole source", "a venue", "everything from one website". Came by: "the button on a listing", "email", "the website form", "WhatsApp", "a legal letter", "the venue's page". State: "not decided yet", "hidden", "removed", "corrected", "rejected", "with the founder".
- "from a X" is now "asks: ... · from the venue / the organiser / the person who made it / a person it is about / someone else / the requester".
- "Sending the reply from the API is not built yet (B09 and B24); until then the founder sends it from the team inbox, then marks it sent here." is now "The app cannot send the reply yet: the founder sends it from the team inbox, then marks it sent here."
- New: "No closed requests yet."
- New: "Type at least 2 letters to search." and "Nothing found for “...”."
- New: "Not saved yet. Press “Save the listings this covers” before you act: a decision takes only what is saved."
- Button "Do it" is now "Confirm", "Hide now", "Mark as corrected", "Reject the request" or "Send to the founder", by the choice. "Remove for good" is unchanged.
- "Reason (needed to remove, reject or escalate)" is now "Reason (needed for all but Hide)". Correct now needs a reason.
- "Remove, reject and escalate need a reason." is now "Give a reason: all but Hide need one."
- A closed record with no reason says "no reason was recorded".

Agents:
- New table "Failed or refused runs, newest first (the last 20)": When, Agent, What was recorded, Run.
- New: "Paused more than once: it stays paused until every one of these is lifted."
- New question: "Pause everything? Every agent stops for everybody, and only the founder can lift it early."
- New: "Only the founder lifts this one."
- "Which (agent name, venue place ID or city slug; empty for everything)" is now "Which (agent name or city slug; empty for everything)". The choice "One venue (its automation)" left that list.
- New block: "Pause one venue (its automation)", "Find the venue by name", "Find venue", "Pick the venue", "Pause this venue", "Type at least 2 letters.", "No venue found for “...”."
- Ended pauses: "ended TIME, lifted by NAME" or "ended TIME, at its set end time".

Advisories:
- New: "raised TIME by NAME".
- New: "Another advisory covers this area on some of these days: people can see both messages."
- New in the intro: "The plain list on Explore and its search by name still show a hidden area's places, with no message."
- New hint: "Name the area in it: the message can show without the area's name, also to people looking at the area next door."

Cost:
- Services: "small model", "large model", "speech to text", "web search", "page reading", "social data", "WhatsApp", "reading facts from pages", "discovery runs". Breaker: "ok", "near the cap", "stopped at the cap".
- "New cap in dollars, e.g. 15" is now "New cap in dollars, up to 1,000".
- Errors: "Enter an amount in dollars, such as 15.", "Enter an amount above $0.", "$1,000 is the most for one day."

Weekly:
- New: "(has not started yet)" for a week still to come.
- New on the page: "No plan was started in this week, so there is nothing to count. Where a table says “held back”, nothing is behind it." The download file has the same line.

Activity:
- "Action starts with" is now "Action contains" (example "queue"). "Staff ID" is now "Who (first name or staff ID)". "Target ID" is now "Target ID, or its start".
- New: "No member of staff is called “...”. Give a first name as it shows below, or the whole staff ID.", "No rows match.", "Showing the newest 200 rows. Filter to reach older ones."
- Rows now also show "area: NAME", an advisory's level, days and message, a booking's state, time and note, and the person's first name on a role change.

Bookings:
- States: "draft", "approved, not sent yet", "being sent", "sent", "delivered", "read by the venue", "waiting for the venue", "asked the venue again", "waiting for the venue to confirm", "question for the organiser", "another time offered", "deposit asked", "needs a person", "confirmed", "declined", "no answer", "expired", "could not send", "withdrawn", "cancelled by the organiser", "cancelled by the venue", "venue opted out", "completed", "group did not come". Causes: "the organiser", "the venue", "time ran out", "the booking agent", "staff".
- "Someone else on the desk has this booking" now names the person when known.
- New: "No “Take over” here: only bookings at demo venues can be taken over today. Resolve this one below."

Moderation: new "Reason given: “...”" or "No reason is on record for it."

Data quality:
- New: "The founder checks this one."
- When every area is short: "Too few in ...: that is every area, so there is no other to take their share." and "...; that was every area."
- Source freshness: new status "no time recorded", with "rows are stored, but none says when it was fetched, so its age is not known".

Staff: new question "Give the founder role? A founder can add and remove staff, move spending caps and delete a source's data."

Looks only: the green, amber and red text in the light theme is darker; long names in the takedown list of listings wrap beside their box.

## Tests run

All at the end, on the finished code.

- Console tests whole (`apps/admin`, `vitest run`, unit and database):
  `Test Files  38 passed (38)` / `Tests  532 passed (532)`
- Console production build (`next build`): finished, exit 0.
- API staff tests on a fresh database (`test/admin`, `test/weekly`): `Built tonightly_api_test from 170 migrations.` then
  `Test Files  8 passed (8)` / `Tests  170 passed (170)`
- Types (`tsc --noEmit`) and lint (`eslint .`) in `apps/admin` and `apps/api`: no errors.
- Red without the change (new tests run on the old sources):
  console `Test Files  2 failed (2)` / `Tests  34 failed (34)`; API `Test Files  1 failed (1)` / `Tests  3 failed (3)`
- Before any change: console `Tests  498 passed (498)`; API staff `Tests  167 passed (167)`.

Red runs on the way, and their cause:
- Three older booking-desk tests failed: my page read staff names even when nobody held a booking. The page now reads them only then. The tests are unchanged.
- One older weekly test failed: I had changed an empty week to show zeros, against the small-group rule it holds. I took the rule change back and said it in words instead. The test is unchanged.

One older database test (`apps/admin/test/db/actions.test.ts`) now gives a reason on its "correct" call, because correct needs one. It expects the same result as before.

Not run: the browser end-to-end specs. In one spec the takedown button names were updated to match. The web and phone apps were not changed.

## Done when

- The table and the counts are in this file: yes.
- Every finding is closed or has its row: yes (N32 and N36 have rows).
- It is pushed: yes, to the assigned branch only. No pull request.
- No test runs any more: yes. The database stack and Docker started for this piece are stopped.

## Known limits

- N19: an empty week still says "held back" in its tables, now with a line saying nothing is behind it. Showing 0 there would change the small-group rule, which is the owner's call.
- N15: a second advisory for the same area and day is still taken; the list says so.
- N9: the same agent can still be paused twice; the list says so.

## What is left

The two rows in `docs/OPEN-ITEMS.md`, and a run of the browser specs when one is next made.
