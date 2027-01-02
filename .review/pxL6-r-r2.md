# pxL6-r, independent check, round 2 of 2

Reviewed commit: 7fc0bfc25 (branch `claude/pxl6-r-fix1-vl47jt`), against 717fe56ec and origin/main (b3304e3ec; the branch has main up to af1be4f4c)
Round: 2
Blockers: 0
Majors: 2
Minors: 9

Report only. Nothing was fixed. All data was made up, in local throwaway databases. File and line numbers are those of 7fc0bfc25. This repository is public, so each trigger is told in general words.

"Tried" means that I made it happen. "By reading" means that I did not.

## Blockers:

None.

## Majors:

**1. [major] An event's ticket link still gives the unchecked address when the place's stored address has no "https://" in front.**
- Where: `supabase/migrations/20261224091100_pxl6r_01_hidden_places_and_checked_web_addresses.sql:121` (`private.web_same_site`), asked at `:138` (`private.event_link_may_show`).
- Trigger: one of our sources often writes a web address without "https://", and its loader keeps it so. The step then finds no host in it and answers "another site".
- Seen: through the real loader, two places that differ only in this. Both pages show no address. The event of the first gives the ticket link on that same site, on the event page and as a link-out. The event of the second holds it back.
- Smallest fix: make the "https://" optional for the place's address in that function. Add a test with an address without it.
- Tried: yes. Main too, but the repair says in its own words that such a link is not shown (finding 9), and round 1 called it major if the rule covers ticket links.

**2. [major] The rule on names hides more good places than the limit allows.**
- Where: `services/ingest/tonightly_ingest/going_out.py:91` (`CLEAR_KIND`) and the word lists below it.
- Trigger: a place whose name has a school or home word, and whose source gives a clear kind that is not one of the six on the list. Examples: a concert hall, theatre, cinema, food court, brewery, museum, gallery, bowling hall or spa.
- Seen: **6 of 100 good names were hidden. The limit is 2.** One of the six had a kind in my list (a music venue) and five had none. With a likely kind filled in for those five, between 2 and 5 of the 100 are hidden, depending on the kind. I also tried one name with "Court" under 32 kinds. It was hidden under 29 of them, among them theatre, cinema, museum, brewery and spa.
- My list is harder than an average one: more than half of the 100 names have a school, home or history word on purpose. I had also read the new words in the hand-over before I wrote it, but not the rule.
- Smallest fix: send a place to a person whenever its source gives a kind that is plainly a place to go. Only vague kinds, such as "event venue" or "historic site", stay with the rule. Add "food hall", "taproom", "speakeasy" and "live" to the words that say a place to go.
- Tried: yes. New. Nothing is lost: the dry run names these places, and an undo brings them back. But each load hides new ones by itself.

## Minors:

**3. [minor] Of two loads at the same time, one can fail because of the rule.**
- Where: `going_out.py:497` and `:524`, called in each loader's own transaction (`:563`).
- Trigger: two loads over the same area hold different places, and both want to hide all of them. The database stops one (a deadlock), and that load is rolled back.
- Seen: 2 of 2 tries, with the timing forced. Main's loader did not fail in the same test. Running the load again works. The weekly job runs its sources one after the other, so this needs a second load by hand.
- Smallest fix: one lock for the rule at the start of `after_load`, or skip places that another run holds.
- Tried: yes. New.

**4. [minor] Undoing the older of two runs first can leave a place hidden when both are undone.**
- Where: the migration, `:427` (`private.place_rule_undo`).
- Trigger: run 1 hides a place, run 2 shows it again. Somebody undoes run 1, then run 2.
- Seen: the place is hidden at the end. Newest first, the order of `--runs`, gives back exactly the state before each run.
- Smallest fix: when the run that had hidden the place is undone itself, do not hide it again. Until then: undo the newest first, or use `--show`.
- Tried: yes, all six orders of three runs. Two of them end hidden. New.

