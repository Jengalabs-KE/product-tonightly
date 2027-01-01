# pxread1-fix5: the date beside an event stays true, our own short text too

Status: finished
Model and effort: the model and the effort that the brief names (medium).
Base: bee7708e9 joined with `origin/main` 14a90f3ab (no conflict; main had not moved at the end). The check is copied in as `.review/pxread1-r5.md`.
No source job was switched on, no real page read, no new package, nothing sent, no database step added or changed here.

**Please check before landing:** the brief says "only on Nilay's yes to list 168". I found no list 168 in this repository, so I took the start of this session as that yes.

## What a person gets now

When staff change a price, the short text about the event ("... From KES ...") follows at the next read of the page. The date moves on only when that text, like the price, is what the page says. The event's page in the console says two things that are true.

## What was closed

| Finding | What it does now | Where |
| --- | --- | --- |
| Major 1 | While the text is still one that the program wrote, it is written again from the facts now shown. Any other text is not touched. The text is among the facts compared | `services/discovery/src/discovery/writer.py` |
| Major 2 | "Sold out: shown with the time when the page was last read." | `apps/admin/app/(console)/events/[id]/page.tsx` |
| Minor 1 | "What staff typed keeps that older time." | the same page |
| Minor 2 and the last | Two rows | `docs/OPEN-ITEMS.md` |

How the program knows its own text: when it writes one, or a person publishes its find with the text as it was, it keeps the text in `discovery_history` (action `own_text`). A start is not named in the text, so a changed start alone changes nothing in it.

## The random orders

280 orders (starts 5000 to 5279), at most 12 steps each. To the steps of the earlier walk one is added: staff put price and start right to what was last read. After each step every price named in our text is a fact like the others.

| Code | Groups of 40 with a wrong date |
| --- | --- |
| With this repair | **0 of 7** (0 wrong dates in 280 orders) |
| Without it | 6 of 7 |

They are a test: `services/discovery/tests/test_page_reads_round5.py`, about 3 minutes. These are my own starts, not those of the check.

## New tests are red without their change

| Taken out | Tests red |
| --- | --- |
| The whole change in `writer.py` | all 10 direct tests, 6 of 7 walk groups |
| The text in the comparison | 3 direct |
| Writing the text again | 7 direct |
| Keeping the text: when the program publishes | 4 direct |
| Keeping the text: when the program updates | 1 direct |
| Keeping the text: when a person publishes | 2 direct |
| The two lines on the page | 1 console test |

One older test changed: in `test_page_reads_round4.py` the text is added to its list of facts. None is weaker.

## Tests run, with their count lines

A throw-away database on this machine: the hosted Postgres 17 image with small stand-ins, built from zero, all 174 steps, last 20261224090900. It is removed. No test runs any more.

| What | Count lines |
| --- | --- |
| discovery, the five `test_page_reads*.py` files, final code | `324 passed` (17 are new) |
| discovery, the 15 other files that touch the writer, its history or the personal-data scan | `596 passed, 1 skipped` |
| console, page tests, all | `Test Files 32 passed (32)`, `Tests 374 passed (374)` |
| console, types and lint | no error |

## Done when

- 1 to 3 are done: **yes**.
- The text is among the facts in the random orders, as a test, 0 wrong dates: **yes**.
- Each new test red without its change, older ones none weaker: **yes**.
- No change of a database step that is in the branch, none added, no new package, no new time field: **yes**.
- Counts here, pushed, no test runs any more: **yes**.

## Known limits

- The text follows at the next read of the page, not at the click. Until then the date is the older one.
- A listing whose text was written before this change has nothing kept, so its text is not written again. If its facts differ, its date stays. That is the safe side. No source job is on.
- A person who types, letter for letter, a text that the program had written on that listing cannot be told from the program.
- A text that a person typed holds the date for good, as a changed price does (row "pxread1 repair 2").

## Not run

The rest of discovery, the console's database tests, `supabase/tests` (no database step changed here), scrapers, venue crawl, agents, the API, a real page, the real hosted stack, the console in a browser. `STATUS.md` is not touched; it belongs to the landing.

## What is left

The landing. The orchestrator does it.
