# Review pxread1, round 2 of 2, the last: the repair of round 1

Reviewed commit: f107f5651 (the branch of pxread1-fix1), against `origin/main` 467162255 and against dcf734c35
Blockers: 0
Majors: 5 (none new with this work: all five are on main too)
Minors: 5, and 5 low

Report only, nothing fixed on the branch. Made-up pages only. No source job switched on, nothing sent, no partner page read. "Tried" means that I made the fix in a scratch copy and ran the tests there. Round 1's major 4 is a piece of its own (pxvia1) and is not counted.

**In short.** The repair does what round 1 asked. Its majors 1, 2, 3 and 5 and its six minors are closed. Our kept copy of a page never gets a newer date than the read it came from, and no page was read twice in the hour. But the date can still go wrong later on the way to the screen. I found five such ways. In each, a person can see an old price or time with a new "checked". All five are on main today, and this branch makes none of them worse. The fixes are small and tried. One new sentence says that this is closed. It is not, so it must change when this lands.

## Majors

### 1. A re-check gives a new date to facts it did not read

- Where: `services/discovery/src/discovery/freshness.py:286`. The same shape for places is in `toprecheck.py:127` (by reading only).
- Trigger: the page changes its price or time between the nightly read and a re-check. The re-check looks only at the status (sold out, cancelled, moved). It leaves price and time as they are and moves "last checked".
- Seen: read at 13:00 with price 1000 and start 19:00. Re-check at 18:00, when the page says 2500 and 21:00. The event still says 1000 and 19:00, checked at 18:00.
- Smallest fix: move the date only when the page is the same as the one the kept facts came from (its content hash). Otherwise only the status gets the new time (`checked_at` is there for it).
- Tried: yes. The probe passes and all of discovery passes on Postgres. Two things to take care of. With no kept hash the tried fix still moves the date. And the extra weekend check and the "stale" mark use the same date to decide what is due, so an event whose page changed would be asked again each hour on those afternoons (by reading). They need the time of the last look instead.
- Main too: yes, run there.

### 2. A listing that a person approved or staff edited keeps its old facts and gets a new date every night

- Where: `services/discovery/src/discovery/writer.py:872`
- Trigger: a person approved the listing, or staff changed it. From then on the nightly job writes only the status and the date, not the price or the time. A paused source takes the same path (by reading).
- Seen on Postgres, both ways: the source says 2500, the listing stays at 1500, and "last checked" moves from 3 to 5 December. A listing that nobody touched renews both, as it should.
- Smallest fix: move the date only when the listing's price and start equal what was read tonight. Tried: yes, both probes pass, no other test goes red.
- Main too: yes, run there.

### 3. Joining a listing that exists gives its old facts a new date

- Where: `services/discovery/src/discovery/writer.py:792`
- Trigger: discovery finds an event that is in the app already. It joins the two and moves the date, but leaves the listing's price and time as they were. It happens once, at the join.
- Seen on Postgres: a price from five days earlier gets the date of tonight.
- Smallest fix: the same condition as in 2. Tried: yes.
- Main too: yes, run there.

### 4. When an address starts to forward to another page, the old page's facts can be confirmed as today's

- Where: `services/discovery/src/discovery/fetch.py:382` with `pages.py:423-444`
- Trigger: an address forwards to page B on the first night and to page C on the next. The question "changed since B's date?" goes on to C. If C is older than that, it answers "not changed", and B's facts get today's date. Rare: it needs a moved forward and an older page behind it.
- Seen: yes.
- Smallest fix: do not send that question past a forward. One line. The cost is a full read of a forwarded page. Tried: yes, no other test goes red.
- Main too: yes, run there.

### 5. Tilly puts facts of two pages together and shows the first page's time

- Where: `services/agents/src/finder/router.ts:1226` with `addFind` (from line 1627)
- Trigger: two pages tell of one event. The first is read now and has no price. The second is in her memory (up to 12 hours) and has one.
- Seen: a price read six hours earlier, shown as "checked just now". The list of sources under the option does carry both times.
- Smallest fix: show the oldest time of the pages used. One line. Tried: yes, all of `services/agents` passes.
- Main too: yes, run there.

## Minors

