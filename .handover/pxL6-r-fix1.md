# pxL6-r-fix1: hidden places and checked web addresses, the repair

Status: finished
Ran as: opus, effort medium.
Base: 717fe56ec, with origin/main joined (clashes only in STATUS.md and docs/OPEN-ITEMS.md; both sides kept) and `.review/pxL6-r-r1.md`. One database step, `20261224091100`, changed in place. No new number.

## What changed

1. **The venue's contact card (findings 1 and 12).** The card sends only the fields that the person changed. The server holds to it by itself: a phone, WhatsApp, website or Instagram that says what the page says already on a source's word is not written as the venue's. An older page that still sends all four does no harm. Under an address that guests do not see stands "Not on your page yet. Check it, then save.", with a tick "This address is right". Tick and Save confirm it; nobody types it again. The listing answer has a new field for this, `websiteOnPage`.
2. **What counts as a person's word (finding 2).** See the table below. The rule and its undo ask the same function, `private.place_rule_person`.
3. **A place that cannot be hidden (finding 3).** It is left as it is, counted as "needs a person" and named in the run's list, in the dry run too. The load goes on. An error in the step for one place is caught for that place alone; a broken connection still stops the load.
4. **The data download (finding 4).** It gives a saved plan as the plan's page does, by the same function (`shownRequest`). I looked through the other ways a saved plan goes out: the guest's card, a repeat and a copy of a plan, the album, messages, parties, notices, the weekly list and the staff pages. None gives the saved request as it is stored.
5. **Lists and undo (findings 6 and 7).** Each run and each load has a list of its own. Undo brings back the state before that run. "Already" is fine, so two runs at one time both end well. New: `--runs` prints the names of the last runs.
6. **Names (findings 8 and 10).** When the source says restaurant, bar, pub, cafe, club or hotel, the name alone hides nothing; the place is listed for a person. New words: university, college, kindergarten, nursery, day care, hostel, residences, and their Swahili words, each with a real kind of place to go that has the word in its name. Of 100 good names at most 2 are hidden; a test holds that.
7. **Ticket links (finding 9).** An event's ticket link on the same site as its place's unchecked address is not shown: event page, link-out, feeds, plans old and new, Tilly's answers and saved answers, and the "via" credit, whose name stays without the link. The link of a ticket seller of its own stays, and so does one that staff, the venue or a partner gave. On a site that many share (ticket sellers, social networks) only the place's own page there counts as its site.
8. **Staff call a hidden place "everyday" (finding 13).** It was missing from the Everyday list. It is on it now, with a test.
9. **The other writers (finding 11).** Not done: discovery, the vendor fill and our own list are three packages with their own rights in the database, so it is more than a few lines in each. The row stays, with what to do until then.

Finding 5 keeps its row; the same right on `events.ticket_url` and on a plan's settings is now named in it.

## What counts as a person's word

| Act | Counts | Why |
| --- | --- | --- |
| Staff say what kind it is | yes | It is the very question the rule asks. |
| Staff set its category or subcategory | yes | The same. |
| Staff correct any other field, or move its point on the map | yes, unless it is hidden at that moment | Somebody looked at this place and kept it. On a hidden place the page says that it is hidden, and a new phone number is no answer to that. |
| A claim that was verified | yes | The venue stands behind it. |
| The venue writes or confirms anything on its page | yes | The same. |
| Staff approve the place in the queue, with or without an edit | yes | They chose to show it. It goes along when the record is merged into another one. |
| Staff put its listing back | yes | They chose to show it. |
| A report on it ends in "restore" | yes | The same. |
| It stands in a collection, published or draft | yes | Staff chose the place itself. |
| It is an editors' pick, published or draft | yes | The same. There is no other Take by the editors. |
| Staff published it on the trending list | yes | The same. |
| The hand check says that its kind is right (the last check counts) | yes, unless it is hidden at that moment | Somebody was asked just this. |
| Staff put an event there by choosing the place | yes, unless it is hidden at that moment | They say that people go out there. |
| Staff mark its web address as its own | no | That is about the address. A school has one too. |
| Staff approve an event, hours or a closure, and the program had matched the place | no | They looked at the event, not at the place. |
| Staff change something else of an event there | no | The same. |
| A "good for" word, a deal or a booking | no | About a thing that hangs on the place. |
| Two records are merged | no, by itself | It says that they are one place. It can bring the second source that shows it. |
| A claim that waits | no | Nobody has checked it. |
| A report that was turned down | no | It may be about anything. |
| The program put it on the trending list | no | No person. |
| A member's Take, save or visit | no | Not staff and not the venue. Plans, saves and visits still name the place. |

Each act that counts has its test in `supabase/tests/pxl6r_hidden_places_test.sql`, part 4: once against the rule and once against an undo. Eight that do not count are tried there too.

## The parties test that was red once (point 9)

I ran its part of the API suite (part 3 of 3) three times, each on a fresh database, with the files in another order (seeds 4101, 7733, 90210). `parties.test.ts`, with "a new time or place tells guests", was green each time. Main's change pxred1 is in this branch now: it puts that test's own job in front of jobs that other files left waiting. That is the likely cause of the one red; this piece is not.

