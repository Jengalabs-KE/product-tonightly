Status: finished
Model and effort I ran as: opus (Opus 5.5), high. Headless API-overflow run; no Agent tool used.

What I did: Reviewed `oracle/plg3g` (e198cc8) against `origin/main` (12413b1) to the build brief (plg3g-guest a1 and a3 "Done when"), as a security review of guest tokens. Ran the full checks. Report: `.review/plg3g-r1.md`. Report only; no code changed.

Result: Round 1, 5 findings, 0 blockers, 2 majors, 2 minors, 1 low. Tests: pass. Verdict: fix needed.
- Major 1: the join limit (and the route-class limits) are per IP, but every guest call comes from the guest page's own server, so all guests share one bucket: the 21st join in an hour, site-wide, is refused.
- Major 2: with "approval needed" on, guests are held forever: no route approves a guest, yet the guest is told they are in.
- Minor: older B09 (non-loop) plans are not refused; the hand-over claims the organiser can remove guests (no such route).
- Low: the two error codes cast into `ErrorCode` (builder already lists it).

Round 1 was earned (decision 144 (6)): the brief has "Done when" lines, each with its test; the builder pasted full test and lint counts; the self-check against the brief and its known limits are there.

Scope: the branch changes only the 20 listed paths plus the builder's hand-over. The files from `oracle/p12life` and `oracle/p11schema` were reviewed only where the guest module depends on them (engine counting, member join and vote rules, G2 guest table and `guest_plan_card`); they have their own review rounds.

Checked and fine:
- Token: 24 random bytes, only its SHA-256 stored, looked up with the plan id, so plan A's token finds nothing on plan B; bad header format is 401 on reads too; link codes are 10 characters (about 60 bits).
- No phone numbers, last names, member ids or who-voted-what in the card; first names only to a guest who is in and approved, matching G2's `guest_plan_card` and `plan_guest_names`.
- Plan row locked before every change and before the full-plan count; link off and closed statuses refuse as the contract says.
- The engine (huddle-engine v2 `voters`, loop.ts) counts only approved guests who are in, so an out guest's votes stop counting for the winner as well as on the card.
- RSVP exception: I confirm it. Members get the same rule (plans/routes.ts `joinPlan` and `setMyState` accept locked, booking and booked loop plans), so guests on an RSVP plan match members.
- Simple mode, open mode and out-guest vote rules match the contract text; pitch must be active and on this plan.

Tests run (my own database `tonightly_plg3g_rev1` on the server's Supabase stack, built with `apps/api/scripts/test-db.sh` from all 46 migrations, dropped afterwards; heavy commands through the gate):
- `pnpm install --frozen-lockfile`: installed; ends with ERR_PNPM_IGNORED_BUILDS (expected).
- `pnpm --filter @tonightly/geo --filter @tonightly/huddle-engine build`: Done.
- `pnpm --filter @tonightly/contracts typecheck`, `lint`: pass. `test`: `Tests  8 passed (8)`.
- `pnpm --filter @tonightly/api typecheck`, `lint`: pass.
- API full suite, `vitest run` in apps/api: `Test Files  21 passed (21)`, `Tests  240 passed (240)`.

What is left: the builder fixes the two majors; round 2 reads those fixes. Minors and the low go to OPEN-ITEMS.md if the next round has no blocker or major.

## Founder said
nothing
