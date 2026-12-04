# Review: pex12, round 1

Event matching v2: sure keys, matching against live events, "sources disagree" goes to a person, a labelled set of 60 pairs.

Reviewed: `git diff 82737cad a67d42ff` (dedupe.py, test_event_matching.py, event_pairs.json, the build hand-over).
Reviewer: a fresh session that did not write this code. Report only; nothing was fixed.

Round: 1
Findings: 11
Blockers: 0
Majors: 6


1. [major] services/discovery/src/discovery/dedupe.py:373 Two shows of one night merge. Same venue, same title, starts 2.5 hours apart, no ticket link: one record (attack A1: "Comedy Store Live" 19:00 and 21:30). Early and late shows with plain titles are common, and the 3-hour window takes them as one event. The set dodges this: its two-show pairs sit just outside the window (d04 3.5 h, d27 4 h). Suggested fix: with no sure key, starts more than about 90 minutes apart go to a person, not into a merge. s06 (doors and show 1 hour apart) still merges.
2. [major] services/discovery/src/discovery/dedupe.py:351 A sure key ignores session words and the gap inside 3 hours. "Stand-up Saturday (Early Show)" 19:00 and "(Late Show)" 21:30 on one ticket page merge (A2). So do two time slots of one ticket page 2.5 hours apart (A10, "Art Fair Session" 12:00 and 14:30). The session rule only applies without a shared link (d05). Shared ticket pages with time slots are the normal case for shows, tours and kids' sessions. Suggested fix: in the sure-key branch, run `_session_conflict` ("both" means apart, "one" means ask), and send starts more than about 90 minutes apart to a person.
3. [major] services/discovery/src/discovery/dedupe.py:457 Any link that is not one of five paths counts as a sure key, and titles are never compared. A venue's organiser page (`tix-a.test/o/kilele-rooftop`) or a link-in-bio page (`linktr.ee/kilelerooftop`) on two different events at one venue, 2.5 hours apart, merges "Jazz Brunch" with "Sunset Yoga" (A3, A3b). Venues and promoters often give one shared link for everything they run. Suggested fix: a link is a sure key only if the titles are at least loosely alike (0.6 or more), or the link is on a known ticket site's event path. Treat link-in-bio, social profile, chat (`wa.me`) and organiser or venue paths as generic.
4. [major] services/discovery/src/discovery/dedupe.py:526 Chains merge through a third record. The guard only blocks pairs judged "ask" or "apart". It does not block pairs that got no verdict, or that were never compared. (a) Four sessions of one show two hours apart become one event: 10:00 to 12:00 to 14:00 to 16:00, though 10:00 and 16:00 are 6 hours apart (A4). (b) Two far branches of one chain merge through a post that names the venue with no map point (A5). Venue "apart" returns no verdict at line 373, so it is not in `doubt`. (c) A weekly series seen on 1 Dec and 8 Dec merges with a dateless sighting of the same link into one event (A9). The two dates are never compared because they are a week apart in the day buckets (line 550), so no doubt is ever recorded. A whole date of the series disappears from what people see. The hand-over's "no merge can join two doubtful records through a third" is true only for judged pairs. Suggested fix: before a union, check every pair across the two groups with `event_verdict` and allow it only if each is SAME (or a person said same). Test it with three- and four-record groups.
5. [major] services/discovery/src/discovery/writer.py:552 `match_live_event` is not wired. The live writer still matches a new sighting to a live listing by ticket link alone (`_existing_event_by_ticket`). So matching against live events is not live: a sighting of a listed event with no or another ticket link is published as a second listing. Nothing is worse than before, but this goal line is not met. The cause is the brief: its file list named `services/discovery/writer.py (new)`, not the real `src/discovery/writer.py`, which the plan row owns ("writer.py (match part)"). The builder rightly did not touch it. Suggested fix: a follow-up part with `src/discovery/writer.py` in its file list, and a Postgres writer test. Fix findings 1 to 4 and 6 first, or wiring it spreads those wrong merges to live listings.
6. [major] .handover/pex12-build.md:35 The proposed wiring reads only `listing_status = 'live'` rows and drops `_existing_event_by_ticket`. Today a sighting whose ticket link belongs to a removed listing, or one under a takedown, is refused (writer.py:553 to 556). With the proposal, that listing is never read. The sighting is published as a new listing, and step 5 only strips the ticket link. A taken-down event comes back under a new ID, which breaks repo hard rule 1 ("honour takedowns"). A listing staff hid would also be duplicated. Suggested fix: read live, hidden and removed rows in the window. If the match is removed or held, refuse as today. If it is hidden, attach without showing it. Keep the ticket-link lookup as a backstop for rows outside the window.
7. [minor] .handover/pex12-build.md:37 Proposal step 3 does not reach a person. `_held_without_new_source` does not queue anything; it only keeps a held queue item held. An item whose verdict is "publish" and whose live match is "ask" would write a history row and sit nowhere, every run. The console already has the path: `_candidate_fields` sets `suggested_match_id` (writer.py:818 to 821), which still uses the ticket link alone, and the proposal does not mention it. Also, the proposed SQL uses bare `st_y(venue_location::geometry)`, but the writer uses `extensions.st_y(... ::extensions.geometry)` (writer.py:298). Suggested fix: send an "ask" to the console queue with the listing as `suggested_match_id`, use `match_live_event` in `_candidate_fields`, and qualify the PostGIS calls.
8. [minor] services/discovery/tests/fixtures/event_pairs.json:1 The labels are honest (30 same, 30 different, made-up names), but the set is shaped to the code. Every hard negative sits just outside a rule the code uses. Two shows are 3.5 or 4 hours apart, never within 3. Shared links are 24 hours or more apart, or 5 hours (d30), never within 3. Sittings sold on one site get their own links (d13). There is no organiser or link-in-bio link, no dateless "different" pair, and no group of three. Six "different" pairs are a week apart, so the code never even compares them. The 0-of-30 result does not carry over: findings 1 to 4 show 7 plain cases that merge wrongly. Suggested fix: add attacks A1 to A5, A9 and A10 as labelled pairs or triples, and keep the 0-wrong-merges test over them.
9. [minor] services/discovery/src/discovery/scoring.py:286 The person sees "possible duplicate of X (score 0.75)", not the reason. "Sources disagree on the start (Sat 19:00 or Sat 23:30)" exists only in `DedupeResult.review_pairs`, and nothing outside dedupe.py reads it. The person cannot tell which fact to check. Pairs that are more likely two events (d10, different acts) are also called a "possible duplicate". The builder names this limit. Suggested fix: carry the why in `Cluster.possible_duplicates` and print it in the queue reason (or in pex60).
10. [minor] services/discovery/src/discovery/dedupe.py:298 v1 merged a case that v2 now drops without asking. Two place IDs at the same spot, with the same name (a place duplicate not yet merged), now mean "apart", so the pair is neither merged nor asked (A6). v1 fell back to distance and name and merged it. The result is two live listings of one event. Suggested fix: if the place IDs differ but the points are 50 m or less apart and the venue names score 0.8 or more, send the pair to a person.
11. [low] services/discovery/src/discovery/dedupe.py:271 The comment and the hand-over say named sessions, and series dates on one link, "stay apart". That holds only without a shared ticket link (finding 2), and only for dates that are compared (finding 4c). Suggested fix: correct the wording once 2 and 4 are fixed.

