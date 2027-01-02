# pxL6-r, independent check, round 3: the small extra repair

Round: 3
Reviewed commit: c7b50b25c (branch `claude/pxl6-r-fix2-4si910`), against 7fc0bfc25 and origin/main (b3304e3ec, already joined in the branch)
Blockers: 0
Majors: 0
Minors: 6

Report only. Nothing was fixed. All data was made up, in local throwaway databases. Line numbers are those of c7b50b25c. This repository is public, so each trigger is told in general words.

"Tried" means that I made it happen. "By reading" means that I did not.

## Blockers:

None.

## Majors:

None. Both majors of round 2 are fixed for their own triggers.

## Minors:

**1. [minor] A ticket link still gives the unchecked address when the place's stored address has a typing fault.**
- Where: `supabase/migrations/20261224091100_pxl6r_01_hidden_places_and_checked_web_addresses.sql:126` (`private.web_same_site`).
- Trigger: a source writes the "https://" part wrongly or twice, puts quotes or words before the address, puts two addresses in one field, or uses a wrong slash or a coded dot. The loaders keep that as it is. The step then finds no host, or a wrong one, and answers "another site".
- Seen: 17 of 23 ways of writing I stored by hand, most of them faulty on purpose, gave a correct ticket link on the same site, on the event page, as a link-out and in Tilly's answers. All 17 have a fault of this sort. I tried four of them through two real loaders as well: the same. Every correct way of writing is held back.
- Smallest fix: when the link's own host stands anywhere in the place's address, count it as the same site (not for the shared sites on the list).
- Tried: yes. **Main too:** main gives every such link. This piece makes it better. It is a near form of major 1. I call it minor because these are faults and not a usual way of writing. How many real places have one is not known.

**2. [minor] The card says "live on your page" in one case where guests see no address.**
- Where: `apps/api/src/modules/venue/rules.ts:287` (`allFour`).
- Trigger: the venue types all four contact fields in one save, and the web address differs from the stored one only by a last slash or capitals. The server takes that for an older page, which always sends all four, and leaves the address out.
- Seen: through the API and the card. The card says "Saved. It's live on your page now.", the line and the tick are gone, and guests see no address. A second Save puts it right. A venue that fills in an empty card for the first time can meet this.
- Smallest fix: let the page say that it sends only what was typed (one extra field), or let the card show the line again when the answer says that the address is not on the page.
- Tried: yes. **Main: no** (main shows every address). Better than 7fc0bfc25, where each such save did this.

**3. [minor] A load can still fail when somebody runs the command, or an undo, at the same time.**
- Where: `services/ingest/tonightly_ingest/going_out.py:771` (the command does not pass by places that a load holds) and `:621` (`undo`).
- Trigger: the command or an undo runs over the area that a load is writing at that moment.
- Seen: 2 of 2 tries with each. The database stopped the load, and it was rolled back. Running it again works.
- Smallest fix: let the command pass by places that are held, as a load does now. Until then: no command and no undo while a load runs.
- Tried: yes. **Main: no** (main has no such command). The same as on 7fc0bfc25. Two loads at once are fixed.

**4. [minor] A name still hides a place whose kind is a place to go but is not on the list, and a hard name with a vague kind or none.**
- Where: `services/ingest/tonightly_ingest/kinds_to_go.py:18`, `going_out.py:93` (`CLEAR_KIND`) and `:169` (`PLACE_WORDS`).
- Trigger: a school or home word in the name, one source, and a kind such as a night market, a pool hall, a pancake house or a marina. Or no clear kind, and a name that says it with a word that is not on the list, such as "beer garden", "night market", "burgers", "tacos", "shisha" or "ice cream".
- Seen: one name with a home word is hidden under 55 of 88 such kinds that I wrote down (73 before). Four of them tried through the real loader: hidden. Of 40 names that I made hard on purpose **after** I had read the rule, 29 are hidden, the same as before. These 40 are no measure of the limit; the 200 names below are.
- Smallest fix: send a place to a person when its source puts it under food, drinks or nightlife, whatever the kind is called. Add the words above.
- Tried: yes. **Main: no.** Better than 7fc0bfc25. The branch has a row for the second half, not for the first.

**5. [low] Two of three runs undone in one order show a place that the first run still hides.**
- Where: the migration, `:449` (`private.place_rule_undo`).
- Trigger: run 1 hides, run 2 shows, run 3 hides again. Somebody undoes 2, then 3, and keeps 1.
- Seen: the place is shown; in the other order it is hidden. With all runs undone it is right in every order. I tried all 84 orders of up to four runs: 5 end otherwise than the runs that still stand say, all of them shown. On 7fc0bfc25 it was 25, most of them hidden.
- Smallest fix: when an older run that hid the place still stands, give the place back to that run.
- Tried: yes. **Main: no.** Better.

