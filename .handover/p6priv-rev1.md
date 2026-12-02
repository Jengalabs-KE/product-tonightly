# p6priv rev1: hand-over

Status: finished
Model and effort I ran as: Opus 5.5 (claude-opus-5-5), high
Kind: review, round 1, cloud session (fresh, did not write the code)

## Result

Verdict: fix needed. 2 majors, 2 minors that need action, 1 minor for the integrator, 1 low. Full list in `.review/p6priv-r1.md`.

- Major 1: after the first few minutes, a person cannot cancel a pending deletion, though the screen says "sign in again to keep it" for 7 days. Sign-in answers "No such account" and refresh ends the session. The web then signs them out when the 15-minute token expires. The account is deleted on day 7 whatever they do.
- Major 2: a staff member's "download my data" holds other people's words, for example the note on a report they decided. The export takes every staff-decision column.
- The rest work as promised. After the sweep, the deleted account leaves no ID, name, handle, bio or chat text in any table. A normal member's download holds only their own data, and a plan-mate's IDs show as "[another person]". Plans and night pages are untouched. Nothing was spent: no new dependencies, no paid services.

## Was round 1 earned (decision 144 (6))

- Brief with "Done when" and a test per edge case: the brief is not in this repo (it is not in briefs/), so I could not read it directly. The build hand-over's self-check quotes four "done when" lines, each with a named test. I take it as present.
- Full tests and lint run, with output in the hand-over: yes, for api and web (typecheck, lint, test) plus the consumer test config. That is the lean run rule 11 asks for.
- Self-check against the brief, with known limits: yes. The builder named the sign-in problem behind major 1 as a known limit, but rated it a follow-up. I rate it major because the promised grace period does not work in normal use.

## What I ran (on oracle/p6priv at 68d0697, scratch worktree, local Supabase stack in Docker)

- pnpm install --frozen-lockfile: done
- built workspace dependencies of api and web (pnpm --filter "@tonightly/api^..." --filter "@tonightly/web^..." run build): done
- pnpm --filter @tonightly/api typecheck: pass; lint: pass
- pnpm --filter @tonightly/web typecheck: pass; lint: pass
- pnpm --filter @tonightly/api test: 15 files, 157 tests passed. The test database was a copy of the stack's fully migrated database (the CI template path). The session's environment had a stray TEST_DATABASE_URL pointing elsewhere, so I unset it.
- pnpm --filter @tonightly/web test: 13 files, 139 tests passed
- web consumer test with its own config: 1 file, 29 tests passed
- Throwaway probes against the live routes (not committed): staff export leak (confirmed), refresh after a deletion request (401, confirmed), other-device session on the privacy routes (401 on all three), forged bodies (400 x3), a plan-mate's ID in the export (replaced), suspended account (export and delete allowed; suspension kept after cancel).

No GitHub Actions run. No main changes. Report only, no fixes.

## Founder said

(nothing)
