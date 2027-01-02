# pxL6-r, independent check, round 1 of 2

Reviewed commit: 717fe56ec (against main at the merge base 780db35d6; main today is af1be4f4c)
Round: 1
Blockers: 0
Majors: 5 (3 new or left open by this work, 2 on main too)
Minors: 8

Report only. Nothing was fixed. All data was made up, in local throwaway databases. File and line numbers are those of 717fe56ec. This repository is public, so each trigger is told in general words.

"Tried" means that I made it happen. "By reading" means that I did not.

## Blockers:

None.

## Majors:

**1. [major] Saving the venue's contact card turns an unchecked address into the venue's own.**
- Where: `apps/web/app/(venue)/_components/listing/DetailsCards.tsx:36` (the card always sends all four contact fields, filled with what is stored); `apps/api/src/modules/venue/listing.ts:197` and `:175` (the server stores each one as typed by the venue).
- Trigger: a venue changes only its phone number on a page whose stored web address came from a source and was never opened.
- Seen: the public page gave no address before, and the unchecked one after.
- Smallest fix: the card sends only the fields that the person changed. The server also ignores a web address equal to the source's own one, unless the venue confirms it.
- Tried: yes, through the API with the body that the card sends. Main too: the card sends the same there, but main shows every address anyway. The harm is new with this rule.

**2. [major] A place that a person approved can be hidden by the rule.**
- Where: `supabase/migrations/20261224091100_pxl6r_01_hidden_places_and_checked_web_addresses.sql:163` (`private.place_rule_person`).
- Trigger: staff publish a found place from the queue with no edit, or put a place in a published collection. The rule later runs over that area, and the place's name or kind matches.
- Seen: both kinds of place were hidden. This undoes a person's choice.
- Smallest fix: count an approval in the queue, and a place in a published collection, as a person's word in `place_rule_person`. Add a test for each.
- Tried: yes, both. New.

**3. [major] One leftover value stops a whole refresh.**
- Where: the same file, `:211` (an answer other than "sorted" is raised as an error); `services/ingest/tonightly_ingest/going_out.py:445`; called from `load.py:243`.
- Trigger: a place that the rule wants to hide still carries a less certain staff value for its category, with no row for its kind. Main's own jobs can leave this behind when two doubles are joined.
- Seen: the load failed and all of it was rolled back, each time it ran. The command stops too. The dry run gives no warning.
- Smallest fix: skip that place, count it in the report as "needs a person", and go on. The dry run should count it too.
- Tried: yes, from main's sorting job and main's join to this step and a load. New.
- This is not word for word in the brief's list of majors. I call it major because places in that area stop being refreshed until somebody mends the row.

**4. [major] The data download gives the unchecked address of an old plan.**
- Where: `private.export_user_data` (`supabase/migrations/20261130100800_b08_09_data_jobs.sql:575`), called at `apps/api/src/modules/privacy/routes.ts:242`.
- Trigger: a plan saved before this release keeps the address in its settings. The plan page cleans it when it is read (`shownRequest` in `apps/api/src/modules/plans/from-request.ts`). The download does not.
- Smallest fix: clean the saved request in the download as on the plan page, or clean saved plans once.
- Tried: yes. Main too.

**5. [major, already known] The column `places.website` can be read with the public key.**
- Where: the rights on `public.places.website`.
- Smallest fix: as the open item "pxL6-r, left for the next release" says. Take the right away once the new API runs everywhere.
- Tried: yes. Main too. The row is already in `docs/OPEN-ITEMS.md`. It has a good reason to wait, so by itself it does not hold the landing.

## Minors:

**6. [minor] Undoing a day's list can hide a place that was shown that morning.**
- Where: the same migration, `:219`, `:263` and `:283`; `going_out.py:460` (one list for each source and day).
- Trigger: two loads of one source on one day, where the first hides a place and the second shows it again. Undoing that day's list then hides it.
- Smallest fix: give each run its own list (add the time), or keep the state from before the first change. The next load brings the place back.
- Tried: yes. New.

**7. [minor] Of two runs at the same time, the second fails.**
- Where: `going_out.py:445`. The second run waits, then finds the work done ("already") and stops with an error. It is rolled back. Running it again works.
- Smallest fix: take "already" as fine.
- Tried: yes. New.

**8. [minor] The rule on names does not look at a clear food or drink kind.**
- Where: `going_out.py:205` and `:240`.
- Trigger: a restaurant or bar named after an estate, a court or a villa; a school of art, music or comedy that holds nights.
- Seen: I wrote 40 hard names after reading the rule, and 34 were hidden. This is not a fair sample. In the fair list, written before, it was 1 of 100.
- Smallest fix: when the source itself says restaurant, bar, cafe or club, do not hide by name alone. Send it to a person.
- Tried: yes. New.

