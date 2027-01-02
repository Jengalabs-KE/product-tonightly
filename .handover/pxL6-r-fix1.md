# pxL6-r-fix1: hidden places and checked web addresses, the repair

Status: started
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
