# Check: pex12, check 2

Event matching v2: sure keys, matching against live events, "sources disagree" goes to a person, a labelled set of 60 pairs.

Read: only the fix2 diff `git diff 083e328a..6e97ff11` (dedupe.py, writer.py, three test files, event_pairs.json), against the 2 majors of round 2 (`.review/pex12-r2.md`) and the fix hand-over (`.handover/pex12-fix2.md`).
Checker: a fresh session that did not write this code. Report only; nothing was fixed.

Check: 2
Fixed: 2
Still open: 0
1. [minor] services/discovery/src/discovery/dedupe.py:600 `pair_ok` lets in more than "a missing fact". With no verdict it returns True whenever there is no time or venue contradiction, and that includes pairs where every fact is known and only the titles disagree (same venue, starts within 90 minutes, titles under 0.6 alike). Real example (K1, made up): one ticket-site page `tix-a.test/e/kilele-sunday` sells a venue's whole Sunday. A ticket listing "Sunday Jazz Brunch" 11:00 holds it; a promoter's post "Watercolour Painting Class" 12:00 at the same venue links it; the venue's own site lists "Watercolour Painting Class" 12:00 with no link. Brunch and post merge on the shared event-path link (round 2's finding 7), the post and the venue listing merge on title, and brunch against the venue listing has no verdict. Before fix2 the venue listing stayed out (order 1: {brunch, post} + {class}; order 2: {brunch} + {post, class}). Now all three are one event in both input orders, so the class disappears into the brunch. It needs one link shared by two unlike events, so it is the round 2 finding 7 edge case made one record wider, not a new way in. The docstring and the hand-over ("only missing facts allow this") overstate the rule. Suggested fix: with no verdict, allow the pair only when a fact is really missing: either start is unknown, or `_venue_relation` is "" (too little to tell). When both starts are known within 90 minutes and the venue is SAME, no verdict means the titles differ: block it. T1 and T1b still join (the post lacks the start or the venue). Tried in a scratch copy only (not committed): adding `if ea.start and eb.start and rel == SAME: return False` after the APART check keeps the targeted test line at `261 passed, 78 skipped`, 0 of 30 wrong merges, 27 of 30 true merges, and puts K1 back to its pre-fix2 result.
2. [minor] services/discovery/src/discovery/writer.py:643 A listing staff hid (hidden, not under a takedown) or a live listing that holds the sighting's ticket link, within 3 hours, and that the date window did read, does not stop a new listing when the titles are unlike and the link is not on an event path. The sighting is published as a second live listing (without the link). Checked with the stand-in writer: hidden holder in the window, "Friday Sounds with Trio Amani" against `kilele.test/jazz`: inserted (W9). The same holder outside the window is attached (W9o). Fix2 did not cause this (the same result at 083e328a) and its hand-over lists the live case as a known limit; it is not a takedown, so it does not reopen major 2. It is a possible duplicate, and for a hidden row it goes against the `_events_near` promise "one staff hid must not be listed twice". Attaching outright would bring back round 1's organiser-link merges (A3), so suggested fix: when the window read the link holder, it is live or hidden, within 3 hours, and the matcher found nothing, send the sighting to a person (`_ask_which_listing` with that listing) instead of publishing.
3. [minor] services/discovery/src/discovery/writer.py:637 The takedown guard keys on the one row that holds the ticket link. In a weekly series the writer strips the link from every later date (`cols["ticket_url"] = None`), so a later date that is removed or under a takedown holds no link. A sighting of that very date with an unlike title and a non-event-path link is published again (W7: 12 Dec date held, link held by the live 5 Dec date: inserted). The same happens for any held listing without a link. This is the matcher's title limit, outside round 2's major 2 and unchanged by fix2 (same result at 083e328a), but it is a second way round "honour takedowns" in a narrower case. Suggested fix: in `_publish_event`, when the matcher finds nothing but the window holds a removed or held row at the same place within 90 minutes, ask a person rather than publish.
4. [minor] services/discovery/src/discovery/writer.py:562 The link lookup uses the database's normalised link, which catches a query string, `www.`, `http` against `https`, a fragment and trailing slashes (checked: all the same key). It does not catch an upper-case scheme (`HTTPS://`), a mobile host (`m.`), an explicit port (`:443`), `/index.html` or leading spaces. A source that writes the link that way gets past the guard. Edge case, and the same normaliser the unique index uses. Suggested fix: trim and lower-case the URL before the regex in both the generated column and the query, or normalise in Python with the same `norm_url` the matcher uses.
Tests: pass

## The 2 majors