**5. [minor] The venue is told that its address is on the page when it is not.**
- Where: `apps/api/src/modules/venue/rules.ts:262` (`sameForm`); `apps/web/app/(venue)/_components/listing/DetailsCards.tsx:46`.
- Trigger: the venue types the same address again, with another last slash or other capitals.
- Seen: the line and the tick go away, the server writes nothing, and the card says "Saved. It's live on your page now." Guests see no address. After a reload the line is back.
- Smallest fix: when the venue sends an address itself and nobody has checked the stored one, take it as the venue's word. The server can do that when the address is the only contact field sent.
- Tried: yes, through the API and the card. New.

**6. [minor] The tick does nothing for an address without "https://".**
- Where: `apps/api/src/modules/venue/listing.ts:216` (`confirmListing`).
- Seen: the card says "Thanks. Marked as checked today.", the line stays, and the page shows no address. Typing the whole address works.
- Smallest fix: when such an address is confirmed, store it with "https://".
- Tried: yes. New.

**7. [minor] The tick confirms the address that is stored at that moment, not the one the venue saw.**
- Where: `DetailsCards.tsx:57`; `listing.ts:216`.
- Trigger: a source changes the address while the card is open.
- Seen: the new address, which nobody looked at, was on the public page as the venue's own.
- Smallest fix: send the address with the confirmation and refuse when it is another one, as the staff step does.
- Tried: yes. Main has the same confirmation; the tick is new.

**8. [minor] A person's word does not always go along when a record is merged into another.**
- Where: the migration, `:236` (`private.place_rule_person`).
- Seen: an approval, a listing put back, a report that ended in "restore", a category, a corrected field and the venue's own values go along. These do not: staff's choice of kind, a claim, a collection, an editors' pick, staff's trending choice, a hand check, and an event staff put there.
- Smallest fix: ask these for the merged records too, as the approval does.
- Tried: yes, each one. New. It needs a merge, and no second source for the kept record.

**9. [minor] A hidden place stays hidden after a claim, a venue's edit or a listing put back, until the next load or command.**
- Where: the migration, `:227` and `:236`. The rule takes these as a person's word, but only a run shows the place again.
- Seen: all three. When staff say the kind or the category, it is shown at once.
- Smallest fix: show it in the same step, or say on the staff page that it comes back with the next load.
- Tried: yes. New.

**10. [minor] The data download of a venue's owner holds the unchecked address of their own place.**
- Where: `apps/api/src/modules/privacy/routes.ts:114`.
- Seen: only in the owner's own file. The venue form shows the same address to the same person, with the line that it is not on the page.
- Smallest fix: take it as meant, or leave the address out of that section when nobody checked it.
- Tried: yes. Main too.

**11. [minor] Two hosts of one site are taken as two sites in two cases.**
- Where: the migration, `:129`.
- Trigger: the phone host and the normal host of the same social network, or two part hosts of one venue ("shop." and "tickets."). The hand-over names the second as a known limit.
- Smallest fix: treat "m." like "www.".
- Tried: yes. Main too.

## What I did, point by point

**1. The findings of round 1, each by its own trigger and near forms.**

| Finding | Result | Near forms |
| --- | --- | --- |
| 1, the contact card | fixed | All four fields sent by an older page; six other cards saved; an address cleared after it was typed. No unchecked address got out. Findings 5 to 7 are other near forms. |
| 2, a person's approval | fixed | 19 acts count and 9 do not, as the table says. Approved and merged twice: counts. Merge undone: does not. See finding 8. |
| 3, a leftover staff value | fixed | The load goes on, and the dry run names the place. The same on the next load. A place that the database refuses stops nothing else. |
| 4, the data download | fixed | An old plan with a place, an event and a seller's link. See finding 10. |
| 6, undo on one day | fixed, newest first | See finding 4. |
| 7, two runs at once | fixed for the command and for the same load twice | See finding 3. |
| 9, ticket links | **not fully** | Held back: the same host, a part host, with and without "www.", a page under the place's own page on a shared site. Not held: findings 1 and 11. |