1. **A sentence that is not true yet.** `ops/messages/partner-feeds/README.md:45` lists '"Last checked" is true' under "Closed in the code". `services/discovery/README.md:485` says that it "is the time when the page gave these facts". Majors 1 to 5 are the exceptions. No letter makes this promise to a partner. Fix, words only: "Kept facts carry their own time of reading, and an error page does not count as checked. Five ways are still open: see `docs/OPEN-ITEMS.md`." New.
2. **Two lines are out of date once this meets main.** Row 5 of "Before any letter is sent", and the row "pxread1 hand-over" in `docs/OPEN-ITEMS.md`, say that the discovery role lacks a right. Main gave it today (467162255). Fix: take both out at the landing. New.
3. **"Last seen" moves on also when nothing was read.** `services/discovery/src/discovery/writer.py:985`, also 792, 874, 890 and 896. It is set to now, also when the facts came from the kept copy. For a place that was never checked, a plan card says "checked" with this day. By reading, not run, not tried. Main too. List 2 does not name it.
4. **Page text can wait in the database.** `services/discovery/src/discovery/extract.py:584`. A page that waits for a model reading is stored as text, without phone numbers and emails, until it is read or runs out. The text can hold a description. Nothing is queued today, because no such reader is switched on. Settle it before one is. By reading. Main too.
5. **A merged event can show an older line-up under a newer date.** `services/discovery/src/discovery/dedupe.py:184`. The date looks at start, end, venue, price, ticket link, hours and phone. It leaves out title, address, performers and age limit. By reading. Main has no such rule at all, so this is better than main.

Low:
- List 1 leaves out one reader: the job that counts public Instagram trends (`services/discovery/src/discovery/trends/client.py`). It reads no partner page. It loads the opt-outs at its start and does not keep the hourly limit. Name it in the list.
- List 2 leaves out the console: joining two events there sets "last checked" to now on the one that stays (`supabase/migrations/20261202170000_b21_01_admin_actions.sql:494`), though nobody looked at a page. By reading. Main too.
- A site whose `robots.txt` forwards to one of our pages gets that page asked for without a count. Met by accident in my own made-up site. Very rare.
- In `services/agents/test/page-reads.test.ts`, "the finder" keys its made-up answer `extract:` where the code asks for `finder.extract:`. So that reading always fails in the test. What it asserts still holds.
- The commit's own test for a merged event covers the price. It has no case for a line-up (minor 5).

## The six points

**1. Round 1's findings, by their triggers.**

| Round 1 | Now |
| --- | --- |
| Major 1, another job's read dates our kept facts | Closed. See point 3 |
| Major 2, two readers do not share the limit | Closed. Listings, Meetup and the venue crawl share it. A run with no shared database does not start |
| Major 3, a feed's text is stored | Closed for iCal, RSS and partner feeds. Old text goes at the next run |
| Major 5, a server error counts as checked | Closed. Only 404 and 410 are answers |
| Minors 1 to 6 | Closed. The new tests for them are red on the old code |

**2. Are the two lists whole?** Nearly. List 1 lacks the Instagram trends job, which reads no partner page. The other calls I found go to our own servers or to an official programme interface. List 2 lacks "last seen" (minor 3) and the console (low).

**3. Is a date ever newer than the facts?**
- For the kept copy of a page: no. I ran 3,557 random orders of our read, another job's read, a forward, a failure, a changed page and a copy kept for hours in a long run. They gave 6,318 dated facts. None was dated wrong, and no page was asked for twice in the hour. The same check on the code of round 1 finds 217 wrong dates in 777, so it can see the fault.
- After the kept copy: yes, in the five ways above.

**4. What is stored?** Of a page: facts and links after the privacy rules. Of a feed, an iCal or an RSS: facts and links, no text. The event's short description is written by us, not copied. No poster. A place's own business phone number is kept as a fact, and the letters README names it for the owner to decide. The one place for page text is minor 4.

**5. The letters and their README.**

| Sentence | Kept by the code? |
| --- | --- |
| Beta for 300 people on 1 March | A plan, not code |
| A feed as JSON, CSV or iCal | Yes. The mall's monthly email is on the list of open promises |
| Read nightly, again up to once an hour | Yes, for every reader of partner pages |
| "We do not read your site" (letter 04) | Yes: it is on the never-read list |
| The facts asked for | More is kept. On the open list |
| "via" the partner, with a link | Not yet. On the open list (pxvia1) |
| Click totals | Not per partner yet. On the open list |
| Facts and links only, never descriptions or posters | Yes today. Minor 4 before a model reading is switched on |
| Hidden within 24 hours | The path is there. Not tested here |
| "We will not write again" | A rule for the sender |
| README: the hours of the re-check | Yes, as in `next_check_at` and `weekend_prewarm_due` |
| README: one limit for every read | Yes |
| README: a no counts at once, a refusal rests the site for all | Yes |
| README: '"Last checked" is true' | **No** (minor 1, majors 1 to 5) |
| README: the nightly read cannot run | Out of date with main (minor 2) |

So every promise in a letter that the code does not keep is on the list "Before any letter is sent".

