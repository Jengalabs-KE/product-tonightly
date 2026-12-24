# pxvenueage: hand-over

Status: finished, then changed by `.handover/pxvenueage-fix1.md`

**Read this first (24 Dec 2026).** This note was written before decision 60. Since then nobody is asked their age and a missing answer blocks nothing. Only someone who said they are under 18 rules an 18+ event out. Where this note speaks of a missing answer, or of the words "you haven't told us you're 18 or older", that is the old rule. Things to do at 18+ venues now follow the venue's limit too (pxanyage).

Task: an event with no age limit of its own ignored the limit of its venue. 23 Dec 2026.
Ran as: the model the brief set, effort medium. Base: `origin/main` at `f58ce8595`.
Next: a check by a session that did not write this (age rule, high-risk).

## Founder said

Nothing typed in this session.

## What changed

- **The plan rule** (`apps/api/src/modules/plans/engine.ts`, `loadPlaces`): an event's limit is now the higher of its own and its venue's. A missing one is skipped, so the rule can only get stricter. The pick, the re-pick, the vote result, the pitch warning and the "you haven't told us you're 18 or older" words all read this one value.
- **The event page** (`apps/api/src/modules/places/routes.ts`, `getEvent`): sends the same higher limit, so the web and phone event pages show "18+" when the venue is 18+. No screen code changed.
- **New tests through the server:** `apps/api/test/contract/plans-event-venue-age.test.ts`, 11 tests.
- `STATUS.md`: one entry. No database step.

Already right, not touched: search and feeds (`ranking.event_breaks`), Ask (`ask/catalog.ts`), alerts (`services/notify`). All take the higher of the two.

## Tests that failed first

The new file with the old code: `Tests  6 failed | 5 passed (11)`. The 5 are the cases where the venue adds nothing. With the change: `Tests  11 passed (11)`.

## Tests run

Local database, made-up data, each run on its own test database.

- API plans tests (`test/contract/plan*`, `test/plan*`), with plan-flow, engine-paths, pitches, buzz and takedown-everywhere, in three parts:
  - `Test Files  13 passed (13)`, `Tests  221 passed (221)`
  - `Test Files  1 failed | 11 passed (12)`, `Tests  1 failed | 216 passed (217)`
  - `Test Files  12 passed (12)`, `Tests  168 passed (168)`
- **The one failure is not from this work:** `plans-late-close.test.ts`, "a vote that lands before the worker's lock look does not put it off". It failed 3 of 3 times with the change and 2 of 2 times with the old code. `STATUS.md` (pxthatsme) already says tests in this file fail in the evening in Nairobi; this ran at about 22:20 there.
- API module tests, each with its own settings:
  - takes `Tests  143 passed (143)`; ask `Tests  124 passed (124)`; seen `Tests  20 passed (20)`; whatsapp `Tests  82 passed (82)`
  - advisory `Tests  39 passed (39)`; consents `Tests  31 passed (31)`; editorial `Tests  6 passed (6)`; freshness `Tests  20 passed (20)`
  - whatsapp offline `Tests  29 passed (29)`, with a scratch database so its 9 optional tests ran too
- Beside the event page (screen-claims, ps25-freshness-area, advisories, listings, source-switch-paths): `Test Files  5 passed (5)`, `Tests  64 passed (64)`
- Huddle engine: `Test Files  20 passed (20)`, `Tests  272 passed (272)`
- Type checks of the API and the huddle engine: clean. Lint of the three changed code files: clean.
- Not run: the full API suite, the web and phone tests (no code changed there).

## Done when

- Stricter of the two limits in the rule: yes.
- Stricter of the two limits in the age question: yes, the same value feeds it.
- Never weaker: yes. Tests cover an all-ages event at an 18+ venue, an 18+ event at an all-ages venue, and an 18+ event with no listed venue.
- Tested through the server: yes.
- Named tests and type checks run: yes, with the one failure above, which is the same on the old code.

## Known limits

- **Things to do (activities) have the same gap.** One at an 18+ venue with no limit of its own is still open to all in the plan rule. The brief and decision 7 speak of events only, so this was left. It needs a yes from Nilay.
- "I decide" plans have no fit rule by design ("It's on" is the organiser's word), so no age limit stops them, for places or events. Not changed.
- An event whose venue is only text, not linked to a listed place, has only its own limit.
- If the venue is hidden from the public, the event page can show only the event's own limit. The plan rule still uses the venue's.
- A plan already locked on such an event stays locked. The rule applies at the next pick.

## Note for landing

Commit `ee88c297f` took in ignored files by mistake (`apps/api/node_modules` links and `apps/api/.test-db.log`; no secrets). The next commit takes them out. Land the branch as one squashed commit so they never reach main's history.

## What is left

- The independent check, then landing.
- The decision on things to do at 18+ venues.
