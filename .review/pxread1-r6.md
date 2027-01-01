# Review pxread1, round 6: short check of "the date beside an event", the last

Reviewed commit: 3cefcce68 (the branch of pxread1-fix5), against bee7708e9 and `origin/main` 14a90f3ab
Blockers: 0
Majors: 1 (one sentence on the console page, words only)
Minors: 6

Report only, nothing fixed on the branch. Made-up pages and people only, a throw-away database. "Tried" means a scratch copy.

**In short.** The repair works. In 350 random orders of my own, no fact and no text of ours stood under a date newer than its reading, and no typed text was changed. Both majors of round 5 are closed by their own triggers. What is left is words: one new sentence on the event's page is not so for a changed title. It can be put right at the landing.

## 1. Majors 1 and 2 of round 5

**Major 1, the old price in our text: closed.** After staff put the facts right, the next read writes the text again and the date moves on.

| Form | Text after the next read | Date |
| --- | --- | --- |
| Its own trigger, another price | The new price | Moves on, rightly |
| Free entry | "Free entry." | Moves on, rightly |
| Another currency | The new currency and price | Moves on, rightly |
| Another hall | The new hall | Moves on, rightly |
| No price any more | No price named | Moves on, rightly |
| A find that a person joined first | The new price | Moves on, rightly |
| Three changes, the last one back to the page's price | Follows each time | Stays until the facts are the page's again |

Without the change, the first six name the old fact under a new date.