**6. The tests.** New tests are red on the code of round 1: discovery 64 of 75, listings 7, Meetup 4, venue crawl 24, Tilly 10. The 11 green ones in discovery hold rules that were kept before. Some of the red ones are red only because a function is new. I did not run the new API tests on the old code. No older test is weaker. Three changed what they expect, and each follows a decision of round 1: a feed is read in full each night, `--force` does not pass the hourly limit, and a venue crawl needs the shared database. The others only got a later clock or a narrower question.

## Tests: pass

On this machine, with made-up pages. The databases were thrown away afterwards.

| What | Count |
| --- | --- |
| discovery whole, SQLite, four parts | 1087 passed, 62 skipped; 361 passed, 76 skipped; 664 passed, 12 skipped; 465 passed, 16 skipped = 2577 passed |
| discovery whole, Postgres, four parts | 1149 passed; 437 passed; 675 passed, 1 skipped; 481 passed = 2742 passed |
| the same, merged with main 467162255 and its new database step | 1149 passed; 437 passed; 675 passed, 1 skipped; 481 passed = 2742 passed |
| `services/agents` whole | 62 files, 2971 passed |
| API Ask module whole | 21 files, 200 passed |
| listings; Meetup; venue events; allevents; venue crawl | 74 passed; 81 passed, 1 skipped; 50 passed; 37 passed; 179 passed, 18 skipped |
| my probes for the five majors, on this branch | all red, as described |
| my probes on main | all red too |
| with the five fixes tried: discovery on Postgres | 1149; 437; 681 passed, 1 skipped (my 6 discovery probes with it); 481. No failure |
| with the fix of major 5 tried: `services/agents` | 63 files, 2972 passed (my probe with it) |

Two runs were red for reasons of my own set-up, and both were clean when run again. My first database lacked a right on the extensions (19 failed). Later, a mark that my run of the old code had left in one database made 2 tests fail.

The branch merges into main 467162255 with no conflict.

## Not checked

- Any real page, and any job against a real site.
- The 18 database tests of the venue crawl, and the API outside the Ask module.
- Types and lint.
- `toprecheck.py` (major 1), a paused source (major 2) and minors 3 to 5: by reading only.
- The new API tests on the old code.
- The path from a partner's reply to a hidden event.
- The screens themselves: I looked at the date they are given, not at the picture.

## Verdict

May it land: **yes**. It closes what round 1 found, brings no new fault of its own beyond two sentences, and is better than main in every order that I tried. The five majors are on main today, so holding this back would not help anyone.

At the landing: change the sentence of minor 1, take out the two lines of minor 2, and add the rows below. Mend majors 1 to 5 in the next piece, **before a source job is switched on**. After pxvia1, as planned. No letter goes out before the README's list is closed.

## Ready rows for docs/OPEN-ITEMS.md

Take out the row "pxread1 hand-over" (the right of the discovery role): main has it.

| Source | File | Finding | Severity |
| --- | --- | --- | --- |
| pxread1 round 2, #1 | services/discovery/src/discovery/freshness.py:286; toprecheck.py:127 | A re-check reads only the status but gives the old price and time a new "last checked". Fix tried: move the date only when the page is the one the facts came from. The weekend check and the "stale" mark then need the time of the last look. Before a source job is switched on. | major |
| pxread1 round 2, #2 | services/discovery/src/discovery/writer.py:872 | A listing that a person approved or staff edited keeps its old price and time and gets a new date each night. Fix tried: move the date only when price and start equal tonight's. Before a source job is switched on. | major |
| pxread1 round 2, #3 | services/discovery/src/discovery/writer.py:792 | Joining a listing that exists gives its old facts tonight's date. Fix tried: the same condition. Before a source job is switched on. | major |
| pxread1 round 2, #4 | services/discovery/src/discovery/fetch.py:382 | When an address starts to forward to another page, "not changed" from the new page confirms the old page's facts. Fix tried: do not send "changed since?" past a forward. | major |
| pxread1 round 2, #5 | services/agents/src/finder/router.ts:1226 | An option made of two pages shows the first page's time, though its price may come from the older page. Fix tried: show the oldest time. | major |
| pxread1 round 2, minor 3 | services/discovery/src/discovery/writer.py:985 (also 792, 874, 890, 896) | "Last seen" moves on when nothing was read, and a plan card can say "checked" with that day. | minor |
| pxread1 round 2, minor 4 | services/discovery/src/discovery/extract.py:584 | A page that waits for a model reading is stored as text, which can hold a description. Settle it before such a reader is switched on. | minor |
| pxread1 round 2, minor 5 | services/discovery/src/discovery/dedupe.py:184 | The date of a merged event does not look at title, address, performers and age limit. | minor |
| pxread1 round 2, low | supabase/migrations/20261202170000_b21_01_admin_actions.sql:494 | Joining two events in the console sets "last checked" to now, though nobody looked at a page. | low |