**2. Every way out.** I put an unchecked address on every place, a ticket link and a credit link on that same site on every event, and old links in every saved plan. Then I ran the API's own tests and read each answer for such an address. I also asked every reading path as an organiser, a friend, a guest, a venue's owner, staff and a visitor, with an old plan. **104 of the 105 reading paths gave an answer (the weekly summary for staff did not), and none gave guests the unchecked address of a place.** That includes staff, parties, a plan's result, votes, night, album and repeat, a guest's limits, spots and bill, a thing to do, a Take, and editorial. The only answers that held it were the venue's own form and finding 10. No notice, plan message or WhatsApp message that the tests wrote held one. As a control I ran a few of these tests on main, and the same reading found the address on two paths. Some tests failed in this sweep, because my added links change what they expect; the same tests pass without them. In one test an event is cut off from its place and then gives its own link. That is not counted: there is no place of ours left whose address could be checked. This sweep used addresses with "https://", so it could not see finding 1.

**3. A person's word.** The 28 acts I tried of the table of point 2 answer as it says. See findings 8 and 9 for what is around it.

**4. Loads.**

| Case | Result |
| --- | --- |
| The same file twice | nothing changes |
| Two loads in one day, undo of the second, then the first | exactly the state before each run (only the time our own row was made differs) |
| The same, the first one first | finding 4 |
| Undo twice; the next load after an undo | nothing more; the place stays shown |
| The sorting job's own kind from before | back after the undo |
| Two commands at once; the same load at once | both end well |
| Two loads that hold different places | finding 3 |
| A leftover staff value | the load goes on, the place is listed for a person |

**5. 200 new names.** I wrote them before I opened the rule, 101 of them with a kind. Good ones hidden: **6 of 100** (finding 2). Not for going out and hidden: 24 of 100; 76 are kept. Round 1 hid 7 of its own 100.

**6. An honest venue.** Tick and Save put a right address on the page in one step, also one with "http://". Findings 5 and 6 are the two forms where that does not work.

**7. The database step.** On main's schema it took 0.15 s the first time and 0.10 s the second, with 8,000 places. It changed no place, also when put in again after a run. The schema is the same after one and after two times, and the same as the branch's own; only the order of two rights differs. Main's API passes on it (`Tests 109 passed (109)`, 9 files), and main's loader leaves a hidden place hidden. The new loaders need the step first; without it a load stops. The release order in the hand-over says so.

On 8,000 places with 1,000 to hide, with other tests beside it: dry run 0.7 s, real run 11.1 s, undo 10.9 s. After the undo every place was as before.

**8. The tests.** With the code and the step of 717fe56ec the new tests are red: API `10 failed | 48 passed (58)`, Ask `1 failed | 3 passed (4)`, contact card `8 failed | 1 passed (9)`, ingest `65 failed, 115 passed`, SQL 16 red and then the file stops. The older tests that were changed are not weaker. They mark an address as checked first, pass the new value on, or name the new functions in a list.

Tests: pass

```
API, four parts      Tests  688 passed (688)
                     Tests  657 passed | 5 expected fail (662)
                     Tests  830 passed | 4 expected fail (834)
                     Tests  652 passed (652)
Ask, two parts       Tests  121 passed (121)
                     Tests  93 passed (93)
Messages, six parts  Tests  61, 51, 109, 34, 104, 54 passed (413 in all)
Other API modules    Takes 155, editorial 6, seen 20, advisory 39, freshness 20, consents 31 passed
                     (run once, with the added links of point 2)
Website, three parts Tests  1097 passed
                     Tests  1511 passed
                     Tests  1608 passed
Phone, two parts     Tests  1568 passed (1568)
                     Tests  1995 passed | 2 skipped (1997)
Admin, three parts   382 passed, 46 passed, 47 passed
Admin, database      Tests  349 passed (349)
SQL                  Files=88, Tests=6455, Result: PASS
Ranking              Tests  406 passed (406)
Ranking, database    Tests  143 passed (143)
Ranking, SQL         total 299 checks, 0 failed, 0 files with problems
Ingest               1346 passed in 59.35s
Discovery, four parts 2883 passed, 1 skipped (counted from the dots)
Venue pages          198 passed (counted from the dots)
Shared tests         Tests  172 passed (172)
Agents               Tests  1 failed | 3002 passed (3003), see below
Types                API, admin, website, phone: no error
Lint                 API, and the changed files of website and admin: no error
                     ingest: 1 error (one long line in an older test; main too)
```

