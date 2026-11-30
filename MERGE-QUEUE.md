# Merge queue (server orchestrator)

Kept by orchestrator 3 on `jenga-cloud` while the Mac is closed. Branches listed as **Reviewed, ready to merge** have had an independent review on the server, fixes pushed to the branch, and their checks run. The Mac merges them into `main` in the order below (pattern in `HANDOVER-ORCHESTRATOR-2026-11-30.md`). Newest status lines first.

## Status lines for Nilay

- 30 Nov, 14:55 EAT: Took over on the server. Usage 66% weekly. Launch hold still on: no new workstreams started. Your decision "keep Maybe" recorded as #39 (In / Maybe / Pass; B14 already builds it). B14 (Plan) and B15 (Ask) are done: independent reviews starting now. Still building: B13, B17, B26, B27, B16.

## Queue

| Order | Branch | Workstream | Review | Checks | State |
| --- | --- | --- | --- | --- | --- |
| – | `oracle/tonightly-m-plan` | B14 Plan, Pitch, Huddle, booking (mobile) | Opus, starting | – | Reviewing |
| – | `oracle/tonightly-m-ask` | B15 Ask and Tilly chat (mobile) | Opus, starting | – | Reviewing |

## Running on the server (`tmux -L orch`)

| Window | Workstream | Branch | Note |
| --- | --- | --- | --- |
| tn-m-hub | B13 Tonight, Explore, place, event | `oracle/tonightly-m-hub` | review round 1 fixes pushed |
| tn-m-me | B17 Takes, Seen, Me, settings | `oracle/tonightly-m-me` | hand-over written; in review |
| tn-discovery-live | B26 Discovery go-live | `oracle/tonightly-discovery-live` | building |
| tn-vendor-import | B27 Vendor import, kill switch | `oracle/tonightly-vendor-import` | review round 2 fixes pushed |
| tn-m-night | B16 The night and Square up | `oracle/tonightly-m-night` (built on B14) | started before this session; merge after B14 |

## Notes for the Mac merge

- B16 branch starts from B14's last commit: merge B14 first; any fixes pushed to B14 in review must be merged into B16 too.
- Decision #39 is on this branch (`DECISIONS.md`); `plan/12` GD-16 and TRACKER rows still say In / Pass.
- The repo is now public on GitHub (orchestrator note to sessions): nothing secret or personal in any branch.
