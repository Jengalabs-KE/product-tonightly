# Review pxread1, round 5: short check of "a correction keeps the date"

Reviewed commit: bee7708e9 (the branch of pxread1-fix4), against b45612fef and `origin/main` 16cf127c3
Blockers: 0
Majors: 2 (one is on main too; one is a sentence that this change made untrue)
Minors: 3

Report only, nothing fixed on the branch. Made-up pages and people only, throw-away databases. "Tried" means that I made the fix in a scratch copy and ran tests there.

**In short.** The change does what it says. After a correction, price, start, end, organiser, line-up, age limit and venue never stood under a newer date, in 280 random orders of my own. The database step is clean. Two things are left. Our own short text about an event can still name the old price under a new date. And one sentence on the same console page is no longer so.

## 1. Random orders

My own walk, not the builder's. A page changes one fact or several. A person publishes, edits and publishes, joins a find, merges two listings, hides one, shows it again, and corrects one to three things at a time. Reads go on in between. After each step, every fact on every live listing is compared with the last time a page said it. What a person typed counts as old as the listing was at that moment.

| Code | Orders | With a wrong date |
| --- | --- | --- |
| The branch | 280 (771 correction steps, 24,241 facts compared) | **0** |
| The same code without the database step | 80 (the first 80 of these) | 65 |

The date did move on 200 times, so the walk is not empty. The facts compared are price, start, end, organiser, line-up, age limit and venue. For status, dress code and our own text I only counted. In 5 of the 280 orders one that a person had typed stood under a newer date (majors 1 and 2).

## 2. The database step

Run twice on an empty database and twice on one with 400 made-up events, 40 of them corrected before.

| Asked | Answer |
| --- | --- |
| What differs | One function body, one line: `last_checked = now()` is gone (and the comma before it). Nothing else in 10,428 lines about functions, tables, columns, policies, triggers, constraints and rights |
| Second run | Changes nothing |
| Rows | No row of 292 tables was changed or written again, both times |
| Owner and rights | As before. The console's service role may call it; the public, signed-in and job roles may not |

## 3. What does a correction still date, and is the sentence so?

**An event.** "Last checked" and "last seen" stay. Only the row's own time of change moves, and the log says who and when.
**A place.** A correction still sets "checked" to now for the whole place (minor 2).

| Sentence on the event's page | So? |
| --- | --- |
| "Approving a find, merging one from the queue or saving a correction on this page does not set it to now." | **Yes**, all three |
| "Last checked is the time when the facts shown here were read." | **Not always.** See major 1 and minor 1 |
| "Sold out: shown with the time we checked." | **No longer.** See major 2 |

## 4. The tests

Each new test is red without its change. None of the older ones is weaker: one looks for the new sentence, and in `test_page_reads_round2.py` only words in two comments changed.

| Taken out | Red |
| --- | --- |
| The database step | 4 in discovery, 1 in the console's database tests, 2 of 7 in the database test (one of the two only asks whether the step is on record) |
| The line on the page | 1 |
| Minor 1, minor 2 and the low of round 4 | 2, 9 and 2 |

## Findings

### Major 1. Our own text about an event can name an old price under a new date (main too)

- Where: `services/discovery/src/discovery/writer.py:850` (`_shows_what_was_read`). The text is made in `normalise.py:295`: "Events at (venue). From KES 1,001."
- Trigger: a page has a new price, and staff put the price right. The text keeps the old one. At the next read, price and start are the same as on the page, so the date moves on. The text is not compared.
- Seen on Postgres with the console's own function: price 2,500, text "From KES 1,001.", and "last checked" new each night. The app and the website show the text on the event's page.
- The code's comment and the README say that everything shown is compared. The text is not.
- The page has no field for the text, so staff cannot put it right there.
- Smallest fix: compare the text too, one line. Tried: the date stays, and `55`, `40` and `27 passed` (one new test needs the text in its list of facts). Better: write the text again when it is still ours, so that it is right and the date can move. Not tried.
- My walk did not meet this one by chance; a direct test did.
- Main too: yes, by reading. Main compares nothing there.

### Major 2. "Sold out: shown with the time we checked" is no longer so (new with this change)

