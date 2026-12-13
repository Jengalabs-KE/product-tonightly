# Hand-over: pt26rs rev2 (review round 2)

Status: finished
Model: opus, effort: high
Report: `.review/pt26rs-r2.md` (0 findings, 0 blockers, 0 majors; verdict clean; Tests: pass)

## What I reviewed
- The fix diff `git diff 4546d253 oracle/pt26rs` (head 78d8a3b0): `packages/ranking/test/db/chips.test.ts` and `.handover/pt26rs-fix1.md`.
- Every expected list in `chips.test.ts`, checked against `ranking.search` in `supabase/migrations/20261209120000_pt26_vibe_tags.sql`, `private.is_going_out` (ps13) and the client's filter mapping in `packages/ranking/src/client.ts`.

## Round 1 major: fixed
- `find({})` (goingOut sent) and `find({}, false)` (goingOut not sent) both give A, B, D. With no category, `everyday` is false, so the browse branch and the final filter drop C (category `other`).
- `find({ categories: ["other"] }, false)` contains C. `everyday` is true, and with no goingOut, C passes the chip branch and the final filter. A, B and D are dropped, because their categories are not in `cats`.
- If the going-out default were removed, line 107 would fail: C would come back without goingOut.
- The header and test name now state main's rule. Nothing else changed.

## The `find` helper change
- The old `goingOut: boolean | undefined = true` turned `undefined` into `true`. So round 1's suggested `find(..., undefined)` would have sent goingOut and dropped C. The builder was right to change it.
- The only call that passed `undefined` (old line 106) is gone. All other calls use the default (goingOut sent) or pass `true` (the nightlife test). None relied on the old behaviour.

## The other tests in the file (by reading; they did not change)
- AT is a Friday at 19:00 in Nairobi. `overall` is numeric(2,1). `min_takes` defaults to 5.
- Each chip on its own gives A,D / A,B / A / A / A.
- The combined chips, the no-rating case, every chip combination without C, and the live-Takes vibe rule all match the SQL.

## Round 1's attacks, re-run by reading
- `other` with goingOut sent returns nothing. That is round 1 finding 3 (minor), already on the open-items list. The fix made it no worse, and its comment says goingOut is not sent.
- A name search with a chip on: the name branch has no `everyday` check, but the final filter still drops C.
- `packages/ranking/test/db/going-out.test.ts` and `apps/api/test/contract/going-out.test.ts` already state main's rule. Neither expects the old default.

## Checks that ran
- `pnpm install --frozen-lockfile`: exit 1 only because the esbuild and sharp build scripts were skipped (expected); the libraries installed.
- `pnpm --filter "@tonightly/ranking^..." build`: pass.
- `pnpm --filter @tonightly/ranking typecheck`: pass.
- `pnpm --filter @tonightly/ranking lint`: pass.
- `pnpm --filter @tonightly/ranking test`: pass (14 files, 265 tests).
- Database tests: not run. `docker info` cannot reach `/var/run/docker.sock` in this session. Known gap: run `pnpm test:db test/db/chips.test.ts test/db/going-out.test.ts` on the server before this lands.

## Rules
- No secrets, personal data or `main` changes in the fix.
- Outside this fix's scope: the merge commits on `oracle/pt26rs` (made by the orchestrator, for example 78d8a3b) name the `claude/...` part branches in their messages. CLAUDE.md rule 8 and decision 146 say commits must not name the AI vendor. This is for the orchestrator to note; it is not a finding against the fix.

## Founder said

(nothing)
