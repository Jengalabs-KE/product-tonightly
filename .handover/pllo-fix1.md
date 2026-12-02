Status: finished
Model and effort I ran as: sonnet, medium
What I did: Fixed both majors from .review/pllo-r1.md (people on one IP counted once; counts only in memory) and the seven minors (3 to 9). A person is now told apart by account, a signed `v` link token or a signed cookie, never by IP. Counts live in the database by default. Reads are staff only.
Files changed:
- apps/api/src/modules/linkouts/index.ts (modified), targets.ts (modified: ride target)
- apps/api/src/modules/linkouts/visitor.ts (new: visitor id, `v` token, cookie), pg-store.ts (new: database store), linkouts.sql (new: the two tables)
- packages/analytics/src/linkouts.ts (ride target, per-network cap in the memory store)
- apps/api/test/contract/linkouts.test.ts, linkouts-db.test.ts, packages/analytics/test/linkouts.test.ts
- .handover/pllo-fix1.md

| # | Finding | Change | Test |
|---|---|---|---|
| 1 major | IP shared by many people counted once | Visitor = account, else signed `v` token (`mintVisitorToken(deps, userId)`, 24 h, id is a salted hash of the account), else signed HttpOnly SameSite=Lax cookie `lo_v` set by /out on the first tap (24 h). IP is never the visitor. | linkouts.test.ts "4 different people on one IP ... count 4 (not 1)" (4 cookies + 2 `v` tokens = 6); "signed out: a cookie ... once a day"; linkouts-db "through the routes: 4 people on one IP count 4" |
| 2 major | Memory-only store | `PgLinkoutStore` (linkout_daily upsert, linkout_seen insert on conflict do nothing, rows older than 2 days deleted on each write) is the default in `mountLinkouts` | linkouts-db "counts survive a new store instance, two stores share one count, ..." (incl. 10 concurrent taps from two stores) and "network cap holds in the database; old visitor rows dropped after two days" |
| 3 minor | `mapQ in MAP_PROVIDERS` | `Object.hasOwn` (same for `ride`) | "names that exist on every object are not map or ride apps" (toString, constructor, valueOf, toLocaleString, hasOwnProperty, isPrototypeOf, __proto__, propertyIsEnumerable: all 400, nothing counted) |
| 4 minor | x-device-id forgeable | `x-device-id` no longer read. Made-up cookie/`v` values fail the signature. One network gets at most 20 distinct visitors per listing, target, day; the rest count once between them (memory and database store) | "a forged id is not trusted ..."; "one network can't make up visitors: after 20 ... 21", other network unaffected; db cap test |
| 5 minor | Event with own venue_location 404 | `coalesce(p.location, e.venue_location)` | linkouts-db "an event with its own venue location and no place still gets directions and a ride" |
| 6 minor | Nairobi hard-coded for places | Place query joins public.cities, uses its time_zone; Nairobi only as fallback | linkouts-db "a place counts its days in its own city's time zone" (Pacific/Auckland) |
| 7 minor | Read routes open | `requireStaff`: bearer token, live session, staff role (and the staff gateway header if configured). 401 signed out or session ended, 403 no staff role. Module comment says venue owners come with venue claims | linkouts.test.ts "who may read the counts"; linkouts-db "staff only: signed out, signed in without a role, and a revoked session are refused" |
| 8 minor | Feature not reachable | Not mine to wire (app.ts, contracts, clients are outside my files). Recorded below for OPEN-ITEMS.md | n/a |
| 9 minor | No ride target; wrong comment | Added `ride` target (Uber link built from the record's location, fixed host m.uber.com, `?ride=uber`, no `to`); comment corrected. Hotel offers: planned with B25, written in the comment | "a ride link is built from the record's location on a fixed ride-app host, and counted" |

Integrator (not in my files):
1. app.ts, inside buildApp before `mountRoutes(app, deps, allHandlers);`: `mountLinkouts(app, deps);` with `import { mountLinkouts } from "./modules/linkouts";`
2. Copy apps/api/src/modules/linkouts/linkouts.sql to supabase/migrations/<timestamp>_lo_01_linkout_counts.sql. I could not put it there (outside my file list); the file is idempotent and the database test applies it itself. Without these tables the default store fails on every write: taps still redirect (the error is logged) but nothing is counted.
3. For OPEN-ITEMS.md (finding 8): contracts entry for /out and the read routes, web and phone links that go through /out (the app should use `mintVisitorToken` for signed-in users), a ride-app list beyond Uber, hotel offer links (B25).

Tests run and result:
- pnpm install --frozen-lockfile: installed (exits 1 only on the ignored esbuild/sharp build scripts, as before). geo and huddle-engine built so the API typechecks.
- apps/api `pnpm typecheck`: pass. apps/api `eslint .`: pass (no output).
- apps/api FULL `vitest run` (local Supabase, tonightly_api_test copied from the migrated postgres db): Test Files 16 passed (16), Tests 174 passed (174). linkouts: 19 unit + 7 database tests.
- packages/analytics `tsc --noEmit` and `eslint .`: pass.
- packages/analytics FULL `vitest run`: Test Files 1 failed | 3 passed (4), Tests 1 failed | 41 passed (42). The one failure is plan.test.ts "covers every event named in docs/product/18" (missing buzz_label_shown): it fails the same way on main, outside my files (needs a warehouse change). The link-out tests pass.
- Not run: the repo-wide turbo command; I ran the two touched packages in full.

Self-check against the brief:
- Each blocker and major has a fix and a test or quote: 0 blockers, 2 majors (rows 1 and 2) and all minors but 8 have tests in the table. I wrote the tests with the fix; I did not run them against the old code to see them fail first.
- No file outside the list changed: `git diff --stat a903fa8..HEAD` lists only the files above (all under apps/api/src/modules/linkouts, packages/analytics, apps/api/test/contract/linkouts*, .handover).
- Hand-over says Status: finished and is pushed: this file.
- No personal data: stored keys are HMACs (salted with API_HASH_KEY) of day + id or day + network; the `v` token and cookie hold a salted hash id, not the account id; tests dump the store and check for the raw user id, IP and device id.
Known limits:
- Overflow (more than 20 distinct visitors from one network a day) undercounts a very large real crowd on one Wi-Fi. 20 is a constant (LINKOUT_MAX_KEYS_PER_NETWORK) for Nilay to tune.
- A person who clears cookies, or opens links in private mode, counts again. A script that drops cookies is held to 20 plus 1 per network.
- Cookie is `Secure` only in staging and production.
- Ride links: Uber only. Bolt has no destination deep link I could confirm.
- The staff read check needs the staff gateway header in production (config requires it).
What is left or risky: the integrator steps above. The migration is not in supabase/migrations yet.

## Founder said
nothing
