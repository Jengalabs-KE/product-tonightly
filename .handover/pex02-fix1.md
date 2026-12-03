# pex02-fix1: fix round 1 review findings in the Explore spec

Status: finished

What I did: Fixed the round 1 review (`.review/pex02-r1.md`, 20 findings) in `docs/product/20-explore-and-things-to-do.md`. All 8 majors and all 12 minors are answered in the spec. Document only; no code was changed. Branch `oracle/pex02-fix1-mac`, started from `origin/oracle/pex03-rev1-mac`.
Files changed: `docs/product/20-explore-and-things-to-do.md`, `.handover/pex02-fix1.md`
Wiring files touched: none
Tests run and result: document only; gate checks below, all pass.

## Finding, what changed, spec line

| Finding | What changed | Spec line (after the fix) |
| --- | --- | --- |
| 1 major | Part 5 now holds the full refused-host list by family: every Google country domain and short link, Meta, TikTok and X short domains. Checked on every hop. The built reader's eight hosts are quoted and the gap is named as work for `pex47`, `pex82`, `pex39` (and `pex45` for the allow-list), with one test link per family | 364, 384-398 |
| 2 major | Part 1: no collector or look-up session reads a refused host; "own pages" became "own websites"; a social-only operator's facts come from a venue claim, a team member's entry or, later, the official API. The closing line of part 7 now covers collectors and look-up sessions | 110, 114, 117, 639 |
| 3 major | Kept the plan's rule: part 5 defines the allow-list for `read_page` and `check_fresh` (known host kinds plus stored sites), in settings `tilly.reader`. A shared link stays its own route. One open point added (allow-list or block list) | 362-363, 371-382, 434, 454, 483, 582, 777 |
| 4 major | Consent map gets a row for seen history (`ranking.item_seen`, new, under Personalisation). With personalisation off, novelty uses only "new this week" | 198, 206, 509, 570, 636, 780 |
| 5 major | The re-learn job skips anyone with personalisation off; a withdrawal deletes affinity and seen-history rows in the same request; tests named | 504-505, 507, 516, 569-570, 622, 635, 735 |
| 6 major | A sensitive list in settings (`ranking.sensitive`); four taste codes and two friends codes are never built for a sensitive tag, category or venue; a test per code | 306-309, 345, 574, 779 |
| 7 major | Affinity never learns a sensitive tag, category, place or organiser; test named | 518, 569, 635 |
| 8 major | "Takedown and purge" under the tables names every new table, lets the purge path delete from `item_rechecks`, covers removal by item and by venue (with the venue's things to do), and has `pex39` test each | 560, 581, 583, 587-603 |
| 9 minor | No `leftOut` for a Plan: not in the reply, not on the screen. Ask 8 corrected | 245, 259, 348, 624, 743, 748 |
| 10 minor | A `point` is only a map pick or a named place; the device position travels only as `near_me`; positions are stripped before a parsed request is stored | 225, 243-244, 280, 507-508 |
| 11 minor | Rows `pex60` to `pex99` use 13:(MM minus 60); every timestamp is a real time. Also corrected the claim that the plan names no timestamps (see "Found beyond the review") | 527-534, 775 |
| 12 minor | "Tomorrow" is off the switch and out of the `window` values; Tilly reads it as a picked day; Ask 5 corrected; open point added | 5, 159, 162, 165, 222, 703, 776 |
| 13 minor | The weekend ends Monday 05:00 (Tuesday 05:00 with a Monday holiday); Today before 05:00 and from 05:00 to 06:00 defined; 05:00 to 06:00 counts as day | 144, 159-160, 166-167, 171-172, 690 |
| 14 minor | Every one of the 27 codes has a place in a night order and a day order; one reason per group; Asks 1, 3, 4, 6, 7 and 8 corrected to match | 330-344, 653-656, 679, 682, 692, 695, 720, 733-734, 745 |
| 15 minor | What each kind reads for indoor, outdoor, kids and weather; events get `setting` and `kids` in `pex24`; "not known" defined | 199, 209, 322, 539, 563 |
| 16 minor | The intro may state facts from the cards, the reply's `window`, `where`, `weather`, `empty`, `leftOut` (for me only), open-knowledge facts and skipped tools. Intro and pitches are code templates until a model key exists | 366-367, 696, 710, 748 |
| 17 minor | Travel minutes are a straight-line estimate worked out in code (settings; no routing service); the starting point for each `where` is named | 156, 195, 207-208, 580 |
| 18 minor | Ask 2 states personalisation on. Ask 10 runs before live search is on and says what a person reads once it is | 660, 762, 765-766 |
| 19 minor | A table at the top: each plan rule and where the spec keeps it | 12-25 |
| 20 minor | `item_hides` and `place_follows`: owner-only read and write. `ranking.affinity` and `ranking.item_seen`: service-only, read by the owner through the data export | 569-572 |

## Choices I took, each flagged as an open point in the spec

- Finding 3: allow-list defined, as the plan says. Block list instead is a founder decision (open point).
- Finding 1: the careful reading of "Google and Meta pages": YouTube and WhatsApp hosts are refused too (open point).
- Finding 4: seen history is a new per-person table, 30 days (open point; without it novelty is "new this week" only).
- Finding 6: the first sensitive list is a starting list for the advocate to check (open point).
- Finding 13: read the plan's "Sunday midnight" as the end of Sunday's city day, Monday 05:00, and said so in part 2.

## Found beyond the review (not fixed, flagged in the spec's open points)

- The plan file on `origin/oracle/tonightly-explore-plan-mac` names a migration file for six rows, on 6 and 7 Dec (`pex20`, `pex24`, `pex25`, `pex30`, `pex32`, `pex33`), and puts `ranking.explore()` in `pex30`. The spec's part 7 uses its own 9 Dec scheme and puts the Explore function in `pex44`. The spec used to say the plan names none; that sentence is corrected, and the six names are listed under open points. I did not re-number the table or move the function between rows: that changes row ownership and needs one answer from the founder or the row owners before `pex20` starts.

## Gate checks

- `grep -c '^### Ask' docs/product/20-explore-and-things-to-do.md` -> 10
- `grep -c '^## ' ...` -> 10
- Heading list: `diff` of `grep '^#'` before and after the fix -> no difference (same headings, same order).
- `grep -oE '2026120[0-9]{7}' ... | sort | uniq -d` -> empty (no duplicate timestamps). The ten migrations in the part 7 table run 20261209122000 to 20261209125000; the six plan names (6 and 7 Dec) appear once each, under open points.
- `grep -nE '2026120912[6-9][0-9]|12:[6-9][0-9]|24:00' ...` -> empty (no invalid time such as 12:61, and no 24:00).
- `grep -n -i -E 'google page|instagram page|scrap' ...` -> 5 lines, each a refusal:
  17: | No Google page is fetched | Part 5, the refused-host list; ...
  36: ... Refused for Explore and Tilly: no route in this spec fetches an Instagram page, a Facebook page or a Google page ...
  117: **No collector reads a refused host.** ... It is never its Instagram, Facebook, TikTok, X or Google page ...
  472: | Never | Reads a personal account, Stories or anything logged in; fetches the Instagram page itself |
  639: **No route, job, collector or look-up session in this spec fetches a Google page, an Instagram page, a Facebook page, a TikTok page or an X page,** ...
- Reason codes: 27 codes in the part 4 table; the night order lists all 27 (8 time, 2 friends, 5 taste, 1 distance, 2 fit, 2 price, 2 weather, 2 fresh, 1 area, 1 new, 1 buzz). Every reason sentence in the ten Asks was re-checked against the order.
- `grep -n -i tomorrow ...` -> 8 lines: the switch note (162), the edge case (165), the `window` values (222), the sunset sentence wording (303), Ask 5's heading, words and request (699, 702, 703) and the open point (776). None puts Tomorrow on the switch.
- No AI vendor, assistant or model brand in either file (grep for the brand names -> empty). No personal data: venue names in the Asks are made up, as before.
- `.review/pex02-r1.md` not edited (`git diff --stat` shows only the two files).

What is left or risky: the open points above. The spec grew from 674 to 782 lines. Line numbers in `.review/pex02-r1.md` point at the old text; use the table above for the new lines.

## Founder said
nothing
