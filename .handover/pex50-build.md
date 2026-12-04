Status: finished
Model and effort I ran as: sonnet, high
What I did: Built `social_recent` in `services/agents/src/live/social-recent.ts`. It reads posts already stored for named business accounts and returns facts and the post link as "Found on Instagram" (or Facebook). With the switch off it returns `skipped: not_enabled` before it reads, refreshes or writes anything.
Files changed:
- services/agents/src/live/social-recent.ts (new)
- services/agents/test/social-recent.test.ts (new)
- .handover/pex50-build.md (new)
Wiring files touched: none. The tool is not yet registered in `Tools` (`tools/interfaces.ts`), `live/config.ts` or the finder router. Those files are off limits for this part (see "What is left or risky").
Tests run and result:
- `pnpm exec vitest run test/social-recent.test.ts` (in services/agents): pass. `Test Files 1 passed (1)`, `Tests 35 passed (35)`.
- `pnpm exec tsc --noEmit` (services/agents): pass, no output.
- `pnpm exec eslint src/live/social-recent.ts test/social-recent.test.ts`: pass, no output.
- No full suite, no CI, no workflow (repo rule 11). No database test: this part has none.
Self-check against the brief:
- "A stored post about tonight appears as 'Found on Instagram' with its link": test "shows as 'Found on Instagram', with its link, post time and facts" checks `label`, `link`, `source {name, link, checkedAt}`, `trust: Found`. "About tonight" means the fact's start falls inside the request window; a post with no start, or one outside the window, is left out (tested).
- "With the switch off no call is made": tests with the default, `enabled: false`, the string "true", a number, a list, null and a broken limit all return `skipped: not_enabled`. In each, the store, the refresher, the queue and `globalThis.fetch` get zero calls. A test turns the switch on and off between calls and sees the change at once.
- Also tested: no caption or image field ever leaves; the module never fetches a page; a personal (not curated) or opted-out account is never asked about; a forged or look-alike post link is dropped; at most 3 accounts and at most 3 refreshed; a failed refresh falls back to the stored copy; facts go to `queue_find` as a find; a down queue does not lose the answer.
Decision defaults applied (named, and where each can be changed):
- Decision 7 (Meta business verification and App Review), recommended option "Start now". Applying it in code means the tool is built and **off** until Meta approves; the application itself is Nilay's own action and I did not take it. The one switch is the setting `tilly.social_recent` (`SOCIAL_RECENT_SETTING_KEY`), field `enabled`, default `false` (`SOCIAL_RECENT_DEFAULTS` in `social-recent.ts`). Set `enabled: true` only after Meta approves. Anything that is not exactly `enabled: true` counts as off, so a typo cannot switch it on. Limits in the same setting: `maxAccounts` 3, `refreshAccounts` 3, `maxPostAgeDays` 21, `maxPosts` 8 (the first two and the last are capped at their ceilings; a broken limit turns the tool off).
Known limits:
- No real refresh exists. `SocialRefresher` is an interface with no adapter, so no call to Meta can happen. The stored copy is filled by the discovery service's Instagram adapters (`plsocial`, off by default).
- The store is an interface (`SocialPostStore`). No database-backed store is written here, because the table that holds stored posts is outside this part's files. The shape it must return is `StoredSocialPost`: id, platform, account, permalink, postedAt, checkedAt and facts (title, venue, startsAt, priceKes, free). No caption.
- Posts are ordered by their event start time, soonest first.
What is left or risky:
- Wiring needs files outside this part. Exact changes, for the owner of each file:
  1. `services/agents/src/tools/interfaces.ts`: add a `socialRecent` member to `Tools` (type `SocialRecent` from `live/social-recent.ts`), and a mock in `services/agents/src/tools/mocks/index.ts` that returns `skipped: not_enabled`.
  2. `services/agents/src/live/config.ts` (or the API's setting loader): read the `app_config` row `tilly.social_recent` and pass it as `settings`; give `isCurated` the curated business-account list and `isOptedOut` the `discovery_optouts` by-handle check.
  3. A database-backed `SocialPostStore` over the stored Instagram posts, and the Tilly pipeline step 6 in `docs/product/20` calling `run()` when the request names a business account we hold.
  4. The explore doc says `skipped: not_enabled`; the result here is `{ status: 'skipped', reason: 'not_enabled' }`.
- The cost of a refresh is returned as `costUsd` for the `social` service; the budget breaker must be asked before a real refresher is wired in (not done here, as no refresher exists).
- A post's `checkedAt` is the time we stored it, which the card shows as "checked …".
Blocked on (only if blocked): not blocked.

## Founder said
nothing