**6. [low] A saved plan's link that begins with two slashes counts as one of our own pages.**
- Where: `apps/api/src/modules/plans/from-request.ts:262`; the same test in `apps/api/src/modules/ask/stream.ts:124`.
- Trigger: only a row put there by hand. By reading, the app writes only whole addresses into a plan or an answer.
- Seen: such a link in a saved plan is given as it stands.
- Smallest fix: count only one slash, with none after it, as our own page.
- Tried: yes, with a row made by hand. **Main too:** main does not look at saved links at all. Better.

Still open as the branch's own rows say, and I saw them as well: two part hosts of one venue count as two sites (main too), and an older page sends the tick without its address (main has the same confirmation).

## What I did, point by point

**1. The findings of round 2, each by its own trigger and two or more near forms.**

| Finding | Result | Near forms tried | Main has it | This piece |
| --- | --- | --- | --- | --- |
| Major 1, ticket link | fixed | 20 correct ways to write the address, five ways to write the link, both ways round | yes | better; see 1 |
| Major 2, names | fixed | five names under all 184 kinds that are marked a place to go: hidden under none; 17 kinds written with capitals, blanks or in the plural: none | no | better; see 4 |
| 3, two loads at once | fixed | the same loader twice; two different loaders; a load with the command; a load with an undo | no | better; see 3 |
| 4, undo in any order | fixed | every order of up to four runs, with some or all undone | no | better; see 5 |
| 5, typed again | fixed | a slash, capitals in the host and in the path, "https://" added, "http" made "https", blanks, with one and with two other fields | no | better; see 2 |
| 6, the tick | fixed | ten ways to write an address: shown whole. Eleven broken ones: refused with "Paste the full address", nothing shown | no | better |
| 7, address changed meanwhile | fixed | another address, only a slash more, "https://" added, address gone: refused, nothing shown | yes, the same confirmation | better |
| 8, a person's word after a merge | fixed | 16 acts that count: merged once, merged twice, merged into a place that is hidden now, and split again. Five acts that do not count: still none | no | better |
| 9, hidden until the next load | said on the staff page | by reading and by the page's test | no | better |
| 11, the phone host | fixed | with "www." too, on a shared site, another page there | yes | better |

**2. Every way out.** I put an unchecked address on every place, in eight ways of writing it, seven of them without "https://". Every event there got a ticket link and a credit link on that same site, in four ways of writing, and every saved plan got such links. Then I ran the API's own tests and read each answer. I read about 63,000 answers. 104 of the API's 105 reading paths gave a good answer in this run; the last one is the staff's weekly summary, which by reading holds no place and no link. No reading path gave guests such an address, apart from finding 6. The other answers that held one are right or known:
- the venue's own form, for its own team;
- five tests in which the place had been given another address by then, so the link was on another site;
- one test that cuts an event off from its place, as in round 2.

No notice, plan message or WhatsApp message held one. Some tests failed in this run, because my added links change what they expect. The same tests pass without them. The WhatsApp module (`Tests  413 passed (413)`) and the seen feed (`Tests  20 passed (20)`) passed with them.

**3. 200 new names.** I wrote them, and fixed a kind to half of them, before I opened the rule. I had read the new words in the hand-over by then.

| | 7fc0bfc25 | c7b50b25c |
| --- | --- | --- |
| Good names hidden, 50 with a kind | 1 | 0 |
| Good names hidden, 50 without | 1 | 0 |
| **Good names hidden, of 100** (limit 2) | 2 | **0** |
| Good names sent to a person | 0 | 1 |
| Not for going out and hidden, of 100 | 50 | 50 |
| Not for going out and sent to a person | 1 | 1 |

The other 49 are not touched: their names have none of the words, and many have a kind that the app does not show anyway. My list was easier for the old rule than that of round 2 (2 hidden there, 6 in round 2), so look at the two lists together.

**4. Loads, undo, two at once.** See findings 3 and 5. Two loads that hold each other's places both end well, 4 of 4 tries; on 7fc0bfc25 the same loader twice failed 2 of 2. Nothing was left for the next run.

**5. An honest venue.** Typing and ticking put a right address on the page in every form but the one in finding 2. A broken address is refused and the card says why.

**6. The database step.** On main's schema with 5,000 places: 0.3 s the first time, 0.2 s the second. It changes no place, also when put in again after a run. The schema is the same after one and after two times, and the same as the branch's own. It also works twice in one transaction. Main's API passes on it (22 files). Main's loader, the branch's loader, main's twice and the branch's again: a hidden place stays hidden and nothing else changes. With many other tests beside it, hiding 2,500 places took 30 s and undoing them 31 s; after the undo every place had its kind again.

