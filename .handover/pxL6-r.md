# pxL6-r: places that are no place to go out to are hidden, and no unchecked web address is shown

Status: finished
Ran as: opus, effort medium.
Base: origin/main at the start of this branch. One database step: `20261224091100`.

## What changed

1. **Web addresses.** A place's address is shown only when somebody opened it and marked it as the place's own, or when the venue or staff typed it. The stored value stays where it is. The mark stands beside it in `place_website_checks`: address, who or what checked, how, when. A new value from a source takes the mark away, also when the old one comes back later. One function decides, `private.place_website_shown`. No address of a source is marked today, so none is shown. Nothing opens websites.
2. **Historic sites.** Hidden when one source alone says so. Kept when a second source shows the place or the open map calls it one. Museums, parks and galleries are not touched.
3. **Names.** Homes and schools by whole words, in English and Swahili. Kept: a name that also says a place to go, flats let by the night, and a place a second source or the open map shows.
4. **In the reader.** `services/ingest/tonightly_ingest/going_out.py`, beside `categories.py`. The four loaders ask it at the end of each load.
5. **The command.** `python -m tonightly_ingest.going_out`: `--dry-run`, real, `--run NAME` to go on, `--list`, `--undo`, `--show`, `--again`, `--file`. How to use it: `services/ingest/README.md`.

**How "hidden" is stored.** The place's category becomes `other` by a value of ours beside the source's own, and a row in `place_rule_hides` says which rule and which word, and what was there before. `listing_status` stays `live`, so the page opens and plans, saves and bookings that hold it say its name. Feeds, search, the map, the swipe, trending, Today and Tilly leave `other` out already. Places that list everyday places too (Everyday in search, in the places list and on the map) now leave out these. Every step of the command is in `place_rule_changes`; undo reads that list.

## Every way out of a web address, with its test

| Way out | Now | Test |
| --- | --- | --- |
| Place page (`getPlace`) | the function | `apps/api/test/contract/pxl6r-places.test.ts`, "is not on the place page" |
| Link-outs of a place and of an event there | 404 | the same, "is no link-out" |
| Lists, cards, search answers, search words | never carried one; a place is not found by its address | the same, "is in no list and no search answer"; `pxl6r_hidden_places_test.sql` |
| Plans and requests: the credit link of a card | the function; the place's own page instead | the same, "is not the credit link" |
| A plan saved before, read again | the saved link is swapped for the place's page unless it may be shown now | the same test, second half |
| Tilly's answers, "Their website" | the function | `apps/api/src/modules/ask/test/source-label.test.ts` |
| Tilly's saved answers | the source line is checked again | the same test, second half |
| Photos credited to a website | only when the page is on the address that may be shown | `apps/api/test/place-photo-list.test.ts` |
| Website: links, "Book on their site", the lines for search engines | only what the API sends | `apps/web/app/(consumer)/places/unchecked-website.test.tsx` |
| Phone: "Open their website", the booking words | only what the API sends | `apps/mobile/src/features/plan/__tests__/bookingWords.test.tsx` |
| The program reads a place's page again (nightly re-check and the top 300) | not read when unchecked | `services/discovery/tests/test_pxl6r_own_website.py` |
| The venue page reader (hours, menu, price) | an unchecked address matches no place | `services/venue-crawl/tests/test_db.py` |
| WhatsApp words, notifications, the export of a person's data | hold no web address of a place (read, no change) | none needed |
| The warehouse | keeps only yes or no: has an address (read, no change) | none needed |
| Admin: place page and claim page | the address, "not checked", who and when, the step to mark it or take the mark off | `apps/admin/test/unit/vouched.test.tsx`, `apps/admin/test/claims/claims.test.tsx`, `apps/api/test/admin/console-actions.test.ts` |

Left as is on purpose: the venue's own listing page shows the venue what is stored; the guard for made-up venues reads stored values to strike them out.

**One way is still open:** the column `places.website` can be read with the public key, as before. The program that runs today reads it that way, so the right cannot go in this step. It has a row in docs/OPEN-ITEMS.md, marked major.

## Counts

- Made-up names in the tests: 34 hidden, 53 kept.
- Dry run over the made-up lists in the repository: 287, 500, 6, 7, 5, 8 and 10 places. Hidden: 0. The first try hid 3 of the 287 wrongly ("Acacia Court Suites" and the like); "suites", "brunch" and the kind "staycation" were added and have a test. The lists of 500, 6, 8 and 10 carry other kinds, so there only the names were tried.
- 70,000 made-up places, 60,609 under a shown kind, 18,747 to hide (far more than in real life):

| Step | Time |
| --- | --- |
| dry run | 9 s |
| real run, 18,747 hidden | about 124 s |
| the same again: 0 changes | 2.4 s |
| undo of all 18,747 | 94 s |

  Dry run by rule and kind: historic_site 4,617 (culture / historic_site), home_name 9,407 (hospitality / hotel), school_name 4,723 (events / event_venue). The names are made up, so the 20 examples of each are not pasted.
- The command was **not** run on any server.

## Tests run

