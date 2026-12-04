# Hand-over: plmn02 rev1 (review round 1, link-out visitor)

Status: finished
Model: opus, effort: high
Branch: claude/plmn02-rev1-a1-albwhc. The session assigned this name. It started from oracle/plmn02 at 58622bb. No earlier attempt's branch was merged.

## Result

Report: `.review/plmn02-r1.md`. Round 1: 7 findings: 0 blockers, 1 major, 4 minor, 2 low. Tests: pass. Verdict: fix needed.

- Major (finding 1): the new day-keyed `accountId` uses the UTC day, but counting uses the listing's local day (Nairobi). A signed-in person who taps the same listing twice in one Nairobi day, before and after 03:00, now counts twice. On main they counted once. A throwaway test confirmed it on this branch and not on main.
- Minor (finding 2): a `v` minted one UTC day and a Bearer tap (or a fresh `v`) the next UTC day no longer agree, so the person counts twice. Also new with this change; not live yet, because nothing mints `v`.
- The other minors: the hand-over's reason for leaving fix finding 2 is wrong (a clean-up already runs on every tap, in pg-store.ts:28); no test was added, though one without a database was possible; and the shared-link case of fix finding 1 still stands under fix finding 3.
- Lows: a stale cookie sentence in linkouts/index.ts:41 (already on main), and one comment word.

## The three fix findings

1. `v` id the same for ever: fixed in part. The id now holds the day. No cookie is read or set. But the change brings in review findings 1 and 2.
2. Keyed hash of day, IP and user agent: left, and fairly so. The reason given ("needs a clean-up job") is wrong: one exists. Rows stay up to three local days and are deleted only on the next tap.
3. `v` always wins (undercounting): left for Nilay. This is fair: it is a product rule, and the test at linkouts.test.ts:272 records it as intended.

## Tests

- Typecheck (apps/api, after building geo and huddle-engine): no errors.
- linkouts.test.ts with `TEST_DB_REUSE=1`: 29 of 29 passed (the file uses an in-memory store; no database needed).
- linkouts-db.test.ts: NOT run (needs Docker); left for the server's database gate.

## Next

A fix round for finding 1 (and 2 with it). The fix brief must allow `apps/api/test/contract/linkouts.test.ts`, so the fix can come with its test.

## Founder said

Nothing.
