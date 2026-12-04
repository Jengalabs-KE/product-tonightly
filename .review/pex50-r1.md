# Review: pex50, round 1

Reviewed: `git diff fb84ca2a..6d17fef8` on `oracle/pex50` (`services/agents/src/live/social-recent.ts`, `services/agents/test/social-recent.test.ts`, `.handover/pex50-build.md`), against plan row `pex50` and doc `20`, part 5 (`social_recent`), part 2 (time windows) and part 7 (tables).
Reviewer: a fresh session, opus, effort high. Report only: nothing was fixed.

## Was the round earned (decision 144 (6))

Yes. The build hand-over has a definition of done that maps each "Done when" line to named tests, the targeted test output (`Test Files 1 passed (1)`, `Tests 35 passed (35)`, tsc and eslint clean), and a self-check with known limits (no refresher, no database store, not wired). I counted the tests in the file: 35, which matches.

## Findings

Round: 1
Findings: 14
Blockers: 0
Majors: 2
1. [major] services/agents/src/live/social-recent.ts:238 The refresh is a paid step, but nothing books its cost first. The tool takes no budget port, and its result type has no `skipped: budget` case. Doc 20 (line 370) says every paid step books its cost first and a tripped `social` service returns `skipped: budget`. The tool only reports `costUsd` after the money is spent, so once a refresher is plugged in, the `social` cap can be passed without being asked. Fix: add a `budget: BudgetPort` dependency (`finder/limits.ts`). Before `refresher.refresh`, `reserve` the `social` line for that many accounts. If the reservation is null, return `{ status: 'skipped', reason: 'budget' }` (or fall back to the stored copy with a `budget` flag, as the spec chooses). Then `settle` with the real cost, or `record` it on failure. Add tests for a tripped service (no refresh call, `skipped: budget`) and for a reservation settled with the real cost.
2. [major] services/agents/src/live/social-recent.ts:91 `isOptedOut` is optional (and is called with `?.` at :229). Leave it out when wiring and every takedown and opt-out is ignored without a sound. CLAUDE.md rule 1 and doc 20 require takedowns and opt-outs to be honoured (within 24 hours), so they should not depend on someone remembering an optional argument. Two tests (lines 180 and 339) already build the tool without it. Fix: make `isOptedOut` required, and treat an `isOptedOut` that throws as opted out. Add a test that a missing or failing opt-out check never returns that account's posts.
3. [minor] services/agents/src/live/social-recent.ts:181 `safeLink` accepts any path on any subdomain of the platform host, and keeps the query string. These forged or unsafe links pass:
   - `https://l.instagram.com/?u=https://evil.example` and `https://lm.facebook.com/l.php?u=…`: Meta's link-out redirectors, so a card's "post link" can send a person to any site.
   - `https://www.instagram.com/stories/<handle>/…`: a Story. The spec says never Stories.
   - `https://www.instagram.com/<personal_handle>/`: a profile page of a person.
   - `…/p/X/?igsh=…`: a share id that points back to whoever shared the link.

   The link is also not checked against the row's `account`. Fix: allow only the hosts `www.instagram.com` and `instagram.com`, and the paths `/p/<code>/` and `/reel/<code>/` (for Facebook, the Page's own post path). Drop the query and hash. Add a test for each case above.
4. [minor] services/agents/src/live/social-recent.ts:282 `title` is free text, up to 80 characters, and is returned and used as the queue item's `name` (:314). Doc 20 lists the facts as a date, a time, a price and the venue; a title is not among them. If the stored copy's title is the start of a caption, caption text leaks into the output and the queue. The filter drops links, `@` and phone numbers, but not a person's name. Fix: either drop `title` (and name the queue item from venue and date), or record in doc 20 that an event name is an allowed fact and require the store to fill it only from a structured event name. Add a test that a long, caption-like title is dropped.
5. [minor] services/agents/src/live/social-recent.ts:148 The tool also reads and labels Facebook posts ("Found on Facebook"). Stored rows carry no record of how they were filled. Doc 20 says the stored copy is filled only through the official Instagram API (Business Discovery). `plsocial` also has connected-Instagram, Facebook Page and TikTok adapters (plan line 67). So a row from another adapter is shown as if it came from the approved route. Fix: either limit the tool to `instagram` until doc 20 names Facebook Pages, or add Facebook to doc 20 as a separate route under its own approval. Either way, add a `via` (for example `ig_business_discovery`) to `StoredSocialPost` and drop rows filled any other way.
6. [minor] services/agents/src/live/social-recent.ts:251 The store is asked for `maxPosts * 4` (32) recent posts, with no window. If the store returns newest posts first and three busy accounts posted more than 32 times in 21 days about other nights, tonight's post is cut before the window filter runs, and the answer is empty although the post is held. Fix: pass the window (or `startsFrom`/`startsTo`) to `SocialPostStore.recent` so the store filters on `facts.startsAt`, and write down the order the store must use.
7. [minor] services/agents/src/live/social-recent.ts:269 "About tonight" is matched on the start time only: `start <= startsAt < end`. Doc 20 part 2 says an event counts for a window it overlaps, and an event with no end lasts 3 hours by default. So an event that started at 16:00 and runs until 22:00 is dropped from Tonight. An event that started at 18:00 is still offered at 23:30. The tool also accepts any window length (a month passes as "tonight"). Fix: use the part 2 overlap rule with `explore.time.event_default_minutes`, leave out events whose default end has passed (`now`), and refuse a window longer than about 36 hours. Add tests: started 16:00 and ending 22:00 is kept; started 18:00 and asked at 23:30 is dropped; a 30-day window is refused.
8. [minor] services/agents/src/live/social-recent.ts:242 The refresh outcome is reported wrongly in two ways:
   - `refreshed` is set to the number of accounts asked, not the number actually refreshed (`newPosts` and any partial result are ignored).
   - A refresher that throws after spending is reported as `costUsd: 0`, so money spent is lost from the ledger.

   Fix: let the refresher return which accounts were refreshed and the cost so far. Report those. On a throw, `record` the cost the error carries (or the reserved amount) against `social`. Add a partial-refresh test.
