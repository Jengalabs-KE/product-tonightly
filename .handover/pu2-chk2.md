# Hand-over: pu2 chk2 (targeted check 2)

Status: finished
Model and effort: opus, high
Branch: claude/pu2-chk2-a1-n4m12u (from oracle/pu2 at 456a4d3)

What I did: checked fix2 (`e338723..456a4d3`) against round 2's two majors. Report: `.review/pu2-c2.md`.
- Major 1 (Tilly's event reads skip the source switch): fixed. All four queries call `private.event_is_live`
  (`ask/catalog.ts:339`, `:349`, `:381`; `ask/stream.ts:87`). The service role can run it (b08_14 grant).
- Major 2 (plans keep a switched-off place for good): fixed. `plan_kept_place` is limited by plan state, the
  12-hour window, the winning or still-open pitch, live bookings and members not "out". Search, nearby and
  trending filter `listing_status = 'live'`.
- One new minor: the booking end-state list in `plan_kept_place` leaves out `released`. A released hold keeps the
  place for plan members until the plan ends. It goes to OPEN-ITEMS.md.

No major is left open.

Tests: the admin unit tests pass (86/86). The migration parses (pglast, 33 statements, 8 bodies). The Tilly event test
and every database test could not run here (no Docker or Supabase). They are owed to the server gate and listed in
the report.

Files changed: `.review/pu2-c2.md`, `.handover/pu2-chk2.md`.

## Founder said

Nothing.
