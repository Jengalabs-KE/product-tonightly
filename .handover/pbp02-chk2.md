# Hand-over: pbp02 chk2 (targeted check of fix1b)

Status: finished
Model: opus, effort: high
Branch: claude/pbp02-chk2-a1-v9aie6 (contains oracle/pbp02 at dd74d4f)

## Result

The one major of `.review/pbp02-r1.md` (round 1, rev2) is **fixed**. Report: `.review/pbp02-c2.md` (Check 2, Fixed 1, Still open 0, Tests pass).

- Read only the fix diff (`git diff dd74d4f5^1 dd74d4f5`), `.handover/pbp02-fix1b.md`, and the migrations that prove or break the rule.
- Walked venue hours (Friday 01:00) and venue price (KES 900 a head) through the new rule against the schema. Both land in family 5 and make no Fact.
- The rule can be built from what is stored. The claimed venue's source is the seeded `sources` row `key 'venue'`, `type 'venue'`, `licence_class 'venue'`. Every source's value is kept beside the winner in `place_field_values`.
- Test: `git diff --check dd74d4f5^1 dd74d4f5` printed nothing (pass). Documents only; no suite, no GitHub Actions.

## Smaller notes (not counted; for the next fix or the build)

1. **The step list in part 7 is broken.** The new "Required tests" list (lines 261-267) sits between step 1 and step 2 with no blank line. Rendered, steps 2 to 5 ("Weight each row" through "Pick the level") show as tests 7 to 10. Fix: move the test list below step 5, or add a blank line and a heading.
2. **"Winning source" says too much.** Part 6 row 4 (line 230) and the part 5 bullet (line 215) say family 4 counts a field "whose winning source is not the venue". By `private.licence_rank`, the venue always wins when it has a value. So read word for word, an agreeing independent source never counts. That contradicts the same-value paragraph (line 242) and required test 4. This only takes Facts away, so it lets no venue in. Better wording: "a value from a source that is not the venue".
3. **The fix's stated limit is not real.** The hand-over says no `sources.key` for the claim console is named. The key exists: `venue` (`20261130100200_b08_03_places.sql` line 33). Name it in the rule so `pbp42` and `pbp46` key on `type = 'venue'` or `licence_class = 'venue'`.
4. **A feed the venue pushes** counts as the venue only if it is registered as a `venue`-type source. `sources` has no link from a partner or feed row to a place. Say so in the rule. Otherwise a venue-run feed filed as `partner` would count as independent.
5. **Routes outside the claim (design calls, not holes in this fix):**
   - an owner sending hours or an event as an ordinary user through the submissions form (source `submissions`, checked by a curator);
   - a staff edit made at the venue's request (source `staff`, licence `ours`);
   - a booking-system partner feed whose hours the venue typed in;
   - the venue's own Google or OpenStreetMap entry reaching us through a vendor or open data.

   None of these is a claim, so they do not break build-plan line 1078. Family 6 already accepts the venue's own public page. The rule's list of independent sources does not name `submissions` or `user`, though. Say which bucket they fall in.
6. **Venue events.** Line 246 names only start time and price. The blanket line 215 covers events "alike", so a venue-entered live-music category is covered too. Saying "every field" at line 246 would close the doubt for the place's "3 live-music events" fact. Doc 10 gives the console no event entry today, so the risk is small. G3's "Late Session" (line 545) does not say who entered it. Under the new rule, it is only a Fact if a seller feed or a team check backs its start time.
7. **The date that ages hours (existing issue, not from this fix).** The capture trigger adds a new `place_field_values` row only when a value changes. So `fetched_at` keeps the first-fetch date across unchanged reloads. "Checked within 30 days" needs a last-confirmed date per source row, or stable independent hours go stale after 30 days. This only removes Facts.

## Founder said

Nothing.