**9. [minor] An event's ticket link can be the unchecked address of its place.**
- Where: `apps/api/src/modules/linkouts/targets.ts:66`; `services/discovery/src/discovery/adapters/jsonld.py:400`.
- Seen: the link-out and the event page both give it. The new rule is on places only, and a ticket link is another field. The owner should say if it must hold here too. If yes, this is major.
- Smallest fix: hide a ticket link that is on the same site as the place's unchecked address.
- Tried: yes. Main too.

**10. [minor] Most places that are not for going out still show, when only the name tells.**
- Where: `going_out.py:210` (the words of the rule).
- Seen: of 100 such names, 93 were kept and 7 were hidden. The rule covers only homes, schools and historic sites with one source. Of about 11 names of homes and schools, 5 were hidden. It misses university, kindergarten, day care, hostel and "Residences".
- Smallest fix: add these words, each with a test of a real place to go that has the word in its name.
- Tried: yes. Main shows them all.

**11. [minor] Three other ways in do not ask the rule.**
- Where: new finds from discovery, the vendor fill and the import of our own list. A home or school that comes in there shows until the next load of a source over that area.
- Smallest fix: call the same step after these writers.
- By reading. Main has no such rule.

**12. [minor] The venue form does not say that its address is not shown.**
- Where: `DetailsCards.tsx:57`. The venue sees an address in the form and none on its page.
- Smallest fix: one line under the field: "Not on your page yet. Check it, then save."
- Tried: the form's data holds the address and the page does not. New.

**13. [minor] A hidden place that staff then call "everyday" may be missing from the Everyday list.**
- Where: the trigger at `:301` of the migration.
- Smallest fix: a test of this case, then the list.
- By reading, not tried. New.

## What I did, point by point

**1. Every way out.** I asked all 105 reading paths of the API as a visitor, an organiser, a venue owner (of another place) and a friend. One place had an unchecked address and one had a checked one. 68 paths gave an answer at least once. 45 answers held the checked address. **None held the unchecked one.** The venue's own form refused these four people, so I tried it apart, as the place's owner: it does give the unchecked address, to the owner only, and does not say so (findings 1 and 12). The link-out refuses the unchecked address (404) and passes the checked one (302). New plans, old plans when read, and messages are clean. The ways that still give it are findings 1, 4, 5 and 9. By reading: the discovery check, the top 300 and the venue page reader ask for the check first, and their tests fail without the change. The loaders and the map matcher use the stored address only to find doubles.

**2. The rule on names.** I wrote 200 made-up names, 100 to go to and 100 not, before I opened the rule. I judged them by name alone. **Hidden wrongly: 1 of 100** ("Improv School Comedy Nights"). The limit is 2. **Kept wrongly: 93 of 100**; see finding 10. Real loads also give a kind, which I did not give here, so the true number kept is lower.

**3. A refresh.**

| Case | Result |
| --- | --- |
| The same file twice | nothing changes |
| A new name | hides and shows rightly, both ways |
| The same address again | the mark stays |
| A new address, then the old one back | no mark, as it should be |
| The address goes away | nothing shown |
| The venue typed its own address, then the source changes | the venue's stays |
| A second source for a historic site | the place comes back and stays |
| That source is switched off, then on | hidden, then shown |
| A person chose the kind | stays, also after undo |
| A person approved it in the queue | **hidden: finding 2** |
| Two loads in one day, then undo | **finding 6** |
| Two runs at once | **finding 7** |
| A leftover staff value | **finding 3** |

**4. No place lost for good.** Nothing is deleted. On 70,000 places, undo gave back places, values, kinds and counts exactly as before. If a source changed the kind meanwhile, undo gives the source's new kind. A hidden place still opens by its link, on old plans and in saved lists, and a waiting booking there still works.

**5. Hidden means hidden.** Before, the place was in 11 lists. After, it is in none as a place: not in lists, the map, search, swiping or trending, and Tilly does not offer it. Two cases are on purpose: the full list (`scope=all`), where an owner finds their own place, and the card of an event that is held there.

**6. The database step.** First time 0.02 s, a second time 0.01 s. It reads `places` and for that moment holds off writing, not reading. The rights are right: the public key cannot read the marks or lists, and only the service key can run the steps. Main's API passes its tests on the new database (`Tests 194 passed (194)`), and main's loader leaves a hidden place hidden.

On 70,000 places, 32,667 of them to hide, with other tests running beside it:

| Run | Time |
| --- | --- |
| Dry run | 2.6 s, wrote nothing |
| Real run | 157.1 s |
| The same again | 2.8 s, 0 changes |
| Undo | 150.0 s |

**7. Tests.** The new tests fail on main's program: API `9 failed | 111 passed (120)`, Ask label `1 failed | 2 passed (3)`, discovery 2 failed, venue pages 1 failed, and the new SQL file fails. The older tests that were changed are not weaker: they mark an address as checked first, or follow the new look.

Joining with today's main gives conflicts only in `STATUS.md` and `docs/OPEN-ITEMS.md`.

