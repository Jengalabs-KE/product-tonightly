# Review: ps25lf, round 1 (in progress)

Round: 1
Findings: 0
Blockers: 0
Majors: 0
Tests: not yet run
Verdict: in progress

## Checked so far (by reading)
- `ranking.search` in ps25 against main's ps13 copy: the only differences are `ev_explicit`, the default `ev_from`
  (now `c.at`), the start-time condition in the three event candidate lists and the added window in the final
  event filter (meaning-search candidates). Every ps13 `everyday` / `private.is_going_out` condition is there.
  Attributes (`set search_path`, trigram threshold, `hnsw.*`) unchanged.
- Main's migrations newer than cee1baed: only ps13 redefines a function ps25 redefines (`ranking.search`).
  ps25 copies from it. `ranking.feed` in ps25 is pex31's plus ps25's area and age rules; it still reads places
  through ps13's `place_pool` / `nearest_places`, so the going-out rule holds there.
- Library load at the top of the migration, same psql session as the `create function` (test-db.sh applies one
  file per session).
- page.tsx conflict: the hand-over's resolution is right; no other caller of `includeStarted` on main.
