Status: finished
Model and effort I ran as: Sonnet, medium
What I did: Fixed major 1 (S11, 3.3, 2.2 table and example, test 53): use the existing `voices`/`mentions` columns, file `voices` excludes venue and paid partners, '*' rows count the busiest day, `sum(mentions)` dropped.
Fixed major 2 (S15(b), 6.1 row, 6.5 row, test 56, drill 7.4): the item takedown now empties payload, score_parts, reasons, venue_name, events fields, deletes history and cache rows, clears embedding, writes a tombstone; `events.venue_name` renamed `events.venue_text`.
Files changed: plan/20-own-data-import-route.md, .handover/ps03-fix2.md
Wiring files touched: none
Tests run and result:
- `git diff --name-only origin/oracle/ps03...HEAD`: only plan/20 and the hand-over (after commit).
- `grep -n "^## "`: still eight sections (1 to 8).
- `grep -n -E "sum\((voices|mentions)\)"`: prints nothing.
- `grep -n "events\.venue_name"`: prints nothing. Remaining `venue_name` hits are the file-format field (lines 144, 184) and the real `discovery_items.venue_name` column.
- `grep -n -i "count columns|two nullable"`: prints nothing.
Self-check against the brief:
- S11 and 3.3 use existing columns: lines 247 (3.3) and S11 (about 598-617) say no column is added.
- Busiest day, not sum: S11 `greatest(count(distinct voice), max(poster_voices), max(star_voices))`; mentions unchanged.
- Venue and paid partners never in voices: table row `voices` in 2.2, worked case under the example (venue + 2 paid + 1 fan with 3 posts gives voices 1), S11.
- Test 53 now covers one voice on three days earns none, and a self or paid only row earns none.
- S15(b) names payload, score_parts, reasons, venue_name, ticket_url, description, organiser_name, performers, events_history, answer_cache, embedding, tombstone.
- No `events.venue_name`; test 56 and the drill check payload and events_history.
Known limits: `star_voices` is a new signal field inside `refresh_buzz` (not a table column); the builder must add it to `b46_sig`. Test 53's wording says "one voice a day" earns none; the "three own days with voices at or above the minimum" case stays and earns the label.
What is left or risky: nothing outside plan/20. The minors (findings 3 to 11) were not touched.

## Founder said
nothing
