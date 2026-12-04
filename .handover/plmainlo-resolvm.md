Status: finished
Model and effort I ran as: sonnet (Sonnet 5.5), medium
What I did: Removed the four conflict hunks in linkouts.test.ts. Kept main's cases and rewrote HEAD's cookie-based rules as checks the merged code supports (no cookie set, cookies ignored, `?v=` and user agent). Removed the unused helpers `vFor`, `cookieOf`, `acceptedAs`; every `v` token is minted at the test clock.
Files changed: apps/api/test/contract/linkouts.test.ts, .handover/plmainlo-resolvm.md
Wiring files touched: none
Cases:
- Hunk 1 HEAD "4 different people on one IP, each with their own id, count 4": kept, rewritten. People are told apart by user agent (4 count 4, repeat taps add nothing), then two `v` people make 6. The cookie jar part is dropped (no cookie exists).
- Hunk 1 main "Bearer and `v` visitors count once each, are not capped, and mix with signed-out ones": kept as is.
- Hunk 2 HEAD "a forged id is not trusted ...": merged into main's "a forged id is not trusted" case. Dropped: forged cookie signature gives a fresh cookie, `flag 0` and new id on an expired `v` (no cookie, no flag now). Covered by the cookie case ("a sent `lo_v` cookie changes no count") and by main's count checks (expired, junk and bad Bearer stay the one signed-out person). Added: a `v` with a tampered signature is not a `v` person (count stays 1); the same token with a valid signature is its own person (2).
- Hunk 3 HEAD "friends with their own cookies on a shared `v` link count separately; a `v` tap then a plain tap is one person": main's version kept ("friends on a shared `v` link count as the sharer"). Dropped: friends counted separately by cookie, and "`v` tap then plain tap is one person" (a plain tap has no link to the `v` person now, so it counts as a signed-out person). Nothing in the merged code supports either.
- Hunk 3 HEAD "25 `v` people with the cookie an earlier tap set": merged into main's "25 `v` people on one IP count in full on two listings". The cookie-jar part is dropped (cookies change nothing).
- Hunk 3 main "friends on a shared `v` link ..." and "25 `v` people ...": kept.
- Hunk 4 HEAD "a cookie value replayed as `?v=` is not a valid `v`, 50 taps still count 21": kept, rewritten. 50 made-up `?v=` values with made-up user agents from one IP count 21 on both listings.
- Hunk 4 HEAD "a `v` token is not a valid cookie value either": kept, rewritten. A `v` token sent as a cookie sets nothing, is not a `v` person (count 1 for the same user agent), and the same token as `?v=` is its own person (2).
- Unmarked cases (redirect, signed-in once per day, 302 and no cookie, signed-out once per day, `lo_v` cookie, cap 20+1, 30 `v` + 30 signed-in, IPv6 /48, hostile values, rides, no personal data, read route, wiring, who may read): unchanged. The 30 `v` case now uses `mintVisitorToken` (the clock-based wrapper) instead of `vFor`.
Tests run and result:
- `env TEST_DB_REUSE=1 pnpm --filter @tonightly/api exec vitest run test/contract/linkouts.test.ts`: pass. "Test Files 1 passed (1) / Tests 32 passed (32)". Without TEST_DB_REUSE=1 the global setup wants the database container, which is not here; the file itself uses no database.
- `pnpm --filter @tonightly/api typecheck`: pass (no output after `tsc --noEmit`), after building `@tonightly/geo` and `@tonightly/huddle-engine` directly with `pnpm --filter ... build`.
- `pnpm --filter @tonightly/api lint`: pass (`eslint .`, no output).
- `pnpm turbo run build --filter=@tonightly/api^...` failed here with "Exec format error (os error 8)" (turbo cannot spawn tasks in this container). I built the two needed packages with pnpm directly. `pnpm install --frozen-lockfile` installed everything, then stopped with ERR_PNPM_IGNORED_BUILDS (esbuild, sharp build scripts not approved); that did not affect the above.
Database tests: DB test not run (linkouts-db.test.ts)
Self-check against the brief:
- No marker left: `git grep -n -E "^(<<<<<<<|=======|>>>>>>>)" -- apps/api` printed nothing (checked after the edits).
- Both sides' cases kept, merged or listed: table above.
- Signed `v` people counted in full (25 on two listings, 30 on one network): cases "25 `v` people ... two listings" and "30 `v` people and 30 signed-in" pass.
- Expired, junk and forged `v` or Bearer never block and are not new `v` people: the forged-id case passes (count stays 1).
- Cookies never set and change no count, including a `v` token as a cookie: the two cookie cases and the 302 case pass.
- Cap holds for IPv4 and IPv6 /48: cap cases pass (21, and 21 for IPv6), plus the new replayed `?v=` case.
- No `v` token depends on the real date: all mint through the clock-based wrapper.
- No file under `apps/api/src/` changed (see git diff in the final check).
Known limits: Counts in the new "4 different people" and "tampered signature" cases were written against the behaviour in visitor.ts and pass; no product count was loosened. turbo could not run here, so the build step used per-package builds.
What is left or risky: The header comment in apps/api/src/modules/linkouts/index.ts still mentions a cookie. It is out of date; visitor.ts is the behaviour. Not edited (off limits).

## Founder said
nothing
