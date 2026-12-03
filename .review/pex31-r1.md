# Review: pex31, round 1

Reviewed: `git diff c22d8920...436f5aea` (oracle/pex31, cloud part 1), against build-plan row pex31, the consent map in `docs/product/20-explore-and-things-to-do.md` (part 6, and part 3 on `where`) and the repo `CLAUDE.md` rule on the Kenya Data Protection Act 2019.

Round: 1
Findings: 6
Blockers: 0
Majors: 1

1. [major] apps/api/src/modules/places/discovery.ts:77 (and :114; the gate is `gateWhere` in apps/api/src/modules/consents/switch.ts:40) **The gate drops a picked area, not only the device's position.** The mobile Explore hub sends a picked area's centre as `lat`/`lng` (`apps/mobile/src/features/explore/hub/location.ts:61`, `:71`, `:242`; sent by `hub/feeds.ts:48` and `:146`), and it lets a person pick an area "whatever the answer" (location.ts, the `LocationConsent` comment). The server cannot tell the two apart, so for a signed-in person whose location answer is no, or who never answered, the picked area is now removed. Ranking then measures from the home area or the city centre (`ranking.ctx` origin order in `20261201120100_b25_02_search.sql:287-308`). The header still says "Westlands", but the order, the travel times and the radius are from somewhere else. This breaks spec Ask 3 (location off, Westlands picked, travel from the centre of Westlands) and spec part 3 line 243 (a chosen point is not a device position and must not be blocked by location consent). No test covers it. Suggested fix: gate only a device position. Either add a marker to the search and feed query (for example `from=device|area|map_pick`, as spec part 3 already describes) and drop `lat`/`lng` only when it is `device` (or missing) and location is off; or have the client send an area pick as an area id and let ranking take the origin from that area. Add a test: location off plus an area pick keeps the area's origin; location off plus a device position drops it.
2. [minor] apps/api/src/modules/consents/switch.ts:52 (called from routes.ts:49) **A "no" given before the person has a taste profile is lost.** `syncPersonalisationCopy` only updates; with no `taste_profiles` row it changes nothing. When the onboarding save later runs, `ranking.set_onboarding_taste` inserts the row with the column default `personalisation = true`, so the person gets the personalised order after saying no. Today no API route calls `saveOnboardingTaste` yet, so this is latent, and the server part's trigger is planned to close it; but it is the plainest way the switch can be got round once onboarding is wired. Suggested fix: make the sync an upsert (`insert into public.taste_profiles (user_id, personalisation) values (...) on conflict (user_id) do update set personalisation = excluded.personalisation, updated_at = now()`). The onboarding function's `on conflict` does not touch `personalisation`, so the no survives. Add a test for "no first, profile later".
3. [minor] apps/api/src/modules/consents/routes.ts:49 **The copy is set from the row just inserted, not from the latest stored answer.** `consents.at` is `now()`, the transaction's start time. With two answers in flight (a double tap, or two devices: yes then no), the transaction that started first can commit last and write the copy last. The latest answer by `at` is then no, but the copy says yes, and ranking reads the copy. Suggested fix: in the same transaction, lock the person's row first (`select 1 from public.taste_profiles where user_id = ... for update`, or `pg_advisory_xact_lock` on the user), then set the copy from `latestConsent(tx, userId, "personalisation")` rather than from `r`. A unit test can check the copy is taken from that read.
4. [minor] apps/api/src/modules/places/routes.ts:65 **`GET /places?near=lat,lng` is not gated.** It sorts by distance and returns `distanceM` from a device position with no check of the stored location answer. The mobile hub sends the device position there (`hub/feeds.ts:108`, `:170`). In normal use the app only reads the device after a recorded yes (`canUseDevice`), so this needs a stale screen (location withdrawn on the web while the phone's Explore is open) or a direct call. The row's goal is "location consent gates distance". Suggested fix: name it in the hand-over's open list for the server part or `pex35`, and gate it the same way as search and feeds once a device position can be told from a picked area (finding 1); `near` also carries area centres today.
5. [low] apps/api/src/modules/consents/switch.ts:2 **Import cycle** between `switch.ts` and `routes.ts`. It works now because both only call each other inside functions, but it is fragile. Suggested fix: move `latestConsent` into `switch.ts` (or a small `read.ts`) and import it from routes.
6. [low] apps/api/src/modules/consents/test/switch.test.ts:86 **Two tests are weaker than their names.** "latest answer decides" only checks that each single request writes its own value; it never checks the copy follows the latest stored answer (finding 3). "withdrawal writes the copy" (line 94) shows both statements ran on one fake `tx`; the real one-transaction proof is left to the server part's database test, as the builder says. Suggested fix: rename them to what they check, or add the latest-read check from finding 3.

Tests: pass
Verdict: fix needed

## Checks the brief asked for

- **Withdrawal and copy in one transaction:** yes. Both statements run inside the one `deps.db.service` callback in `recordConsent`. Proven only by the fake `tx` here; the database test belongs to the server part.
- **No answer counts as off:** in this part's code, yes (`personalisationCopy(null)` is false; a signed-in person with no location answer gets `location: false`). At the ranking level, a person who never answered still has the column default `true` in `taste_profiles.personalisation`, so ranking still personalises them. The hand-over names this as the server part's backfill and trigger; it is not counted as a finding here, but the row is not done until that lands. See also finding 2.
- **Without location consent no position reaches ranking:** yes for `GET /search` and `GET /feeds/:feed`; it over-reaches and also drops picked areas (finding 1). `GET /places?near=` is not ranking but uses a position for distance (finding 4). Ask (`modules/ask`) takes no position.
- **Signed-out caller keeps today's behaviour:** yes (`location: null` passes the position through, no query). Deliberate and flagged for Nilay; not a finding.
- **Only the person's own row is touched:** yes. `update ... where user_id = ${user.userId}`; the user id comes from the checked session.
- **No position is logged:** yes. The helpers log nothing; the API's error log writes the route pattern, not the URL or query string (`apps/api/src/lib/http.ts:156`).

## Was round 1 earned (decision 144 (6))

Yes. The build hand-over has a self-check with a named test for each edge case, the vitest count lines, and lint and typecheck results. Turbo could not spawn in the builder's container, so lint and typecheck were run directly; that is stated. The database tests were not run, as the brief allowed.

Note, not a finding: the build hand-over says it ran as "sonnet, high". The repo `CLAUDE.md` rule 4 puts feature builds on Opus. That is the launcher's choice, not the code's.

## What I ran

- `pnpm install --frozen-lockfile --config.strict-dep-builds=false`: done (1192 packages; esbuild and sharp build scripts left unapproved).
- `timeout 900 pnpm --filter @tonightly/api exec vitest run --config src/modules/consents/vitest.config.ts`: `Test Files  1 passed (1)` / `Tests  16 passed (16)`.
- `pnpm --filter @tonightly/api typecheck`: the first run failed only with "Cannot find module '@tonightly/huddle-engine'" and "'@tonightly/geo'" (packages not built yet; no error in a changed file). After `pnpm --filter @tonightly/geo run build` and `pnpm --filter @tonightly/huddle-engine run build`: pass (`$ tsc --noEmit`, no errors).
- `pnpm --filter @tonightly/api run lint`: pass (`$ eslint .`, no output).
- Not run: the api's database tests (`test`, `test:db`) and any contract test, because there is no database in this container. No GitHub Actions.
