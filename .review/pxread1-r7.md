# Review pxread1, round 7: two sentences on the console's page of an event

Reviewed commit: f4a12fd7a (the branch of pxread1-fix6), against 3cefcce68
Blockers: 0
Majors: 1 (an older sentence, on main too; this branch does not make it worse)
Minors: 2

Report only, nothing fixed. Made-up pages and people only, a throw-away database, now removed.

**In short.** The two new sentences hold in every kind of listing that I tried, apart from narrow cases where the date looks older than it is. Beside them stands an older sentence that is not so: a page that staff cancel does not go after 7 days.

## 1. Only words, their tests and notes changed: yes

Five files: the page (two sentences), its test, `docs/OPEN-ITEMS.md` (6 rows), the hand-over and the copied report. No step of the program, no database step, no package.

## 2. Is each sentence so?

Tried with the real nightly job and the console's own save, on three kinds of listing: made by the job, published by a person, and somebody else's that we joined. First read on day 0, staff save on day 1, then the page is read each day. All three gave the same answer unless it says so.

| What staff set | Right after the save | Next reads, page says the old | Page says the same |
| --- | --- | --- | --- |
| Price | Stays | Stays | Moves on |
| Free entry (price 0) | Stays | Stays | Moves on |
| Currency (no field on the page) | Stays | Stays | Moves on |
| Start | Stays | Stays | Moves on, or stays: minor 1 |
| End | Stays | Stays | Moves on |
| Age limit (no field on the page) | Stays | Stays | Moves on |
| Ticket link, another one | Stays | Stays | Not tried |
| Title, words added (also many) | Stays | **Moves on** | |
| Title, a word left out | Stays | **Moves on** | |
| Title, another one | Stays | Stays | Not tried |
| Label: found, unconfirmed, verified | Stays | **Moves on** | |
| Status: sold out, cancelled, postponed, moved, expected | Stays | **Moves on** | |

| Sentence | So? |
| --- | --- |
| "Last checked is the time when the facts shown here were read." | Yes, with the exceptions that the next sentences name |
| "Approving a find, merging one from the queue or saving a correction on this page does not set it to now." | Yes. Merging a duplicate on this page does not either |
| "A price, start or end that staff typed keeps that older time until a page says the same." | Yes. In two cases it stays longer: minor 1 |
| "A changed label or status does not hold it back." | Yes, all 8 values |
| "A changed title holds it back only when it is really different: words just added or just left out do not." | Yes for usual titles. Narrow cases: minor 2 |
| "Sold out: shown with the same Last checked time." | Yes, set by the page or by staff, also beside a typed price. By reading, the web and the phone show that same time |
| "Cancelled: hidden from feeds, page kept 7 days, and it needs a reason." | **No for the 7 days**: major 1. The rest is so, by reading |

## 3. The test is red with the old words: yes

`venue-tag` with the old page: `Tests 1 failed | 7 passed (8)`, and the red one is the changed test. It looks for all four new sentences.

## Findings

### Major 1. "Page kept 7 days" is not so when staff cancel (older, on main too)

- Where: `apps/admin/app/(console)/events/[id]/page.tsx:130`
- Trigger: set the status to cancelled on this page. 17 days later, after the event itself, the page is still there, in all three kinds of listing. Only when the event's own page says cancelled, and the job made the listing, does it go: seen on day 8.
- Why it counts: the sentence stands right above the button that staff use. The brief calls any sentence on the page that is not so a major. No harm is done to a date, and this branch did not write it.
- Smallest fix, words only: "Cancelled: hidden from feeds, and it needs a reason." Not tried. Whether a page that staff cancel should go after 7 days, as `docs/product/16` says, is for the owner.

### Minor 1. A typed start or price can keep the older time though a page says the same (safe side)

- Where: the same page, line 106
- Trigger one: staff move the start only. The save moves the end along with it. When the page then says the new start with its old end, the date stays, because of the end that nobody typed. If the page moves its end too, or has none, the date moves on.
- Trigger two: an event of two pages. The second page says the typed price, the first does not yet: the date stays until the first says it too.
- It looks older than it is, never newer.
- Smallest fix, words only: "... keeps that older time at least until a page says the same." Not tried.

### Minor 2. "Really different" is not exact for some titles