| What | Count lines |
| --- | --- |
| services/ingest, whole | `1276 passed in 39.62s` |
| services/discovery, whole, with its database tests | 2835 passed, 1 skipped, 0 failed (counted from the dots) |
| services/venue-crawl, whole, with its database tests | 198 passed, 0 failed (counted from the dots) |
| API, whole, in three parts | `Tests  980 passed (980)`; `Tests  2 failed \| 950 passed \| 9 expected fail (961)`; `Tests  1 failed \| 883 passed (884)` |
| API, the 2 red ones (`pt4-venue-guard`, an unchecked address, now marked) with `plans-repeat` and `pxl6r-places` | `Tests  36 passed (36)` |
| API, the other red one (`pxl2-deleted-accounts`), see below | `Tests  29 passed (29)` |
| API, the Ask module | `Tests  213 passed (213)` |
| SQL, supabase/tests, 88 files | 6349 ok, 0 not ok. One file (`pdwpv_wikipedia_views`) met a deadlock because three ran side by side; alone: 23 ok, no error |
| SQL, packages/ranking | `total 299 checks, 0 failed, 0 files with problems` |
| Website, whole | `Tests  1 failed \| 4206 passed (4207)`; the one (`test/ask-tilly.test.ts`) reads how a label is written in the API; put back, then `Tests  54 passed (54)` |
| Phone, whole | `Tests  3563 passed \| 2 skipped (3565)` |
| Admin | `Tests  382 passed (382)`, claims `46 passed (46)`, collections `47 passed (47)`, database `349 passed (349)` |
| services/agents, cost map | `Tests  61 passed (61)` |
| Small root tests (`tests/unit`) | `Tests  172 passed (172)`; started without `turbo`, which cannot start its helpers in this container ("Exec format error") |
| Types of API, admin, website, phone | no error |
| Lint of API and admin whole, of the changed parts of website and phone | no error |
| Lint of services/ingest | 1 error, in `tests/test_wikiviews_db.py:193`, there before |

Not run: the website's first-screen check (it needs a full build), the API's own run of the Takes module, the rest of services/agents.

New tests red without the change: nine in the API (`Tests  9 failed | 101 passed (110)`), one in Ask (`Tests  1 failed | 2 passed (3)`), two in discovery, one in venue-crawl. Green also without the change, as guards: the three API tests "shown as before when the venue or staff typed it", "is in no list and no search answer" and "still opens", and the website and phone tests, because those screens already did the right thing with no address.

**A mistake of mine on the way:** the first API runs side by side shared one database and showed about 50 reds. They were repeated with a database each. In that run account deletion (`pxl2-deleted-accounts`) had one red: another test file had left a due account in the same database. Alone on a fresh database: `Tests  29 passed (29)`.

## Older tests that were changed, with the reason

They looked for an address nobody had checked. It is marked as checked in them now; what they ask is the same.

- `apps/api/test/contract/linkouts-db.test.ts` (7 places), `plans-from-request.test.ts` (1), `apps/api/src/modules/ask/test/source-label.test.ts` (1), `apps/api/test/integration/pt4-venue-guard.test.ts` (the two venues)
- `apps/api/test/place-photo-list.test.ts`: the website is passed in
- discovery, seven tests in `test_b26lite.py`, `test_clearance_rechecks.py`, `test_plb26b_parsers.py`, `test_store_freshness_takedown.py`: through `checked_websites`
- `services/ingest/tests/test_pdovt_sources.py`: one look at "the last statement" is now the last but one, because the rule looks at the load after it
- `001_coverage_test.sql` and `b25_001_rights_test.sql`: two functions more that everybody may call

## Changed words, for the owner

People using the app see no new words. In admin:

- Place page: "Hidden: no place to go out to", "The reader hid it: ... Its page opens, but no list, map, search or answer shows it. Is it a place to go out to? Say what it is, and it is shown again. The reader leaves it alone from then on.", button "Show it as this".
- Place page: "Web address", "not checked", "Nobody has opened it and found it to be this place's own. It is shown nowhere.", "Checked by ..., ...: ... It is shown.", "The venue gave it. It is shown.", "Staff typed it. It is shown.", buttons "It is this place's own" and "Stop showing it".
- Claim page: the same line under the listed website.
- Editorial and collections: "it is hidden as no place to go out to; show it again on its page first".

## Done when

- 1, web addresses: **yes**, but for the column named above.
- 2, historic sites: **yes**.
- 3, names: **yes**, 87 made-up names.
- 4, in the reader, a person wins, a second source brings back: **yes**.
- 5, the command: **yes**, on made-up places.
- The list of ways out and the counts are here: **yes**.
- Pushed, no test runs any more: **yes**.

## Known limits

- The rule reads names. A place to go whose name says only "Court" or "Estate" is hidden until a second source or a person speaks up. Read the dry run's names before the real run.
- Admin has no list of what the rule hid or of addresses that wait; the command's `--list` has the first.
- A friend's visit to a hidden place still names it, as plans and saves do.
- Discovery finds that have no listing are not read again at their own site any more; nobody vouches for that address.
- The new admin parts were not looked at in a browser.

## What is left

- The landing. Order: the database step, then the API, then admin, website and jobs.
- On the test site, by whoever runs it: the command, first with `--dry-run`.
- After this release runs everywhere: take away the public right to read `places.website`.
