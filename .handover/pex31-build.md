Status: finished
Model and effort I ran as: sonnet, high
What I did: The latest consent answer is now the one switch. `recordConsent` writes `taste_profiles.personalisation` in the same transaction as a `personalisation` answer (no answer counts as off). `search` and `getFeed` pass `lat` and `lng` to ranking only when the stored location consent allows it.
Files changed:
- apps/api/src/modules/consents/switch.ts (new)
- apps/api/src/modules/consents/vitest.config.ts (new)
- apps/api/src/modules/consents/test/switch.test.ts (new)
- apps/api/src/modules/consents/routes.ts (`recordConsent` only)
- apps/api/src/modules/places/discovery.ts (`search` and `getFeed` only, plus one import)
- .handover/pex31-build.md (new)
Wiring files touched: apps/api/src/modules/consents/routes.ts (`recordConsent`: one `if` after the insert, plus one import), apps/api/src/modules/places/discovery.ts (the two handlers: one `viewerSwitches` read and `gateWhere` on `lat`/`lng` each, plus one import)
Tests run and result:
- `pnpm install --frozen-lockfile`: packages installed (1192). It exits non-zero only with `ERR_PNPM_IGNORED_BUILDS` (esbuild, sharp build scripts not approved). Nothing in this part needs them; vitest, tsc and eslint run fine.
- `pnpm --filter @tonightly/api exec vitest run --config src/modules/consents/vitest.config.ts`: pass. `Test Files  1 passed (1)` / `Tests  16 passed (16)`
- `pnpm turbo run lint typecheck --filter=@tonightly/api`: could not run in this container. Turbo fails before it reads any API file: `@tonightly/geo#build ERROR unable to spawn child process: Exec format error (os error 8)` (same for `@tonightly/huddle-engine#build`). That is a turbo spawn fault of this container (base failure, not from my change). The same commands run directly are green, so I count them as the lint/typecheck check:
  - `pnpm --filter @tonightly/api run typecheck` (`tsc --noEmit`): pass, no output after `$ tsc --noEmit`
  - `pnpm --filter @tonightly/api run lint` (`eslint .`): pass, no output after `$ eslint .`
  - (`pnpm --filter @tonightly/geo run build` and `@tonightly/huddle-engine run build` also pass when run directly.)
- Not run, by the brief: `pnpm --filter @tonightly/api test`, `test:db` (need a database); no GitHub Actions.
- `git diff --stat c22d892` (base) shows only the listed files:
  .handover/pex31-build.md, consents/routes.ts, consents/switch.ts, consents/test/switch.test.ts, consents/vitest.config.ts, places/discovery.ts (362 insertions, 4 deletions).
Self-check against the brief:
- No answer means off: `personalisationCopy(null/undefined)` is false. Test "no answer is off".
- Yes turns on, no turns off, latest wins: test "latest answer decides" runs a table of answer lists (empty, yes, no, yes-no, yes-no-yes, no-yes, ...) through `personalisationCopy` and through `recordConsent`; the last copy written matches.
- Withdrawing writes the copy in the same transaction: test "withdrawal writes the copy" on one fake `tx`: statement 0 is the consent insert, statement 1 is `update public.taste_profiles set personalisation = $1 ...` with `false`. Both run inside the one `deps.db.service` callback, so they commit together.
- Other types never touch the copy: test "other types leave the copy" loops all seven other types, granted and withdrawn: zero `taste_profiles` statements.
- Own row only: test "own row only": the values are exactly `[false, <that user id>]`; `where user_id = ?` is the only filter.
- Location gates distance: test "location gates distance": no stored yes removes `lat` and `lng`; yes passes unchanged; signed out (`null`) passes unchanged. Also "never adds a position".
- Gate changes nothing else: test "gate keeps the rest": 200 seeded random requests (city, plan, time, page, filters, with and without a position, all three modes); output equals the input minus `lat`/`lng` when off, equals the input otherwise, the input is never mutated and the output is a new object. The API package has no property-test library and I may not add a dependency, so the generator is a small seeded one (a failure repeats).
- Location withdrawn is off at once: test "location withdrawn": a latest `location` answer of no gives `{ location: false }`, read as the caller (`asCaller`, role `authenticated`).
- Existing clears stay: test "existing clears stay": `sensitive_profile` withdrawn runs `delete from public.user_sensitive` for that user; `location` withdrawn runs the `plan_private_needs` start_point clear; granting runs neither; withdrawing `personalisation` runs neither.
- Nothing personal in fixtures or logs: only the made-up ids `00000000-0000-0000-0000-00000000000{1,2}`; test "no log" spies on `console.log/info/warn/error/debug` and none is called across all helpers and handlers. No helper logs, stores or caches a position or a consent.
- Lint and typecheck: pasted above (direct runs; turbo cannot spawn here). Diff stat: pasted above.
- `Status: finished` and pushed: this file.
Known limits:
- A signed-in person with no `location` answer is treated as location off (`{ location: false }`): the plainest reading of "position only with the location consent", and consent must be explicit. Test "signed in with no location answer is off". If a client sends `lat`/`lng` before the person was ever asked, the distance is dropped until they answer yes.
- Signed out keeps today's behaviour (position passes, nothing stored). See "For Nilay".
- `switch.ts` imports `latestConsent` from `routes.ts` and `routes.ts` imports from `switch.ts` (a cycle). It is safe: both sides only use the other's functions inside function bodies at call time, and the tests load both. If the integrator moves `latestConsent` into `switch.ts` later, the cycle goes away (`routes.ts` is only mine for `recordConsent`, so I did not move it).
- `viewerSwitches` adds one small read per signed-in search or feed request (one latest-row query on `consents` as the caller). It is skipped when signed out.
- The unit tests use a fake `tx`, so the real SQL text (the `update ... where user_id` and the `consents` read) is checked only by shape, not run. The server part's database tests run it for real.
- I did not add a rule that drops cards. Hides and the hard limits stay as ranking applies them.
What is left or risky:
- Server part still open for row `pex31` (not in this part):
  - the migration `20261207120500_pex_07_consent_switch.sql` with `private.personalisation_on(user)` (reads the latest `personalisation` row) and the trigger that keeps `taste_profiles.personalisation` in step, so the onboarding save, which defaults it to true, cannot undo a "no";
  - the one-time backfill of the copy from the latest answers (until then, rows made before this change keep their old copy until the person's next answer; a person who never answered still has the default `true` in the copy);
  - `apps/api/test/contract/consent-switch.test.ts` (answer no, then the very next `GET /feeds/for_you` request gives the non-personal order; location off gives no distance);
  - the `ranking.explore()` read of `private.personalisation_on` and the `near_me` fallback with its "Location is off" line (after `pex30` is merged, with `pex35`);
  - the other callers that pass a position (`modules/ask/catalog.ts`), which this part did not touch.
- The delete of affinity and seen rows on withdrawal arrives with `pex32` (those tables do not exist yet), as the brief says.
- For Nilay: signed-out visitors. Today a signed-out request may send a position from the device's own location prompt. This part leaves that as it is (`viewerSwitches` gives `{ location: null }`, `gateWhere` passes it through, nothing is stored). Whether a signed-out position should also need a stored consent is your call.
- Environment note: turbo cannot spawn in this cloud container (`Exec format error`), so `pnpm turbo run ...` checks must be re-run on the server or the Mac; the same lint and typecheck commands pass when run directly.
Blocked on (only if blocked): n/a

## Founder said
nothing