| # | Round 2 major | Result | Proof |
| --- | --- | --- | --- |
| 1 | `pair_ok` treated "no verdict" as "different", so a dateless (T1b) or venue-less (T1) post split a live event back to pending | fixed | `pair_ok` now blocks only on "ask", "apart", no verdict with both starts known and more than 90 minutes apart, or venues APART. `test_a_post_missing_a_fact_joins_the_event_instead_of_splitting_it[T1b, T1]` (both input orders) and `test_a_live_event_stays_live_when_a_later_post_misses_a_fact[sqlite-T1b, sqlite-T1]` (two-night store run, same item ID, still `live`) pass. On the old `dedupe.py` all four fail. A4, A4b, A5, A9 and keep-apart group tests pass unchanged, in both orders. |
| 2 | a sighting sharing the link of a removed or held listing, unlike title, non-event-path link, was published as a new live listing | fixed | `_publish_event` now runs `_existing_event_by_ticket` before any insert whenever the matcher found nothing, and refuses a removed or held holder. The insert is reached only on that branch (an "ask" returns, a "same" attaches), so every insert path is covered. The two new tests pass and fail on the old `writer.py`; `test_the_unlike_title_sighting_is_not_matched_by_the_matcher_alone` shows the guard is what refuses. |

## Attacks (made-up venues, acts and links; throwaway scripts, not committed)

Loosened `pair_ok`, each in both input orders:

| # | Case | Result |
| --- | --- | --- |
| D2 | two shows 19:00 and 21:30 at one venue; dateless post with the early show's link; late show from the venue site, no link | {early, post} + {late}: right |
| D3 | two events 70 min apart, unlike titles; venue-less post with A's link and C's title | {A, post} + {C}: right (the post cannot reach C without a venue) |
| D4 | weekly series 12 and 19 Dec on one link; dateless post | the two dates never together: right (the post joins one date or the other by input order, as before) |
| D5 | same title and time at two far venues; venue-less post with one's link | far venue stays apart: right |
| D6 | two venues known only by different names (relation "", not APART); venue-less post | stays apart: right |
| K2 | K1 with the post missing its venue | {brunch, post} + {class}: right |
| K3 | "Jazz Night: Trio Amani" 19:00 and "Jazz Night: Kofi Quartet" 20:20 at one venue; dateless post | stays apart ("ask"): right |
| K1 | one Sunday page selling brunch and a class; class post with the page link; venue site lists the class | all three merged: wrong (finding 1) |

Takedown guard (stand-in writer from `test_writer_live_match.py`; sighting "Friday Sounds with Trio Amani", link `https://kilele.test/jazz`):

| # | Case | Before (083e328a) | Now |
| --- | --- | --- | --- |
| W1 | removed holder, in the window | published | refused |
| W1 | live but held holder, in the window | published | refused |
| W1 | hidden and held holder, in the window | published | refused |
| W1o | each of the three, outside the window | refused | refused |
| W2 | removed holder with no start | refused | refused |
| W3 | removed holder 179 / 180 min earlier | refused | refused |
| W3 | removed holder 181 / 210 min earlier (series date) | published | published (right) |
| W4 | sighting with no start | not published | not published |
| W5 / W6 | the matcher finds a live L-2; held L-1 holds the link | attached to L-2 | attached to L-2 (no insert) |
| W7 | held later series date without the link | published | published (finding 3) |
| W8 / W9 | live or staff-hidden holder in the window | published | published (finding 2) |
| W9o | staff-hidden holder outside the window | attached | attached |
| link spellings | `www.`, query string, fragment, `http`, trailing slashes | | same key (right) |
| link spellings | `HTTPS://`, `m.`, `:443`, `/index.html`, leading space | | different key (finding 4) |

## Labelled set

- `event pairs: wrong merges 0 of 30; true merges 27 of 30` (printed by the test run below). At the bar, not above it.
- No label changed: the 60 pairs are untouched; fix2 adds a new key `one_event_groups` (T1, T1b) outside them. `test_the_set_has_60_made_up_pairs_30_of_each` passes.

## Do the new tests fail without the fix

Yes. In a scratch worktree at 6e97ff11 with `dedupe.py` and `writer.py` put back to 083e328a: `8 failed, 110 passed, 3 skipped` for `tests/test_event_matching.py tests/test_writer_live_match.py`. The 8 are the four T1/T1b tests, the two takedown tests and the two console-suggestion tests.

## Checks that ran

- From `services/discovery`: `timeout 900 uv run pytest -o addopts="" -q tests/test_event_matching.py tests/test_writer.py tests/test_writer_live_match.py tests/test_clean_and_score.py tests/test_review_regressions.py tests/test_review_round1.py tests/test_store_freshness_takedown.py tests/test_merge_review.py tests/test_adapters.py tests/test_b26lite.py`: pass, `261 passed, 78 skipped`, printed `event pairs: wrong merges 0 of 30; true merges 27 of 30`.
- Skipped: the 78 Postgres variants. No Postgres with PostGIS and pgvector in this session, so `tests/test_writer.py` on a database, `_events_near` and `private.discovery_listing_held` did not run. The writer checks above use the stand-in writer only.
- No lint or typecheck run (the change here is the report only). No GitHub Actions or CI. No network fetches of event sites.
