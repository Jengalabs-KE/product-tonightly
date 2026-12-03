Status: finished
Model and effort I ran as: Opus 5.5, high
What I did: Wrote doc 21, the trending and good-for spec, on top of doc 20 (read from `oracle/pex02`, not copied or merged).
  It has the ten parts the brief names, 12 worked examples, a self-check against `pbp02` and `pbp13`, and 8 open points for the founder.
  I checked every table, function and route name against main, `oracle/pltrend`, `oracle/p10b29` and the `pbp05` facts note.
Files changed: docs/product/21-trending-and-good-for.md (new); .handover/pbp02-spec.md
Tests run and result: none: documents only
Self-check against the brief:
- Every part named in Step 3 is there: parts 1 to 10 are windows, signals, booked out, reason codes, the 10 tags and tag map, evidence families, confidence, the hand-off, the consent map, tables and routes. The doc's own "Self-check" table maps each one.
- 12 worked examples with made-up people and venues: T1 to T4 (trending reasons), G1 to G4 (chips with evidence), A1 to A4 (Asks with a hand-off).
- Doc 21 cites doc 20 for windows, reason codes and the consent map and defines none again. Part 1 uses `ranking.window()` and adds no window. Part 4 adds new codes under doc 20's scheme and reuses `friends.*`, `buzz.label` and `new.this_week`. Part 9 points every personal signal at doc 20 part 6 and adds only non-personal counts.
- Migrations: 12 files on 8 Dec 2026, `20261208120000` to `20261208135000`, named `pbp_01` to `pbp_12`. All are after main's newest (`20261205130000`) and doc 20's last (`20261207125000`). None matches a name on main, in doc 20 or on `oracle/pltrend`.
- Nothing paid. No scraping and no logged-in reading of social sites. Social stays off (official API only, after Meta approval and a legal read). Google-derived text is never evidence.
- This hand-over says Status: finished and is pushed.
Known limits:
- `oracle/pltrend`'s first migration `20261204130000_pltrend_01_trending_now.sql` has the same timestamp as main's `20261204130000_g2_01_group_loop.sql`. That is not this part's file. It is open point 5 in doc 21; the merge seat must rename it.
- The plan's formula needs 9 plain Take picks (or 8 verified) to reach Strong alone, but `pbp46` says "8 Take picks alone can". Doc 21 keeps the formula and says so (open point 3).
- Doc 20 is on `oracle/pex02` (6621173), not main. If its windows, codes or migration names change before merge, doc 21's citations need a recheck.
What is left or risky:
- The advocate should confirm that public counts from plans, bookings and venue replies are covered by the privacy notice (open point 1).
- Friends' sharing setting for saves does not exist in the schema yet (open point 2).
- `pbp32` and `pbp35` have no migration. Their database half is in `pbp33`'s file, so the order of those rows matters (open point 6).
- Next: review row `pbp13`.

## Founder said
nothing