- Where: `apps/admin/app/(console)/events/[id]/page.tsx:130`. The status is saved by the function that changed.
- Before: staff set "sold out", and the app said "Sold out" with the time of that click. Now it says "Sold out" with the time of an older read, from before anyone knew.
- From the next read on, the time moves on although the page still says "on sale". So the app says "Sold out, checked 2 hours ago", and that check said something else. This second half is on main too. `_shows_what_was_read` does not look at the status, and a changed status alone does not count as an edit.
- Seen on Postgres, both halves.
- The first half is the safe side: it looks older than it is.
- Smallest fix: change the sentence, for example "Sold out: shown with the time when the page was last read." It is one line of words. The full answer is a time of its own for a person's check. That is the owner's choice, and the row "pxread1 repair 2" already asks for it.
- Tried: no.

### Minor 1. What a person typed was never read

- Where: the same page, line 106.
- "The time when the facts shown here were read" does not hold for a fact that staff typed. The date is older than the typing, so it misleads on the safe side only.
- Smallest fix: add "What staff typed keeps that older time."

### Minor 2. A correction on a place dates the whole place (main too)

- Where: `supabase/migrations/20261202170000_b21_01_admin_actions.sql:291`
- Trigger: staff correct only the website of a place. The app then says "Checked" with today's date, also above opening hours that nobody looked at. Seen on Postgres.
- It is not part of this change. By design this date means "our team's check", so I count it as minor. The owner should say whether correcting one thing is a check of all.

### Minor 3. A dress code or a text that a person typed gets newer dates too (main too)

- Where: as major 1. The function takes both; the page has no field for them, so today this needs another way in.
- Smallest fix: the line of major 1 covers the text. For the dress code, nothing reads it from a page, so it can only keep the date or be left out.

## Tests: pass

On this machine: the hosted Postgres 17 image with small stand-ins for sign-in, storage, live messages and the record of steps, built from zero, all 174 steps, last 20261224090900.

| What | Count lines |
| --- | --- |
| `test_page_reads_round4.py` | `27 passed` |
| `test_page_reads.py` and `test_page_reads_round1.py` | `185 passed` |
| `test_page_reads_round2.py` | `55 passed` |
| `test_page_reads_round3.py` | `40 passed` |
| `supabase/tests`, the two pxread1 files | 7 ok and 5 ok, 0 not ok |
| console, database tests: `pwfix-history`, `queue` | `Tests 23 passed (23)` |
| console, page tests: `venue-tag`, `queue-notes` | `Tests 12 passed (12)` |

Red first because of my own set-up, then clean: the round 4 file, once, on a database where I had already put the same made-up staff member. No test runs any more, and the databases are removed.

## Not checked

- The rest of discovery, `supabase/tests` and the console, and types and lint. The brief asks for this change alone. The hand-over has the counts.
- Main by running it: "main too" is by reading for the discovery part.
- The console and the app in a browser, a real page, the real hosted stack.
- Whether the owner agreed to this repair (list 152). The hand-over asks to check that before landing. I could not find it either.

The branch joins with today's main without a conflict (tried, not kept). Main has no newer version of this function.

## Verdict

May it land: **yes**. It takes away the wrong date on price and start after a correction, which was the major of round 4. Major 1 is on main today and no worse with this branch. Major 2 is one line of words: change it at the landing. **Mend major 1 before a source job is switched on.**

## Ready rows for docs/OPEN-ITEMS.md

| Source | File | Finding | Severity |
| --- | --- | --- | --- |
| pxread1 round 5, major 1 (main too) | services/discovery/src/discovery/writer.py:850; normalise.py:295 | Our own short text about an event names the price and the venue. When staff put the price right, the text keeps the old one, and the next read still moves "last checked" on. Fix tried: compare the text too. Better: write the text again when it is still ours. Before a source job is switched on. | major |
| pxread1 round 5, major 2 | apps/admin/app/(console)/events/[id]/page.tsx:130; services/discovery/src/discovery/writer.py:850 | The page says "Sold out: shown with the time we checked". A status that staff set now shows the time of an older read, and later the time of a read that said otherwise (the second half on main too). Fix: change the sentence at the landing; a time of its own for a person's check is the owner's choice. | major |
| pxread1 round 5, minor 1 | apps/admin/app/(console)/events/[id]/page.tsx:106 | "The time when the facts shown here were read" does not hold for what staff typed. Add half a sentence. | minor |
| pxread1 round 5, minor 2 (main too) | supabase/migrations/20261202170000_b21_01_admin_actions.sql:291 | Correcting one thing on a place sets "checked" to now for the whole place, opening hours too. The owner says whether that counts as a check. | minor |
| pxread1 round 5, minor 3 (main too) | services/discovery/src/discovery/writer.py:850 | A dress code or a text that a person typed is not compared, so it gets newer dates. The page has no field for them today. | minor |
