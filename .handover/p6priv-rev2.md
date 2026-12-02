# p6priv rev2: hand-over

Status: finished
Model and effort I ran as: Opus 5.5 (claude-opus-5-5), high
Kind: review, round 2, cloud session (fresh, did not write the code)

## Result

Verdict: fix needed. 1 major, 2 minors, 1 low. Full list in `.review/p6priv-r2.md`.

- Round 1 major 1 (cannot cancel after the first minutes): fixed by the fallback round 1 allowed. The screen and README now say the undo lasts a few minutes. Two minors remain: "write to support" has no address and no staff tool behind it, and "a few minutes" can be about one minute.
- Round 1 major 2 (staff exports hold other people's data): only partly fixed. The new test passes, and fails when the fix is taken out, so it tests the change. But the history sections still leak. A moderator who removes a Take gets the author's full Take in their own download. A venue owner who replied to a Take keeps its text in their download after the author deletes it. Both were checked live with throwaway probes (removed, not committed). This is the 1 major.
- The fix touched only the privacy files and its own hand-over. Plans and night pages are untouched. No new dependencies, nothing paid.
- Round 1 minors 4, 5 and 6 were not touched by the fix (as its hand-over says). They go to OPEN-ITEMS with the minors above.

## Was round 1 earned (decision 144 (6))

Round 1 already checked this. The brief is not in this repo. The build hand-over pastes full test output for api (157 tests), web (139) and the consumer test (29), with a self-check and known limits. The fix hand-over did NOT run its test (no Docker in its container). I ran it here.

## What I ran (on oracle/p6priv at 19fdcbe, local Supabase stack in Docker started in this container)

- pnpm install --frozen-lockfile; built the api and web workspace dependencies
- test database: copy of the stack's fully migrated database (TEST_DB_FROM_TEMPLATE=1, after stopping the stack's realtime, rest, storage, auth and meta containers that held connections); TEST_DATABASE_URL unset
- pnpm --filter @tonightly/api typecheck: pass; lint: pass
- pnpm --filter @tonightly/web typecheck: pass; lint: pass
- pnpm --filter @tonightly/api test: 15 files, 158 tests passed
- pnpm --filter @tonightly/web test: 13 files, 139 tests passed
- web consumer test with its own config: 1 file, 29 tests passed
- red/green on the new staff-export test: fails with the withoutStaffDecisions call removed, passes with it
- throwaway probes (removed): moderator removes a Take, then downloads (leak in takes_history.changed_by); venue owner replies, author deletes the Take, owner downloads (leak); moderator's audit_log section (IDs and categories only, no other person's text: fine)

No GitHub Actions run. No main changes. Report only, no fixes.

## Founder said

(nothing)