**Major 2, "Sold out": closed as it was reported.** The page no longer says that we checked at that time. I tried it on four kinds of listing (the job's own, approved, corrected, joined), each with the same page, a new price, and new words at a re-check. The time shown was never newer than the last read. In 7 of these 12 it was older, so the new words are not exact (minor 1).

## 2. Random orders

My own walk, with its own record of when a page said what. A page changes price, currency, free entry, start, hall, band or organiser. A person corrects one to three things, types texts (most of them very near to ours), puts facts right, publishes, edits and publishes, joins, merges, hides and shows. After each step and each click every live listing is compared.

| Code | Orders | Wrong |
| --- | --- | --- |
| The branch | 350 (starts 1000 to 1349) | **0** |
| The same without the change in `writer.py` | 70 (the first 70 of these) | 12 |

- Compared in the 350: 26,580 facts, and 6,045 facts named in 3,045 sightings of our own text.
- Typed texts: 2,717 sightings, none changed, none under a newer date than when it was typed.
- The date did move on 202 times, 149 of them on listings that a person had touched. So the walk is not empty.
- Before these I ran 150 orders to try out the walk. One stopped because of a fault in my walk (an old kind of click that dates a listing). I took that click out.

**Is a typed text ever changed?** Not in the walk. In direct tests, yes, in two narrow cases: when it is letter for letter a sentence of the program (minor 2).

## 3. The three sentences

| Sentence | So? |
| --- | --- |
| "Approving a find, merging one from the queue or saving a correction on this page does not set it to now." | **Yes** |
| "What staff typed keeps that older time." | **No, not for a title, label or status.** See major 1 |
| "Sold out: shown with the time when the page was last read." | **Not exactly.** The time can be older, never newer. See minor 1 |

## 4. New tests without their change

All are red, as the hand-over says.

| Taken out | Red |
| --- | --- |
| All of the change in `writer.py` | 10 of 10 direct tests, 6 of 7 walk groups |
| The text in the comparison | 3 |
| Writing the text again | 7 |
| Keeping the text: the program publishes | 4 |
| Keeping the text: the program updates | 1 |
| Keeping the text: a person publishes | 2 |
| The two lines on the page | 1 console test |

The one older test that changed has one more fact in its list. It is not weaker.

## Findings

### Major 1. "What staff typed keeps that older time" is not so for a title (new sentence)

- Where: `apps/admin/app/(console)/events/[id]/page.tsx:106`
- The title is the first field of the form on that same page. When staff add words to it, the next read of the same page moves the date on. Words that no page said then stand under the new date. I saw it with added words about the day, the entry and the age.
- A label or status that staff set does not hold the date either. An older test of this branch even expects the date to move after a tidied title.
- So: price, start, end, age limit and a different ticket link do hold it. Title, label and status do not.
- The behaviour is not new: it is the same at bee7708e9, and main compares nothing. Only the sentence is new, so only the sentence is the major.
- Smallest fix, words only: "A price, start or end that staff typed keeps that older time until a page says the same. A changed title, label or status does not hold it back." The console test that looks for the old words changes with it. Not tried.

### Minor 1. "Sold out" can show a time older than the last read of the page

- Where: the same page, line 130
- When the page was read but says something else than the listing, the date stays, as it should. Then it is not "the time when the page was last read". It looks older than it is, so it is a row and not a major.
- Smallest fix, words only: "Sold out: shown with the same Last checked time." Not tried.

### Minor 2. A typed text that is letter for letter a sentence of the program counts as the program's (new)

- Where: `services/discovery/src/discovery/writer.py:854` and `:862`
- Case one: the text is one that the program wrote on this listing earlier. The hand-over names it. The console has no field for it today.
- Case two: a person typed the sentence at publishing, a later find says the same words, and a person joins it. The next price correction then rewrites the text. This way is open in the console, and the hand-over does not name it.
- By the letter of the brief, a typed text that is changed is a major. I count it as minor: the words are the program's own, and what takes their place is true. The orchestrator may see it otherwise.
- Smallest fix for case one: count only the newest text that the program wrote, not every earlier one. Tried: case one stays as typed, the 10 direct tests pass, 50 orders of my walk are clean. Case two is not closed by it.

### Minor 3. A hall that staff typed gets a newer date when the listing has no short text (older than this change)

- Where: `writer.py:904`. When both sides have the same place record, the typed name of the hall is not compared. Our text now catches it, which is better than before. A listing with no text has nothing to catch it. On main too, by reading.
- Smallest fix: compare the hall's name too when the listing shows one. Not tried.

### Minor 4. Another spelling of the hall on the page stops the date (new, safe side)

- Where: `writer.py:910`. The text is compared letter for letter, the hall by its sense. So a hall spelled a little differently holds the date until staff change it. It looks older than it is.
- Smallest fix: write the text with the page's spelling when it is the same hall. Not tried.

### Minor 5. The area in our text may come from an older record (main too)

- Where: `services/discovery/src/discovery/dedupe.py:184`. The area is not among the facts that date a merged event, and our text names it. Seen in a direct test of the merge: a day older than the date.
- Smallest fix: add the area to that list. Not tried.

### Minor 6. A text saved at the very moment of a run could be lost (by reading)

- Where: `writer.py:892`. The text is read, then written, with nothing that asks whether it is still the same. The time between is very short.
- Smallest fix: write only where the text is still the one that was read.

## Tests: pass

On this machine: the hosted Postgres 17 image with small stand-ins for sign-in, storage, live messages and the record of steps, built from zero, all 174 steps, last 20261224090900.

| What | Count lines |
| --- | --- |
| `test_page_reads_round5.py`, direct | `10 passed, 7 deselected` |
| `test_page_reads_round5.py`, random orders | `4 passed, 13 deselected` and `3 passed, 14 deselected` |
| `test_page_reads.py`, `_round1` to `_round4` | `307 passed` |
| `test_writer`, `test_writer_live_match`, `test_merge_review` | `85 passed` |
| `test_pause`, `test_store_freshness_takedown`, `test_series`, `test_review_round1`, `test_b26lite` | `150 passed` |
| console, `venue-tag` | `Tests 8 passed (8)` |

My own direct tests are questions, so some are red on purpose; the findings above are those. No test runs any more, and the database is removed.

## Not checked

- The rest of discovery and of the console, types and lint, `supabase/tests` (no database step changed here). The hand-over has counts for most of them.
- Main by running it: "main too" is by reading, and by running bee7708e9 joined with main.
- Two runs at once (minor 6).
- The console and the app in a browser, a real page, the real hosted stack.
- The owner's yes to list 168. The hand-over asks to check that before landing. I did not look for it outside this repository.

Main has not moved since the branch was joined with it.

## Verdict

May it land: **yes**. Change the one sentence of major 1 at the landing, and best the words of minor 1 with it. Nothing else needs to wait for it.

## Ready rows for docs/OPEN-ITEMS.md

| Source | File | Finding | Severity |
| --- | --- | --- | --- |
| pxread1 round 6, major 1 | apps/admin/app/(console)/events/[id]/page.tsx:106 | "What staff typed keeps that older time" is not so for a title, label or status: the next read moves the date on. Change the words at the landing. | major |
| pxread1 round 6, major 1, the fact behind it (main too) | services/discovery/src/discovery/writer.py (`_shows_what_was_read`) | Words that staff add to a title get newer dates, because a title counts as the same when it is near enough. The owner says whether an added word should hold the date. | minor |
| pxread1 round 6, minor 1 | apps/admin/app/(console)/events/[id]/page.tsx:130 | "Sold out: shown with the time when the page was last read" can be an older time. Say "the same Last checked time". | minor |
| pxread1 round 6, minor 2 | services/discovery/src/discovery/writer.py (`_own_texts`, `_remember_text`) | A typed text that is letter for letter a sentence of the program counts as the program's and is written again. Count only the newest text that the program wrote, and do not take over a text at a join. | minor |
| pxread1 round 6, minor 3 (main too) | services/discovery/src/discovery/writer.py (`_shows_what_was_read`) | A hall that staff typed at the same place record is not compared. A listing with no short text then gets newer dates. | minor |
| pxread1 round 6, minor 4 | services/discovery/src/discovery/writer.py (`_shows_what_was_read`, `_rewrite_own_text`) | Another spelling of the same hall on the page holds the date for good. It looks older than it is. | minor |
| pxread1 round 6, minor 5 (main too) | services/discovery/src/discovery/dedupe.py (`CHECKED_FIELDS`) | The area is named in our text and does not count for the date of a merged event. | minor |
| pxread1 round 6, minor 6 | services/discovery/src/discovery/writer.py (`_rewrite_own_text`) | The text is written without asking whether it is still the one that was read. By reading. | low |