One test of `services/agents` ran out of time while many suites ran side by side. Alone its file is green (`Tests  31 passed (31)`).

The hand-over gives 59 and 100 for two parts of the admin suite. I count 46 and 47, as round 1 did. All are green.

## Not checked:

- One reading path gave no answer: the weekly summary for staff.
- The check of the first screen, and the venue card and admin pages in a real browser.
- The lint of the phone app, and the lint of website and admin files that did not change.
- Tilly's full answer with a real model.
- Real place data. All names and numbers here are made up. So I do not know how many real places findings 1 and 2 touch.
- The branch joined with main of today (b3304e3ec).

## Verdict:

**May it land: no.** Findings 1 and 2 need their small fixes first. Finding 1 leaves open what the repair says is closed. Finding 2 is over the limit that was set.

Both are a few lines in one place each. They do not need a third round of this size: a test with an address without "https://" and a test with the clear kinds above, both red before the fix, would show that they are done. If the owner takes the risk instead, rows 1 and 2 below must go in, and somebody must read the whole dry run before the first real run.

The rest is sound: no other path gave guests an unchecked address, the findings of round 1 are fixed for their own triggers, and nothing is lost by a run.

## Ready rows

For `docs/OPEN-ITEMS.md`. Rows 1 and 2 are only for what is not fixed before landing.

| Source | File | Finding | Severity |
| --- | --- | --- | --- |
| pxL6-r round 2, #1 (main too) | supabase/migrations (`private.web_same_site`) | A place's address that is stored without "https://" is not seen as the site of its event's ticket link, so the link is shown. Make the "https://" optional there. | major |
| pxL6-r round 2, #2 | services/ingest/tonightly_ingest/going_out.py (`CLEAR_KIND`) | A name with a school or home word hides a place whose source says theatre, music venue, food court, brewery, museum and the like. Send every clear kind to a person. | major |
| pxL6-r round 2, #3 | services/ingest/tonightly_ingest/going_out.py (`after_load`) | Two loads at the same time over one area can stop each other when both hide places; one is rolled back. Take one lock for the rule. Until then run one load at a time. | minor |
| pxL6-r round 2, #4 | supabase/migrations (`private.place_rule_undo`) | Undoing an older run before a newer one can leave a place hidden. Undo the newest first; fix: do not hide again for a run that is undone itself. | minor |
| pxL6-r round 2, #5 and #6 | apps/api/src/modules/venue/rules.ts (`sameForm`), listing.ts (`confirmListing`); the venue's contact card | The card says "live on your page" or "Thanks" while the address is not shown: when it is typed again with another last slash or capitals, and when the stored one has no "https://" and is ticked. | minor |
| pxL6-r round 2, #7 | apps/api/src/modules/venue/listing.ts (`confirmListing`) | The tick confirms the address stored at that moment. Send the address along and refuse another one. | minor |
| pxL6-r round 2, #8 | supabase/migrations (`private.place_rule_person`) | Staff's choice of kind, a claim, a collection, an editors' pick, a trending choice, a hand check and an event put there do not go along when the record is merged into another. | minor |
| pxL6-r round 2, #9 | supabase/migrations (`private.place_rule_person`, `place_rule_hidden`) | A hidden place that is claimed, edited by its venue or put back by staff is shown only after the next load or command. | minor |
| pxL6-r round 2, #10 (main too) | apps/api/src/modules/privacy/routes.ts (`withShownRequests`) | The download of a venue's owner holds the unchecked address of their own place. | low |
| pxL6-r round 2, #11 (main too) | supabase/migrations (`private.web_same_site`) | The phone host of a social network counts as another site than its normal host. Treat "m." like "www.". | low |