**7. The tests.** On the code and the step of 7fc0bfc25 the new ones are red: ingest `48 failed, 251 passed`, API `13 failed | 61 passed (74)`, Ask `1 failed | 3 passed (4)`, contact card `4 failed | 7 passed (11)`, SQL 18 of 190 red. The hand-over's 47 for ingest is two files; I ran the third as well. Three of the seven address forms in the API test are green before too, as the hand-over says.

The older tests on the new code: three ingest tests and one SQL line are red, and the older API tests are green (`36 passed (36)`). Those four are the ones the hand-over names. None is weaker: the SQL line asked for finding 4 of round 2 itself, two tests took a theatre as a vague kind, and one pins the order of a loader's statements.

Tests: pass

```
API, whole            Tests  310 passed (310)
                      Tests  181 passed | 2 expected fail (183)
                      Tests  264 passed (264)
                      Tests  1 failed | 655 passed | 1 expected fail (657), see below
                      Tests  682 passed | 4 expected fail (686)
                      Tests  750 passed | 2 expected fail (752)
Ask                   Tests  214 passed (214)
Takes                 Tests  155 passed (155)
Main's API on the step Tests  177 passed (177)
                      Tests  155 passed (155)
SQL                   6488 checks, 0 failed
Ingest                1397 passed in 41.34s
Venue pages (crawl)   198 passed (counted from the dots)
Discovery, 5 files    139 passed (counted from the dots)
Ranking               Tests  406 passed (406)
Ranking, database     Tests  143 passed (143)
Ranking, SQL          total 299 checks, 0 failed, 0 files with problems
Website, venue part   Tests  202 passed (202)
Admin, three parts    382 passed, 46 passed, 47 passed
Admin, database       Tests  349 passed (349)
Types                 API, website, admin: no error
Lint                  API, venue pages, admin's place pages: no error
                      ingest: 1 error (one long line in an older test; main too)
```

The one red API test is "many accounts, in every order" in `pxl2-deleted-accounts.test.ts`. It looks at bookings that other files left in the same database; the branch has a row for it. Alone it is green on the branch and on main (`Tests  29 passed (29)` each).

I dropped the database of one API part by mistake while it ran. That run does not count. I ran the part again, whole, in three pieces; those are the first three lines.

## Not checked:

- The website outside the venue part, the phone app, the agents, and the rest of discovery. This repair changes nothing in them.
- The venue card and the staff page in a real browser.
- Tilly's full answer with a real model.
- Real place data. So I do not know how many real places findings 1 and 4 touch.

## Verdict:

**May it land: yes.** Both majors of round 2 are fixed, and so are its minors. No path in use gives guests an unchecked address that is written correctly, and the limit on good names holds (0 of 100). What is left is small, loses nothing, and is not worse than before in any point.

Put the rows below in with it. Before the first real run, somebody reads the whole dry run, and no load runs beside the command.

## Ready rows

For `docs/OPEN-ITEMS.md`.

| Source | File | Finding | Severity |
| --- | --- | --- | --- |
| pxL6-r round 3, #1 (main too) | supabase/migrations (`private.web_same_site`) | A place's address with a typing fault is not seen as the site of its event's ticket link, so the link is shown. Count it as the same site when the link's host stands anywhere in the stored address. | minor |
| pxL6-r round 3, #2 | apps/api/src/modules/venue/rules.ts (`onlyChangedContacts`) | When a venue types all four contact fields at once and the web address is new only by a slash or capitals, the card says "live on your page" and guests see none. A second Save puts it right. Let the page say that it sends only what was typed. | minor |
| pxL6-r round 3, #3 | services/ingest/tonightly_ingest/going_out.py (`main`, `undo`) | The command or an undo beside a load can stop that load, which is rolled back. Pass by places that are held, as a load does. Until then run neither while a load runs. | minor |
| pxL6-r round 3, #4 | services/ingest/tonightly_ingest/kinds_to_go.py, going_out.py (`CLEAR_KIND`, `PLACE_WORDS`) | A kind that is a place to go but is on no list (night market, pool hall, marina) lets a name hide the place. Send everything under food, drinks or nightlife to a person, and add the words "beer garden", "night market", "burgers", "tacos", "shisha", "ice cream". | minor |
| pxL6-r round 3, #5 | supabase/migrations (`private.place_rule_undo`) | Undoing the second and then the third of three runs shows a place that the first still hides. Undo the newest first. | low |
| pxL6-r round 3, #6 (main too) | apps/api/src/modules/plans/from-request.ts (`outside`), ask/stream.ts (`isOut`) | A saved link that begins with two slashes counts as our own page. The app writes none. Count one slash only. | low |
