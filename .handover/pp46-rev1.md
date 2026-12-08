# pp46 rev1 hand-over

Status: finished
Model: opus, effort: high
Part: pp46, review round 1, attempt 1
Base: oracle/pp46 at 37d0847b (diff against main at 9c124f40)

## What I did

I reviewed `oracle/pp46` against the pp46 build brief and `.handover/pp46-build.md`. I did not fix anything. The report is `.review/pp46-r1.md`.

Result: 9 findings: 0 blockers, 2 majors, 6 minors, 1 low. Verdict: fix needed.

The two majors:
1. A moderator who chooses "hide" on the words report itself is overruled by the author's next edit. The edit dismisses that report as `author_edited`, and the Take goes live with no person's check (shared.ts:190, takes.ts:305). The phone path had the same flaw before this change.
2. Common Swahili abuse passes in normal use. Conjugated verbs pass ("nitakutomba", "anatombwa"), and so does "kuma ya mamako" written as words. The list matches only fixed whole words, and Swahili builds verbs with prefixes.

The minors: venue replies are not checked; the admin console restore skips the text hold; one user report re-hides a Take a moderator already cleared; the missed notice the builder admitted; a few more spellings to add to the list; some false holds on names ("Malaya", "Tomba"). The low: a textual merge conflict with `oracle/plsblock` in social.ts.

I probed the pure function with throwaway scripts outside the repo: about 130 strings for hits and false holds, plus timing on inputs up to 1,000,000 characters (3.4 s at most; real inputs are capped at 2000).

Migration order: I checked every oracle/* and cloud/* branch with `git ls-tree`. 20261212090000 is the latest; the next is oracle/plsblock at 20261211150100.

## What ran

- `pnpm install --frozen-lockfile`: ends with ERR_PNPM_IGNORED_BUILDS (esbuild, sharp), same as on main.
- `pnpm --filter @tonightly/geo --filter @tonightly/huddle-engine build`: done (nothing committed).
- `pnpm --filter @tonightly/trust test`: pass. "Test Files  5 passed (5)", "Tests  66 passed (66)".
- `pnpm --filter @tonightly/trust --filter @tonightly/api typecheck`: pass ("services/trust typecheck: Done", "apps/api typecheck: Done", exit 0).
- `pnpm --filter @tonightly/trust --filter @tonightly/api lint`: pass ("services/trust lint: Done", "apps/api lint: Done", exit 0).

## Not run

- Database tests (no database in this cloud session): apps/api/src/modules/takes/test/text-hold.test.ts, takes.test.ts, social.test.ts, moderation.test.ts, supabase/tests/pp46_text_hold_test.sql and b30_takes_test.sql. I read them against the code and schema instead and found nothing that would fail the server gate. They run on the batched server gate.
- No GitHub Actions were run or touched.

## Founder said

(nothing; no message from the founder arrived in this session)
