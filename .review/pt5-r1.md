# Review of pt5, round 1

Round: 1
Findings: 7
Blockers: 0
Majors: 1
Minors: 3
Lows: 3
Tests: fail (8 WhatsApp tests, and the same 8 fail on `main` without pt5; everything else passes)
Verdict: fix needed

Reviewed: `claude/feedback-button-screen-tracking-rlw2tu` at `576328711`, merged locally with `main` at `c9c28b49e` (`c9c28b49e65db65be3dad990d7d316f97d0535c3`). No conflict. The merge was not pushed.
Database step: `20261224000200_pt5_01_feedback.sql`.

1. [major] packages/contracts/src/feedback.ts:47 A picture can be added on screens that show another person's number or home address. `FEEDBACK_NO_PICTURE` is meant for screens "about messages, contacts or where someone is", but it leaves out `plan/bill_split` and `party`. The bill split shows the payer's M-Pesa number, friends' names and who owes what (`apps/web/app/(consumer)/night/_night/SquareUpView.tsx:294`, `apps/mobile/src/features/night/screens/SquareUp.tsx:667`). The party screen shows the host's private address and the party link (`apps/mobile/src/features/party/screens/Party.tsx:127`). Tried on a real database: the API takes and stores a picture from both (201). When the payer then deletes their account, the picture stays, because deletion covers only the sender's own rows. So a person who never agreed can have their number kept for up to 3 years, and staff see it on the weekly page. The hint asks people not to send such a picture, but the form still offers it. Smallest fix: add `plan/bill_split` and `party` to the list, and to the two tests that name it (web and API). Safer: turn it into a short list of screens that MAY have a picture (Today, Explore, Search, Trending, a place, events, an event, a thing to do), so a new screen starts with none. Activity, Me, Settings, Booking, Voting and It's on also take a picture today and can show people's names.
2. [minor] apps/api/src/modules/feedback/routes.ts:35 A plan link is removed only when it starts with `https://`, `http://` or `www.`. Without that start (`plansy.example/p/AbC123xyz`), with the app's own `plansy://` start, or typed straight after a word, it is kept whole, code included. The comment there says a plan link is a key to that plan, and the notes in the summary file say links are taken out. Numbers written with slashes or long dashes (`0712/345/678`) also stay. Smallest fix: also take out any `name.ending/path`, and any `word://`; allow `/` and the long dashes between digits. Add these cases to the test.
3. [minor] packages/contracts/src/feedback.ts:70 The form says what is added, but not who reads it, how long it is kept or that deleting the account removes it. "The Plansy team reads every one" shows only after sending. The tester notice `T-NOTICE-1` (docs/legal/19-tester-privacy-check.md) covers "anything else you type" but not pictures, and its row 25 says a report's note stays after deletion, which is not true of feedback. The builder named the notice as open. Smallest fix: one line on the form before Send, a line in `T-NOTICE-1` (both languages) and a row in the table, before the first real tester. The words are for Nilay and the advocate.
4. [minor] supabase/migrations/20261224000200_pt5_01_feedback.sql The number `20261224000200` is also used by `20261224000200_idecide_suggest_01_words.sql` on `oracle/idecide-suggest` and `claude/idecide-phone-redaction-hw1s13`. It is free on `main`. The migration list holds one row for each number, so two files with this number cannot both be applied. `claude/idecide-suggest-fix1-dzdc6w` has already moved to `000500`. Whoever lands second must renumber; check again at the merge.
5. [low] apps/api/src/modules/feedback/routes.ts:36 The number rule also takes out dates written as `2026-12-23` or `24.12.2026`, and `KES 1 500 000`. The comment above it says dates and prices stay. Nothing private leaks; the team loses the day a tester names. Smallest fix: leave out those two date shapes, or correct the comment.
6. [low] apps/api/src/modules/weekly/read.ts:63 The week is read with every picture (up to 3,000 rows of up to 200 KB each), then all but the first 100 are dropped. Making the file reads them too, though the file has none. Harmless with 20 testers. Smallest fix: ask the database for the first 100 pictures only, and only whether there is one for the file.
7. [low] apps/admin/README.md:98 Still says the weekly summary is "Counts only" and that no message leaves the database, and that pt5's place is empty. It now holds testers' words and pictures. Smallest fix: one sentence.

## The three questions in the brief

- **Nothing personal without consent: no, because of finding 1.** The rest holds. Nothing is sent until the person taps Send. No contacts, position or account ID is in the form. A picture is added only by choice, is shown first, and loses its camera and place data on the phone or browser and again on the server.
- **No typed words or names in tracking: yes.** pt5 adds no tracking event. The screen is a name from a fixed list, sent only with the feedback, never the address or an ID. Tests walk every page on web and phone. The words are not written to the log.
- **Deletion covers what is stored: yes for the sender.** After `private.delete_account` I searched all 246 tables for the words: none left. The person's data copy includes their feedback. During the 7 days before deletion it is already off the weekly page. It does not cover other people shown in a picture (finding 1).

## Checked, no gap

- Not a tester: no button on web or phone, and the API refuses (403). A cancelled code is refused (401).
- Limits: the same words once in 10 minutes, 5 in 10 minutes, 20 a day.
- The moderation page, its counts and the reporter's trust score all skip feedback. A report about a listing cannot get the new status.
- The migration ran twice more on the same database with no error.
- The weekly page and file show words as plain text, with no name, ID or time of day.

## Tests run on the merged copy

| What | Result |
| --- | --- |
| API, all 143 files, in three parts on three databases | 48 + 48 + 47 files passed; 580 + 601 + 658 = 1,839 tests passed, 10 "expected fail" as marked in the repo |
| API modules: takes, ask, seen, advisory, consents, editorial, freshness | 34 files passed, 376 tests passed |
| API module: WhatsApp | **3 files passed, 5 failed; 65 tests passed, 8 failed** |
| Database (pgTAP), all | `Files=68, Tests=5543`, `Result: PASS` |
| Contracts | 25 files, 346 tests passed |
| Admin, unit | 16 files, 127 tests passed |
| Admin, database | 8 files, 154 tests passed |
| Web | 153 files, 2,391 tests passed (second full run) |
| Mobile | 129 files, 2,057 tests passed, 2 skipped |
| Type check: contracts, API, admin, web, mobile | no errors |
| Lint: the same five | no errors |
| Web first-screen check | 63 pages, all under 300 KB. Plan page 296.6 KB (`main` alone 296.4). Biggest `/me` 299.2 KB (`main` alone 299.0) |

- **WhatsApp:** not caused by pt5. On `main` at `c9c28b49e` with its own database and no pt5, the same 8 tests fail, and one more in `consent-race.test.ts` (9 failed, 64 passed). pt5 changes no WhatsApp file. I did not find the cause. The tests set their clock to 12:00 Nairobi and I ran them after that, so the time of day is worth checking first. `main` needs its own fix.
- **Web:** the first full run, on a busy machine, had 1 failure of 2,391: `src/consumer/test/pf27fix.test.tsx`, "a refused refresh clears kept plans". It waits a short fixed time and uses no pt5 code. It then passed three times alone and in the second full run.
- **Page size:** pt5 adds 0.2 KB. `/me` has 0.8 KB left, so the next change to it may go over.
- The builder saw one phone test fail once and did not keep its name. No phone test failed here (one full run).

## Not checked

- A real phone, and a signed-in visit in a browser. The builder did a browser visit on the web.
- `main` moved to `84f17144a` during the review (5 commits: data sources, the booking helper, words checks). They share no file with pt5, add no migration, and the merge is still clean. The tests above are on `c9c28b49e`.