- Where: the same page, line 106; the rule is `similarity` in `services/discovery/src/discovery/dedupe.py:40`
- Another day or age in the title counts as near enough, and the date moves on: "5 December" to "12 December", "over 18" to "over 21". The sentence does not say so. It is the same fact as the row "words that staff add to a title".
- A small repair of a very short title holds the date: "RnB Nite" to "RnB Night". Safe side.
- A title with no Latin letters or digits is never near enough. Added words hold the date, and on a listing that a person published it stays even when only the label or the status changed. Safe side.
- Smallest fix, words only: "A changed title may hold it back too, when it is no longer near enough to the one that was read. Words added or left out, or another number in it, mostly do not." Not tried.

## Tests: pass

On this machine, the hosted Postgres 17 image with small stand-ins, built from zero, all 174 steps, last 20261224090900.

| What | Count lines |
| --- | --- |
| console: `venue-tag`, `walk14-last`, `walk14-pages` | `Test Files 3 passed (3)`, `Tests 38 passed (38)` |
| console: `venue-tag` with the old page | `Tests 1 failed \| 7 passed (8)`, as it should |
| console: lint of the two changed files | no error |
| discovery: `test_page_reads_round3`, `_round4`, `_round5`, without the random orders | `75 passed, 9 deselected` |

My own tries are questions and print what they see; they are not in the repository. A few stopped on faults of my own (a wrong name of a database function, which I then tried again, and a made-up title that the job did not join). No test runs any more.

## Not checked

- Everything that round 6 covers: the random orders, the rest of discovery and the console, two runs at once.
- Types, `supabase/tests`, a browser, a real page, the real hosted stack.
- A title in another script on a joined listing. The age limit when a page writes it as "18+" in its age range: the job reads no age from that, so the date stays.
- The owner's yes to list 168, which an earlier hand-over asks to check before landing.

## Verdict

May it land: **yes**. Both new sentences are better than the old ones, and nothing in the program changed. Take "page kept 7 days" out at the landing, or keep the row below.

## Ready rows for docs/OPEN-ITEMS.md

New in this round:

| Source | File | Finding | Severity |
| --- | --- | --- | --- |
| pxread1 round 7, major 1 (main too) | apps/admin/app/(console)/events/[id]/page.tsx:130 | "Page kept 7 days" is not so when staff cancel: the page stays. Take the words out. The owner says whether such a page should go after 7 days. | major |
| pxread1 round 7, minor 1 | apps/admin/app/(console)/events/[id]/page.tsx:106 | A typed start keeps the older time though the page says the same, when the save moved the end along; a typed price too, when only the second of two pages says it. Say "at least until". | minor |
| pxread1 round 7, minor 2 | apps/admin/app/(console)/events/[id]/page.tsx:106; services/discovery/src/discovery/dedupe.py (`similarity`) | Another day or age in a title does not hold the date. A small repair of a very short title does, and so does any title with no Latin letters or digits. | minor |

Of round 6, still standing. The branch has these six in `docs/OPEN-ITEMS.md` already, so they need no second copy. Its major 1 (the words) and its minor 1 are closed.

| Source | File | Finding | Severity |
| --- | --- | --- | --- |
| pxread1 round 6, major 1, the fact behind it (main too) | services/discovery/src/discovery/writer.py (`_shows_what_was_read`) | Words that staff add to a title get newer dates, because a title counts as the same when it is near enough. The owner says whether an added word should hold the date. | minor |
| pxread1 round 6, minor 2 | services/discovery/src/discovery/writer.py (`_own_texts`, `_remember_text`) | A typed text that is letter for letter a sentence of the program counts as the program's and is written again. Count only the newest text that the program wrote, and do not take over a text at a join. | minor |
| pxread1 round 6, minor 3 (main too) | services/discovery/src/discovery/writer.py (`_shows_what_was_read`) | A hall that staff typed at the same place record is not compared. A listing with no short text then gets newer dates. | minor |
| pxread1 round 6, minor 4 | services/discovery/src/discovery/writer.py (`_shows_what_was_read`, `_rewrite_own_text`) | Another spelling of the same hall on the page holds the date for good. It looks older than it is. | minor |
| pxread1 round 6, minor 5 (main too) | services/discovery/src/discovery/dedupe.py (`CHECKED_FIELDS`) | The area is named in our text and does not count for the date of a merged event. | minor |
| pxread1 round 6, minor 6 | services/discovery/src/discovery/writer.py (`_rewrite_own_text`) | The text is written without asking whether it is still the one that was read. By reading. | low |
