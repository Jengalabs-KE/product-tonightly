# Hand-over: ps2013lf, review round 1

Status: finished
Model: opus (Opus 5.5), effort: high
Branch: claude/ps2013lf-rev1-a1-w98gy4 (starts from oracle/ps2013lf at c8a1c43d)

Result: fix needed. 5 findings: 1 blocker, 1 major, 2 minor, 1 low. Tests: fail. The full report is `.review/ps2013lf-r1.md`.

- Blocker: the pt41 clash is real. ps2013's `admin_takedown_act` (20261209120000) replaces pt41's (20261208140100) with the older copy, so any action on a takedown request that names an album photo raises. On the throwaway merge with main, `apps/api/test/contract/album.test.ts` fails 1 of 15 with `a target must be a place, an event or a thing to do`. The exact fix is in the report and matches the builder's list.
- Major: `admin_takedown_item`'s `pending` check does not count an album photo still up, so a request naming a photo and an item can close while the photo is shown.
- The task's own change is sound: review-fixes 34/34, submissions 19/19, drill 172 ok plus the 3 known ps209 TODOs, pt41 SQL test 19/19. Without `for share` the race tests fail as they should (2 of 3), so they test the change. No deadlock or isolation problem found in `queue.ts`.

How the tests ran: this session started Docker and a local Supabase stack from a scratch worktree holding the merge with `origin/main` (never committed or pushed), added pgTAP to that local database for the SQL files, built `@tonightly/geo` and `@tonightly/huddle-engine` for the API tests, and built `tonightly_api_test` with `apps/api/scripts/test-db.sh`. The stack, the worktree and the Docker daemon I started are stopped or removed.

## Founder said

(nothing in this session)
