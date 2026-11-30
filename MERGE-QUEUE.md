# Merge queue (server orchestrator)

Kept by orchestrator 3 on `jenga-cloud` while the Mac is closed. Branches listed as **Reviewed, ready to merge** have had an independent review on the server, fixes pushed to the branch, and their checks run. The Mac merges them into `main` in the order below (pattern in `HANDOVER-ORCHESTRATOR-2026-11-30.md`). Newest status lines first.

## Status lines for Nilay

- 30 Nov, 15:45 EAT: Started D12 at your request: pitch deck v2 and a product deck (screens and flows as phone mockups, free-licence photos, smooth animation), Opus, window tn-deck-v2, branch `oracle/tonightly-deck-v2`. Both publish as new private links; the old deck stays as it is. Six build sessions now running (the server cap).
- 30 Nov, 15:40 EAT: B14 (Plan) and B15 (Ask) are reviewed and ready to merge. Independent Opus reviews found no blockers; B14 had 2 majors and B15 had 3, all fixed and tested. Usage 70% weekly, rising about 6 points an hour. I am saving the room left for reviewing B13, B17, B26 and B27 as they finish, so no new session this tick (B28 Tilly go-live is next when room allows). plan/13: waiting for v2 from the Mac; the draft's pause list is not acted on.
- 30 Nov, 14:55 EAT: Took over on the server. Usage 66% weekly. Launch hold still on: no new workstreams started. Your decision "keep Maybe" is in #38 on main (In / Maybe / Pass; B14 already builds it). B14 (Plan) and B15 (Ask) are done: independent reviews starting now. Still building: B13, B17, B26, B27, B16.

## Queue

| Order | Branch | Workstream | Review | Checks | State |
| --- | --- | --- | --- | --- | --- |
| 1 | `oracle/tonightly-m-plan` @ 28d7c0a | B14 Plan, Pitch, Huddle, booking (mobile) | Opus merge review: 0 blockers, 2 majors fixed (release-build booking words; It's on during a quick re-vote), 7 of 12 minors fixed | mobile lint, typecheck clean; tests 118/118 (Plan 46); merges cleanly with main | **Reviewed, ready to merge.** Mac device check (Maestro F-4, F-5) still owed or to be waived |
| 2 | `oracle/tonightly-m-ask` @ d4c0502 | B15 Ask and Tilly chat (mobile) | Opus merge review: 0 blockers, 3 majors fixed (unchecked diet web finds marked halal; B04 answer shape `requestId`; Android voice notes in AAC), 4 of 7 minors fixed | mobile lint, typecheck clean; tests 127/127 (Ask 55); merges cleanly with main | **Reviewed, ready to merge.** Saved screenshots in `dev/shots` show the old halal web finds (out of date) |

## Running on the server (`tmux -L orch`)

| Window | Workstream | Branch | Note |
| --- | --- | --- | --- |
| tn-m-hub | B13 Tonight, Explore, place, event | `oracle/tonightly-m-hub` | review round 1 fixes pushed |
| tn-m-me | B17 Takes, Seen, Me, settings | `oracle/tonightly-m-me` | hand-over written; in review |
| tn-discovery-live | B26 Discovery go-live | `oracle/tonightly-discovery-live` | building |
| tn-vendor-import | B27 Vendor import, kill switch | `oracle/tonightly-vendor-import` | review round 2 fixes pushed |
| tn-deck-v2 | D12 Pitch deck v2 and product deck | `oracle/tonightly-deck-v2` | started 15:45 EAT at Nilay's request; owns `design/deck/v2/`, `design/product-deck/` |
| tn-m-night | B16 The night and Square up | `oracle/tonightly-m-night` (built on B14) | started before this session; merge after B14 |

## Notes for the Mac merge

- B16 branch starts from B14's last commit: merge B14 first; any fixes pushed to B14 in review must be merged into B16 too.
- Keep Maybe: already folded into #38 on main (a360445); nothing extra on this branch.
- B14 and B15 both touch `apps/mobile`; merge B14, then B15, then rerun mobile tests.
- Minors left open are listed in each branch's STATUS.md "Merge review (server orchestrator)" paragraph.
- The repo is now public on GitHub (orchestrator note to sessions): nothing secret or personal in any branch.
