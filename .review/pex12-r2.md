# Review: pex12, round 2

Event matching v2: sure keys, matching against live events, "sources disagree" goes to a person, a labelled set of 60 pairs.

Reviewed: the fix diff `git diff 8b66f351..00d854a2` on `oracle/pex12` (dedupe.py, writer.py, the tests, event_pairs.json, the fix1 hand-over). The whole task against main was read for context only.
Reviewer: a fresh session that did not write this code. Report only; nothing was fixed.

Round: 2
Findings: 8
Blockers: 0
Majors: 2

1. [major] services/discovery/src/discovery/dedupe.py:588 The new all-pairs guard treats "no verdict" as "different", even when the only reason is a missing fact. The store re-merges every stored sighting each night, so this splits events that are already live. Night 1: a ticket site (link, venue) and the venue's own site (same venue and time, no link) merge, and the event goes live. Night 2: a post carrying the same ticket link but no date, or no venue, arrives. The post matches the ticket site; it has no verdict with the venue site ("too little to tell"). Now the group splits into {post, ticket site} and {venue site}, each a "possible duplicate" of the other. The item keeps its ID, goes to the queue (`visibility = 'pending'`), and the writer hides its live listing (`_hide`, role created). The venue site's row is deleted from the item. I ran it on the SQLite store with `dedupe`, `_keep_item_ids` and `store.save`: the item went from `live` to `pending`, for both the dateless and the venue-less post. Before fix1 all three merged. A post that has the link but no parsed date or venue is a plain, common case, and the result takes a confirmed event off the feeds until a person answers. Suggested fix: in `pair_ok`, block a pair only on a contradiction: an "ask" or "apart" verdict, or no verdict while both starts are known and more than 90 minutes apart, or `_venue_relation` is APART. A pair with no verdict only because one side lacks a start or a venue may join. This still keeps A4, A4b, A5 and A9 apart: their pairs are more than 90 minutes apart, at two venues, or "apart" on the series link. Proof: add "must be one event" groups to `tests/fixtures/event_pairs.json` (ticket site, venue site, and a dateless post with the link; the same with a venue-less post). Add a test in `tests/test_event_matching.py` that saves the first two as live, re-runs `dedupe` with the post plus `store.stored_members()`, and asserts one cluster and that the item stays `live`. The existing group tests must still pass.
2. [major] services/discovery/src/discovery/writer.py:635 The takedown guard is weaker than before the fix. The guard covers a listing that is removed or under a takedown and that shares the sighting's ticket link within 3 hours. The old code refused such a sighting through `_existing_event_by_ticket`. Now the listing is read inside the 1-day window, so the backstop is skipped (`str(link["id"]) not in status`), and the matcher decides alone. If the link is not on a ticket site's event path (a venue's own page such as `/whats-on/<slug>` or `/jazz-night`) and the other source words the title differently (titles under 0.6 alike), the matcher finds nothing. The sighting is then published as a new live listing, with only its ticket link removed. I ran this with the stand-in writer from `test_writer_live_match.py`. The case was a listing under a takedown, and then a removed one, with the link `https://kilele.test/jazz`, and a sighting titled "Friday Sounds with Trio Amani" at the same time with the same link. Both runs inserted a new listing. Titles differ across sources all the time, so this is a way round repo hard rule 1 ("honour takedowns") in normal use. Suggested fix: in `_publish_event`, before any insert, run `_existing_event_by_ticket(item.ticket_url, item.start)` whatever the matcher said. Refuse if that row is removed or `_held`. Proof: two tests in `tests/test_writer_live_match.py`, one for a removed row and one for a held row: the row in the window holds the same non-event-path link, the sighting has an unlike title, and the sighting is refused with nothing inserted.
3. [minor] services/discovery/tests/test_writer.py:220 Two of fix1's four Postgres tests will fail when they first run on a database. `_party_listing` inserts the listing as "Amapiano party (venue)". Against the fixture party "Amapiano Rooftop Party", that scores 0.71, which gives "ask", not "same". I checked this offline with `find_live_match` on the real fixture item. So `test_a_listing_with_no_ticket_link_still_takes_the_same_event_seen_with_one` and `test_a_hidden_listing_takes_the_sighting_and_stays_hidden` will find the sighting asked about, not attached. `test_a_removed_listing_is_not_brought_back_under_a_new_id` passes only through the "ask" path. Suggested fix: default the title to "Amapiano Rooftop Party" (the 2.5-hour test already uses it), then run `tests/test_writer.py` on Postgres.
4. [minor] services/discovery/src/discovery/writer.py:638 The ticket-link backstop "for rows outside the window" never fires for live, hidden or removed rows. A row outside the 1-day window is more than 24 hours away, and `_existing_event_by_ticket` drops anything more than 3 hours away, so the backstop only ever reaches `candidate` rows. `test_the_ticket_link_lookup_backs_up_a_row_the_window_did_not_read` passes only because its stand-in window returns nothing for a row at the very same start. This is not a regression: the old code had the same 3-hour limit. Suggested fix: make the backstop the unconditional takedown check of finding 2. Change the test so its row is one the real window query would not read, or say plainly that the backstop is the takedown guard.
5. [minor] services/discovery/src/discovery/writer.py:908 In `_candidate_fields`, `_suggested_live_match` filters out removed and held listings. But the ticket-link fallback on the next line can return that same removed or held listing as `match_id`. The console then suggests merging a queued sighting into a taken-down listing. Suggested fix: apply the same removed and `_held` filter to the fallback.
6. [minor] services/discovery/src/discovery/writer.py:625 When a sighting matches both a live listing and a removed one as "same", it is refused, every time. That happens when staff removed a duplicate listing, the normal way to delete one. The sighting then never joins the live listing, and its source is never added. I confirmed this with the stand-in writer. Suggested fix: refuse only when one of the matches is `_held` (a takedown). Drop plain removed rows from the match when a live or hidden one remains.
7. [minor] services/discovery/src/discovery/dedupe.py:504 `_event_page` trusts any `/e/<slug>` or `/events/<slug>` path as one event's page, and then titles are never compared. Some sites put a venue's or organiser's page under that path, for example `tix-a.test/events/kilele-rooftop`. There, "Jazz Brunch" at 10:00 and "Sunset Yoga" at 11:00 at one venue merge (attack A3f). This needs one shared link on two unlike events, so it is an edge case. Suggested fix: with a sure link key and titles under 0.6 alike, ask rather than merge.
8. [low] services/discovery/src/discovery/dedupe.py:477 `facebook.com` and `instagram.com` are generic hosts, so `facebook.com/events/<id>` is never a sure key, though it is one event's page and a common source in Nairobi. This loses true merges but never makes a wrong one. Suggested fix: treat `facebook.com/events/<id>` as an event page.

Tests: pass
Verdict: fix needed

## Round 1's six majors

| # | Finding | Fixed? | Behind it |
| --- | --- | --- | --- |
| 1 | two shows of one night 2.5 h apart merge (A1) | yes | A1 now "ask" ("over 90 minutes apart"). s06 (1 h) still merges. Exactly 90 minutes still merges (the rule is "more than 90"). |
| 2 | a sure key ignores session words and the gap (A2, A10) | yes | A2 "apart" (named sessions on one page); "(Early Show)" against a plain title on one page is "ask"; A10 "ask". |
| 3 | organiser, link-in-bio or chat links as sure keys (A3, A3b) | yes | A3, A3b, A3c, A3d and a `/whats-on/` feed link stay apart. Edge case left: finding 7. |
| 4 | chains through a third record (A4, A5, A9) | yes, but too strict | A4, A4b, A5 and A9 never chain. The same guard now splits true live groups (finding 1). |
| 5 | `match_live_event` not wired into the live writer | yes | `_publish_event` and `_candidate_fields` use it; an "ask" is not published, is queued once, and names the listing as `suggested_match_id`. Tested with stand-ins only; the SQL has never run (see below). |
| 6 | removed or taken-down listings could come back | partly | Refused when the matcher sees them, also inside an "ask"; a hidden listing takes the sighting without being shown. Gap: finding 2. |

Fix1 also took finding 7 (an "ask" reaches a person, PostGIS calls qualified): fixed. Finding 11 (comment wording): fixed. Findings 8, 9 and 10 were left by design. The fix did not make them worse.

## Attacks re-run (made-up venues and acts; against 00d854a2)

| # | Case | Result |
| --- | --- | --- |
| A1 | same title and venue, 19:00 and 21:30, no link | apart, asked (right) |
| A2 | "(Early Show)" and "(Late Show)" on one ticket page | apart (right) |
| A3 / A3b | organiser page / link-in-bio as the link, unlike titles | apart (right) |
| A3f | `/events/<venue-slug>` as the link, unlike titles, 1 h apart | merged (wrong, finding 7) |
| A4 | four sessions 2 h apart | four events, asked (right) |
| A4b | four sightings 1 h apart | two pairs, ends never together (right) |
| A5 | two far branches and a name-only post | 1 and 2 never together (right) |
| A7 | 23:30 and 00:30 next day | merged (right) |
| A8 | same moment, one source in UTC | merged (right) |
| A9 | weekly series on 1 and 8 Dec and a dateless sighting | the two dates never together (right) |
| A10 | two slots on one ticket page, 2.5 h apart | asked (right) |
| A10-1h | two slots on one ticket page, 1 h apart | merged (cannot be told from doors and show; not new) |
| A11 | keep-apart a and b, then c with the same link | a+c, b apart, b-c asked (right) |
| T1 | live ticket site + venue site, then a venue-less post with the link | split, live item back to pending (wrong, finding 1) |
| T1b | the same with a dateless post | split, live item back to pending (wrong, finding 1) |
| W1 / W1b | held / removed listing, same venue-page link, unlike title | new listing published (wrong, finding 2) |
| W2 | sighting "same" as a live and a removed listing | refused (finding 6) |
| W3 | "same" as a live one, "ask" against a removed one | attached to the live one (right) |
| W4 | sighting with no map point and no place, venue text only | attached by venue name (right) |
| W5 | no start | not published, as before (right) |

## Labelled set

- Still 30 "same" and 30 "different" (`test_the_set_has_60_made_up_pairs_30_of_each`). No label changed. The attacks and groups sit in their own keys, outside the 60.
- s17 keeps its label "same"; only its expected outcome moved from "merge" to "ask". That is right. Two sightings on one ticket page, with identical titles, 2 hours apart, cannot be told apart from two slots of that page (A10). A person deciding is the safe outcome, not a label changed to pass.
- Result: 0 of 30 wrong merges, 27 of 30 true merges: exactly at the bar. Any future rule that sends one more true pair to a person fails the goal.

## Writer SQL against the migrations (read, not run)

- `events.performers` (text[]), `venue_location` (`extensions.geography(Point, 4326)`), `listing_status` (`candidate`, `live`, `hidden`, `removed`), `place_id`, `venue_text` and `ticket_url_normalised` all exist (`20261130100300_b08_04_events.sql`). `extensions.st_y(venue_location::extensions.geometry)` matches the writer's existing use.
- The role `tonightly_discovery` may select, insert and update `events` and update `discovery_items`. It has a `using (true)` policy, so it reads hidden and removed rows, and it may insert into `discovery_queue` and `discovery_history`. `decision = 'queue'` and `visibility = 'pending'` pass the check constraints.
- `_events_near` has no city filter and covers every status. No index serves it (`events_live_starts_idx` covers live rows only), so each sighting scans `events`. That is fine at launch size; worth an index later.
- Not run: no Postgres with PostGIS and pgvector here (Postgres 16 is installed; PostGIS, pgvector and Docker are not). Risk: the 4 new Postgres tests and `_events_near` have never run on a database. Two of those tests are expected to fail as written (finding 3).

## Checks that ran

- From `services/discovery`: `timeout 900 uv run pytest -o addopts="" -q tests/test_event_matching.py tests/test_writer.py tests/test_writer_live_match.py tests/test_clean_and_score.py tests/test_review_regressions.py tests/test_review_round1.py tests/test_store_freshness_takedown.py tests/test_merge_review.py tests/test_adapters.py tests/test_b26lite.py`: pass, `250 passed, 76 skipped, 4672 warnings in 2.57s`. It printed `event pairs: wrong merges 0 of 30; true merges 27 of 30`. The 76 skips are the Postgres variants: not run.
- Attack scripts (scratch only, not committed): `dedupe`, `event_verdict`, `find_live_match`, the stand-in `LiveWriter` from `test_writer_live_match.py`, and a two-night SQLite store run for T1 and T1b.
- No lint or typecheck (the package has none). No GitHub Actions or CI. No network fetches.

## Rules

- Hard rule 1: no new scraping or fetching. The takedown rule has a gap (finding 2).
- Hard rule 2: the fixtures and attacks use made-up venues, acts and links (`*.test`). One attack fixture uses `wa.me/254700000000`, a placeholder number of zeros, not a real person's.
- No `main` change. No secrets, no hard-coded paths in the fix.

## To close round 2 (one fix, one targeted check)

- Files: `services/discovery/src/discovery/dedupe.py` (`pair_ok`), `services/discovery/src/discovery/writer.py` (`_publish_event`, and the `_candidate_fields` fallback for finding 5), `services/discovery/tests/fixtures/event_pairs.json`, `services/discovery/tests/test_event_matching.py`, `services/discovery/tests/test_writer_live_match.py`, `services/discovery/tests/test_writer.py` (title, finding 3).
- Check: the targeted pytest line above passes, with the new T1 and T1b group tests and the two takedown tests, still at 0 of 30 wrong merges and at least 27 of 30 true merges. Then run `tests/test_writer.py` once on a Postgres built from `supabase/migrations`.