In two of the three runs another test was red: `pxl2-deleted-accounts`, "many accounts, in every order". It looks at every booking in the database, and the bookings it named were left there by another file that ran first (the places have another file's names). Alone it is green. It is not this piece; it has a row in docs/OPEN-ITEMS.md.

## Tests run

| What | Count lines |
| --- | --- |
| services/ingest, whole, with a database | `1346 passed in 30.44s` |
| services/discovery, whole, with a database | `2883 passed, 1 skipped, 105 warnings in 426.66s` |
| services/venue-crawl, whole, with a database | 198 passed, 0 failed (counted from the dots) |
| API, whole, in four parts, a database each | `Tests  688 passed (688)`; `Tests  657 passed, 5 expected fail (662)`; `Tests  1 failed, 829 passed, 4 expected fail (834)`; `Tests  652 passed (652)` |
| API, the red one (`venue-listing-rules`: the sample lacked the new field; added) | `Tests  22 passed (22)` |
| API, part 3 of 3, three orders | `Tests  1 failed, 886 passed (887)`; `Tests  1 failed, 886 passed (887)`; `Tests  887 passed (887)`: see above |
| API, the Ask module | `Tests  214 passed (214)` |
| API, 11 files of places, plans, venue, privacy, link-outs, trending, again after the last change of the step | `Tests  164 passed (164)` |
| Main's API and its tests on the new database step, 9 files | `Tests  126 passed (126)` |
| SQL, supabase/tests | 88 files, 6455 ok, 0 not ok |
| SQL, packages/ranking | `total 299 checks, 0 failed, 0 files with problems` |
| Website, whole | `Tests  4216 passed (4216)` |
| Phone, whole | `Tests  3563 passed, 2 skipped (3565)` |
| Admin | `382 passed (382)`, `59 passed (59)`, `100 passed (100)`; with the database `349 passed (349)` |
| services/agents, whole, with the cost map | `Tests  3003 passed (3003)` |
| tests/unit | `Tests  172 passed (172)` |
| Types, API and website | no error |
| Lint, API and the venue pages | no error |
| Lint, ingest | 1 error (a long line in tests/test_wikiviews_db.py:193), the same on main |

**Each new test is red without its change.** Tried on the code and the step of before: venue listing 6 red, ticket links 3 red, Ask label 1 red, the download 1 red with only that line taken back, the contact card 8 of 9 red (the ninth says when no line is shown). SQL: 16 of the acts red, then the file stops, because the old step has no column for what a run changed.

**Older tests that I changed.** Two lists of functions that everybody may call hold the two new ones. In the SQL test of the hidden places, one place loses the address its venue typed before it is hidden, because a venue's word now keeps it shown. In the ingest test "a source that changes its word" the kind is a theatre and not a restaurant, because of finding 8. Two samples of the listing hold the new field. None is weaker.

**My own mistakes on the way.** The first run of the API in four parts shared one counter of test phones and showed about 45 reds; it was stopped and run again with a counter each. The first version of `place_rule_person` read the whole log for each place, so a dry run over 20,000 places took more than 50 s. It uses the index now.

## The database step

It is changed in place. Put in on 20,000 places: 0.04 s. It holds off writing to `places` for that moment, not reading. Three small indexes are new; they hold off writing to the log and two staff tables while they are made. Safe to run again.

20,000 made-up places, 5,000 to hide, 20,000 rows in the log:

| Run | Time |
| --- | --- |
| Dry run | 1.5 s, wrote nothing |
| Real run (the last 3,530 of them, after a stop) | 21 s |
| Dry run again | 1.5 s, 0 to do |
| Undo of all 5,000 | 25 s; all kinds and counts as before |

## Done when

| Point | State |
| --- | --- |
| 1. The venue's card and its server | done |
| 2. A person's word, in the rule and the undo; the table; a test for each | done |
| 3. A place that cannot be hidden | done |
| 4. The download, and the other ways out | done |
| 5. A list for each run; "already" is fine | done |
| 6. Clear kinds and new words; at most 2 of 100 | done |
| 7. Ticket links | done |
| 8. Finding 11 | a row. Finding 13: done. Finding 5: its row stays |
| 9. The parties test | done: three green runs, not this piece |
| Counts and table here, pushed, no test runs | done |

## Known limits

- The About card and the notes card of the venue still send every field they have. They hold no web address. Row.
- An address that a venue's card stored before this release counts as the venue's word. Row.
- The booking link of a thing to do is not held to the rule. Row, the owner's choice.
- Two addresses count as one site when one host is the other or a part of it. A venue whose tickets are on another host of its own is not seen; its link stays shown.
- The list of sites that many share is written in the step (`private.web_same_site`). A new ticket seller that is not in it, and that a place gives as its own web address, has its links held back until somebody checks that address.
- "Needs a person" is a list that the command prints. Admin has no page for it; the row about admin lists covers it.
- Nothing was run on a server. All data is made up.

## What is left

Order of release: the database step, then the API, then the website. The new website also works with the older API, and the older website with the new API. After the step somebody runs `going_out --dry-run`, looks through the names, then runs it.