9. [minor] services/agents/src/live/social-recent.ts:251 A store that throws (or an `isCurated` that throws, at :228) rejects the whole `run()`. Doc 20's pipeline treats `social_recent` as one optional step (step 6), so one failing table should not fail the Ask. Fix: catch the store error and return `ok` with no posts and a `storeFailed` flag (or a `failed` status the pipeline knows). Keep `isCurated` and `isOptedOut` failing closed. Add a test.
10. [minor] services/agents/src/live/social-recent.ts:75 This is a real gap, not wired, and it has no owning row. Doc 20 part 7 gives `pex50` the migration `20261207125000_pex_10_social_posts.sql`, the new tables `social_accounts` (the curated list) and `social_posts` (no caption, no image), and their place in the `purge_runs` purge path (lines 555, 568, 592, 593, 605, 610). Plan row `pex50` (line 887) narrows the build to `social-recent.ts` and its tests on made-up posts, so none of this was built, and nothing registers the tool in `Tools`, `live/config.ts` or Tilly's step 6. Until it exists, takedowns cannot reach stored posts. Fix: add a plan row (or extend `pex50`) for the migration, the database `SocialPostStore`, the purge path and the wiring listed in the build hand-over. Record in doc 20 that this must be done before `tilly.social_recent` is switched on.
11. [minor] services/agents/src/finder/router.ts:760 (outside this diff; it was there before) The finder's level 3 still calls `tools.social.search`, the vendor `SocialSearch` (`tools/interfaces.ts:113`, "Apify-type vendor … logged out"). That vendor read takes captions and image text, which doc 20 refuses (lines 35 and 36). The `tilly.social_recent` switch does not gate it, so "with the switch off no social call is made" holds only for the new tool. Fix: in the row that owns the router (the `pex44` follow-up or `pex47`), remove level 3's vendor social pull, or route it through `social_recent` under the same switch. Add a fetch or vendor spy test that sees no social call with the switch off.
12. [low] services/agents/src/live/social-recent.ts:104 The request accepts up to 30 handles. `isCurated` and `isOptedOut` are looked up for every one before the cap of 3 is applied (:228 to :230), and spec says the input is up to 3 handles. Fix: cap the schema at a small number (for example 10), or stop the lookups once 3 accounts are held.
13. [low] services/agents/src/live/social-recent.ts:72 The price is `priceKes` only, so another city's price cannot be stored or shown, although the app is built to work worldwide. Fix: `price: { amount, currency }`, or note that this is Nairobi only for now.
14. [low] services/agents/src/live/social-recent.ts:238 Every Ask refreshes up to 3 accounts, even ones refreshed a minute ago, so the same paid call repeats for every person asking about the same venue. Fix: skip accounts whose last refresh is within a set time (for example 30 minutes, held in the setting).
Tests: pass
Verdict: fix needed

## The two "Done when" lines

| Line | Verdict | Proof |
| --- | --- | --- |
| A stored post about tonight appears as "Found on Instagram" with its link | Met | Test "shows as 'Found on Instagram', with its link, post time and facts" (`test/social-recent.test.ts:88`) checks `label`, `link`, `source` and `trust: 'Found'`. It passes in the run below. |
| With the switch off no call is made | Met for `social_recent` | Tests at `test/social-recent.test.ts:143` to `:187`: the default, `enabled: false`, `"true"`, `1`, `[]`, `"on"`, `null` and broken limits each return `skipped: not_enabled`, with zero store, refresher, queue and `fetch` calls. Code: `social-recent.ts:208` to `:215` returns before any read. Caveat: the older level 3 vendor path is not behind this switch (finding 11). |

## What I checked and found sound

- **The switch.** Only exactly `enabled: true` turns it on, and an unreadable setting is off. The switch is read before the input is parsed and before any read, refresh or write. The module itself has no `fetch`.
- **Handles.** The tool trims and lower-cases them and strips one `@`. It accepts only `[a-z0-9._]{1,30}`, so spaces and look-alike letters are refused. Repeats are dropped. A handle that is not curated or has opted out never reaches the store or the refresher.
- **Output.** Every row is copied field by field, so captions, images and extra fields cannot leak (tested). A live find is always `Found`, never `Verified`.
- **Fixtures.** Made-up handles, venues and links only. No personal data and no secrets. `main` is not touched.

## Test run (this session)

The set-up (`timeout 900 pnpm install --filter @tonightly/agents... --frozen-lockfile`) added all 232 packages, then exited with `ERR_PNPM_IGNORED_BUILDS` (`Ignored build scripts: esbuild@0.25.12, esbuild@0.28.2`). The tests ran anyway.

In `services/agents`:

```
$ timeout 900 pnpm exec vitest run test/social-recent.test.ts
 RUN  v5.1.2 /home/user/product-tonightly/services/agents
 Test Files  1 passed (1)
      Tests  35 passed (35)

$ timeout 900 pnpm exec tsc --noEmit
(no output, exit 0)

$ timeout 900 pnpm exec eslint src/live/social-recent.ts test/social-recent.test.ts
(no output, exit 0)
```