Tests: pass

One API test failed in the full run and passed alone on a fresh database (`parties.test.ts`, "a new time or place tells guests…"). I did not find out why. It is not about places or addresses.

```
API, part 1                 Tests  980 passed (980)
API, part 2                 Tests  952 passed | 9 expected fail (961)
API, part 3                 Tests  1 failed | 883 passed (884)
  parties.test.ts alone     Tests  34 passed (34)
API, Ask                    Tests  213 passed (213)
Ingest                      1276 passed in 23.80s
Discovery                   2883 passed, 1 skipped, 0 failed (2884 collected; counted from the dots)
Venue pages                 198 passed, 0 failed (counted from the dots)
SQL, supabase/tests         88 files, 6362 ok, 0 not ok
SQL, packages/ranking       total 299 checks, 0 failed, 0 files with problems
Admin                       382, 46 and 47 passed; with the database 349 passed
Web, two files              Tests  56 passed (56)
Phone, one file             Tests  42 passed (42)
Types, API and admin        no error
Lint, API                   no error
Lint, ingest                1 error (a long line in tests/test_wikiviews_db.py:193), the same on main
```

Five of the 88 SQL files need the list of database steps, which copied databases do not have. I ran those on the main local database. All were ok.

## Not checked:

- The whole website and phone test suites. I ran only the files that this work added or changed.
- The check of the first screen, and the admin pages in a browser.
- Some API parts with their own test set-up (Takes, seen, editorial, WhatsApp and others), and `services/agents`.
- Paths that gave no good answer in the sweep (37 of 105), such as staff paths, parties, and for a plan its result, votes, night, album, repeat, and the guest limits, spots and bill pages. Also one thing to do, one Take, and editorial. I know nothing bad of them; they are not proved.
- Tilly's full answer with a real model.
- Real place data. All names and numbers here are made up.

## Verdict:

**May it land: no.** Findings 1, 2 and 3 need their small fixes first, and finding 4 should go with them. Finding 5 can wait for the next release, as planned. The minors do not hold it.

The main part is sound: of the 68 paths that answered in the sweep none gave the unchecked address, 1 of 100 good places was hidden wrongly, and nothing is lost. Round 2 can be short: the four fixes, their tests, and the loads again.

## Ready rows

For `docs/OPEN-ITEMS.md`. Rows 1 to 4 are only for what is not fixed before landing.

| Source | File | Finding | Severity |
| --- | --- | --- | --- |
| pxL6-r round 1, #1 | apps/web/app/(venue)/_components/listing/DetailsCards.tsx; apps/api/src/modules/venue/listing.ts | Saving the contact card stores every field as the venue's own, also one it did not change. Send only changed fields, and have the server hold to that. | major |
| pxL6-r round 1, #2 | supabase/migrations (`private.place_rule_person`) | The rule does not count an approval in the queue, or a place in a published collection, as a person's word. Count both. | major |
| pxL6-r round 1, #3 | services/ingest/tonightly_ingest/going_out.py; supabase/migrations (`private.place_rule_hide`) | One place that can not be hidden stops the whole load. Skip it, count it for a person, and say so in the dry run. | major |
| pxL6-r round 1, #4 (main too) | supabase/migrations (`private.export_user_data`); apps/api/src/modules/privacy/routes.ts | The data download does not clean old plans as the plan page does. | major |
| pxL6-r round 1, #6 | services/ingest/tonightly_ingest/going_out.py (`refresh_run`) | Two loads of one source on one day share one list, so undo can hide a place that was shown that morning. Give each run its own list. | minor |
| pxL6-r round 1, #7 | services/ingest/tonightly_ingest/going_out.py | Of two runs at the same time the second stops with an error. Take "already" as fine. Until then run it again. | minor |
| pxL6-r round 1, #8 | services/ingest/tonightly_ingest/going_out.py (`name_rule`, `decide`) | The rule on names hides a place although its source says restaurant or bar. Send these to a person. | minor |
| pxL6-r round 1, #9 (main too) | apps/api/src/modules/linkouts/targets.ts; services/discovery/src/discovery/adapters/jsonld.py | The check of web addresses does not cover an event's ticket link. Should it? | owner's choice |
| pxL6-r round 1, #10 | services/ingest/tonightly_ingest/going_out.py (`name_rule`) | Names with university, kindergarten, day care, hostel or "Residences" are not hidden. Add them, with tests. | minor |
| pxL6-r round 1, #11 | services/discovery; the vendor fill; the import of our own list | These do not ask the rule on hidden places, so a home or school shows until the next load. | minor |
| pxL6-r round 1, #12 | apps/web/app/(venue)/_components/listing/DetailsCards.tsx | The form does not say that the web address is not on the page yet. | minor |
| pxL6-r round 1, #13, by reading | supabase/migrations (the trigger on a person's kind) | A hidden place that staff then call "everyday" may be missing from the Everyday list. Test it. | minor |