Tests: pass
Verdict: fix needed

## Done when (plan row)

| Line | Mark | Behind it |
| --- | --- | --- |
| 0 wrong merges | met on the set; not met beyond it | `test_done_when_no_wrong_merge_and_27_of_30_true_merges`: 0 of 30. Attacks A1, A2, A3, A3b, A4, A5, A9, A10 merge different events (findings 1 to 4). |
| 27 of 30 true merges | met | Same test: 28 of 30. s29 and s30 go to a person by design. |
| undo still works | met (SQLite); Postgres not run | `test_undo_of_an_event_merge_in_the_store_splits_and_stays_split` and the existing pipeline undo test pass. Attack A11: after keep-apart on a and b, a third sighting with the same link joins a, and b-c goes to a person; the kept-apart pair stays apart on the re-run. `test_a_person_keeping_a_pair_apart_wins_over_a_sure_key` passes. |

## Round 1 earned (decision 144 (6))

- A "Done when" with a test per edge case: yes (one test per labelled pair, plus chain, live, undo and keep-apart tests).
- The builder ran the touched tests and pasted the output: yes (`75 passed, 1 skipped`; `218 passed, 72 skipped`). No lint or typecheck setup in the package.
- A self-check with known limits: yes.

## Attacks (made-up venues and acts; run against a67d42ff with `dedupe` and `match_live_event`)

