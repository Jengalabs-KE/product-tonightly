# Hand-over: pt26rs rev1 (review round 1)

Status: finished
Model: opus, effort: high
Branch reviewed: `oracle/pt26rs` at 1a304a35, against `main` at 0d9fafc6. The conflict resolution (`a3a12179..1a304a35`) was read first.
Report: `.review/pt26rs-r1.md`. 6 findings: 0 blockers, 1 major, 4 minor, 1 low. Tests: pass. Verdict: fix needed.

## Was round 1 earned (decision 144 (6))
- Build brief "Done when" with a test per line: yes (copied in the review brief).
- Builder ran the touched tests and typechecks and pasted the output in `.handover/pt26rs-build.md`: yes.
- Lint: not run or recorded by the builder (finding 6, low). I ran it here: passes.
- Self-check against the brief, with known limits: yes (database tests not run, no Docker).

## Build "Done when", checked
- No conflict markers: true (`git grep -n -E "^(<<<<<<<|>>>>>>>)"` prints nothing).
- `GET /places` follows main's default and `scope=all`: true in code (`routes.ts` holds main's block) and contracts (typecheck and tests pass). Database test not run.
- No caller sends `goingOut` to `searchPlaces`: true (web typecheck, `places-explore.test.tsx`, and a grep of every `searchPlaces` caller in web and mobile).
- Web Explore has the chip row and "Everyday"; `category=other` and chipped pages are noindex: true (`places-explore.test.tsx`, `chips.test.tsx`). The chip path (`explore/chips.ts` to `GET /search`) and the plain path (`GET /places`) both follow main's default, and Everyday works in both.
- Phone Explore keeps the quick chips and Everyday: true (`screens.test.tsx`). Everyday with a quick chip on sends `categories=other` and no `goingOut`.
- `ranking.search` in the last migration carries ps13's rule and pt26's changes: true. I compared four bodies myself: b25 base, ps13, pt26 before the merge, and pt26 final. Every ps13 line is there; pt26's vibes, shown rating, `going_out` and grants are intact; ps25's start-time rule matches `oracle/ps25` exactly. One gap is in a branch pt26 added itself (finding 2).
- One build gap: `packages/ranking/test/db/chips.test.ts` still asserts pt26's old rule and will fail on the database (finding 1, major).

## Checks I ran (on the branch as it is)
- `pnpm install --frozen-lockfile`: installed, but it exited non-zero because esbuild and sharp build scripts were ignored (ERR_PNPM_IGNORED_BUILDS). Tests ran fine after it.
- `pnpm --filter "<web, mobile, api, ranking>^..." build`: pass.
- `pnpm --filter @tonightly/contracts test`: pass, 4 files, 32 tests.
- `pnpm --filter @tonightly/ranking test`: pass, 14 files, 265 tests. A first run before the library build failed to resolve `@tonightly/geo`; that was the missing build, not the branch.
- `pnpm --filter @tonightly/web exec vitest run explore places vibes`: pass, 9 files, 168 tests.
- `pnpm --filter @tonightly/mobile exec vitest run explore takes place`: pass, 10 files, 159 tests.
- Typecheck of contracts, ranking, api, web and mobile: pass.
- Lint of the same five: pass.

## Not run (known gap)
The database tests were not run: `packages/ranking/test/db/going-out.test.ts`, `packages/ranking/test/db/chips.test.ts` and `apps/api/test/contract/going-out.test.ts`. This container has `dockerd` but no running stack. The tests need the full local Supabase stack, which was too big to pull and start inside the 15-minute test window. They must run on the server before this lands, and `db/chips.test.ts` will fail there until finding 1 is fixed.

## Asked in the brief, answered
- pt26 first, then ps25: ps25's migration (`20261209092500`) sorts before pt26's (`20261209120000`), so `supabase db push` refuses it as out of order. With `--include-all` it runs last and replaces `ranking.search` with ps25's copy, dropping ps13's going-out rule and pt26's vibes, shown rating and `going_out` (`oracle/ps25` does not contain main). A fresh `db reset` ends with pt26's copy instead. See finding 4.
- `/search` combinations: `category=other` with `going_out=true` returns only offices and no shops (finding 3; no screen sends it). Coworking and business centres stay out with and without chips, except when Everyday is picked. A name search with a chip on finds no everyday place, the same as `GET /places`.

## Founder said

(nothing)