| # | Case | Result |
| --- | --- | --- |
| A1 | same title and venue, 19:00 and 21:30, no link | merged (wrong) |
| A2 | "(Early Show)" and "(Late Show)", one ticket page, 2.5 h apart | merged (wrong) |
| A3 | organiser page as the link, "Jazz Brunch" and "Sunset Yoga", 2.5 h apart | merged (wrong) |
| A3b | link-in-bio page as the link, the same two events | merged (wrong) |
| A4 | four sessions, 10:00, 12:00, 14:00, 16:00 | one event (wrong) |
| A5 | two far branches plus a name-only post | one event (wrong) |
| A6 | same event, one venue under two place IDs, 0 m apart | two events, no question (v1 merged) |
| A7 | 23:30 and 00:30 next day, same title and venue | merged (right) |
| A8 | same moment, one source in UTC | merged (right) |
| A9 | weekly series on 1 and 8 Dec plus a dateless sighting, one link | one event (wrong) |
| A10 | two time slots on one ticket page, 2.5 h apart | merged (wrong) |
| A11 | keep-apart a and b, then c with the same link | a+c, b apart, b-c to a person (right) |
| A13 | live match: series link, sighting 30 min off one live date | attaches to that date (right) |
| A14 | different acts at 19:00 and 21:00, plus an act-less record at 20:00 | a+c, b apart, both questions queued (right) |

v1 compared: findings 1 to 4 were also wrong in v1. So v2 did not add them, but the goal "0 wrong merges" does not hold for them. v1 also merged a shared link up to 24 hours apart, which v2 now sends to a person. The 0.85 title bar now sends titles scoring 0.6 to 0.85 to a person instead of merging them. That grows the queue, but none of those results is wrong. A6 is the one case v1 handled well that v2 now gets wrong.

## Checks that ran

- `timeout 900 uv run pytest -q tests/test_event_matching.py tests/test_clean_and_score.py tests/test_review_regressions.py tests/test_review_round1.py tests/test_writer.py tests/test_store_freshness_takedown.py tests/test_merge_review.py tests/test_adapters.py tests/test_b26lite.py` from `services/discovery`: pass, `218 passed, 72 skipped in 2.29s` (I ran it again with `-o addopts=""` to get the count line; the repo's own `-q` plus `-q` hides it). It printed `event pairs: wrong merges 0 of 30; true merges 28 of 30`.
- The 72 skips are the Postgres variants: not run, needs the database.
- The attack script (scratch only, not committed).
- No lint or typecheck (the package has none). No GitHub Actions or CI.

## Rules

- Hard rule 1: no new scraping or fetching in the diff. The proposed wiring would break "honour takedowns" (finding 6); the code as merged does not.
- Hard rule 2: the fixtures hold made-up venues, titles and acts, and no personal data. I did not check the names against the web.
- No `main` change: the diff touches only the four files above.
