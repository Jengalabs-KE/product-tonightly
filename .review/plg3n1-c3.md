# plg3n1 targeted check 3: the walk-in notification id fix (fixk)

Check: 3
Fixed: 1
Still open: 0
Tests: pending

Reviewer: plg3n1-chkk-a1, a fresh session (did not write this code). Opus 5.5, effort high.
Scope: `git diff b79b486d 2def682c -- apps services` on `oracle/plg3n1` (5 files, 13 lines changed; the sixth file in
`--stat` is the fixk hand-over).

`Fixed: 1` is the fault fixk was made for: the K13 timer wrote `plan_walk_in`, an id notify does not know, so every
walk-in offer would have been marked `failed` ("unknown type", `services/notify/src/service.ts:219-221`). It now writes
the catalogue id.

## Findings

No blocker, no major.

1. [low] `services/notify/src/templates.ts:181-182` The walk-in row, now live, links to `planUrl(c.plan, "/walk-in")`,
   and neither app has that screen (`git ls-files apps/mobile/app | grep plan` lists booking, directions, home-safe,
   index, members, pitch, result, square-up, take, vote; `git grep -l walk-in -- apps/mobile/app apps/mobile/src
   apps/web/src` finds nothing). A tap in Activity lands on "not found". The spec puts walk-in places "on the plan card"
   (`plan/12-group-loop-build-out.md:201`). Not caused by fixk and outside its files: before fixk the row failed and
   was never shown with words. Suggested fix (for the part that builds the walk-in list): link to the plan card
   (`planUrl(c.plan)`) until a walk-in screen exists, or add the screen.
2. [low] `services/notify/src/catalogue.ts:197` Dropping `later` also puts "Walk-in places" on the settings screen as
   its own switch (`settingsTypes()` = switchable and not `later`; `T()` defaults `switchable: true`,
   `catalogue.ts:83-88`). That is the same as the other in-app row that is written today (`plan_reopened`,
   `catalogue.ts:99`), and turning it off drops the row (`policy.ts:205-207`, `type_off`, not kept,
   `service.ts:229`). Fine if intended; the fixk hand-over does not mention it. Suggested fix: none needed; if the
   switch is not wanted, set `switchable: false` on the row.

## Points 1 to 4

### 1. Every writer and reader agrees on `plan_walkin_offer`

- Writer: `apps/api/src/modules/plans/timers.ts:155` (`alreadySent` check) and `:157` (the insert). Both use the
  same literal. `alreadySent` (`timers.ts:117-121`) counts any row of that type with `payload->>'planId'`, so once per
  plan holds.
- Shared list: `packages/contracts/src/notify.ts:30`.
- Catalogue: `services/notify/src/catalogue.ts:123`. Words: `services/notify/src/templates.ts:181`.
- Tests: `apps/api/test/contract/plans-timers.test.ts:106,121,128,139,155,163`; `apps/api/test/scenarios/driver.ts:377`;
  `services/notify/test/config-catalogue.test.ts:50,116`; `services/notify/test/templates.test.ts:105,112`;
  `services/notify/test/plan-cap.test.ts:214`; `services/notify/test/db/plan-cap.test.ts:148`.
- SQL: no migration or SQL file names either id (`git grep -n -i "walk_in\|walkin" -- '*.sql' supabase` finds only
  the unrelated `booking_method = 'walk_in'` place fact in `apps/admin/src/collections/sql/b21_02_collections.sql`).
  No check constraint on `notifications.type`.
- WhatsApp module: names only `plan_invite`, `plan_reminder`, `plan_nudge`, `plan_locked`, `plan_full`,
  `plan_closed`, `plan_over` (`git grep -o '"plan_[a-z_]*"' -- apps/api/src/modules/whatsapp`). Not this type.
- Mobile and web: no reference to either id.
- The API-written-types scan (`services/notify/test/api-written-types.test.ts`) reads the direct insert at
  `timers.ts:156-157`, so it now sees `plan_walkin_offer`, which is known; before fixk it would have flagged
  `plan_walk_in` (confirmed in the test run below).
- `git grep -n plan_walk_in` outside hand-overs finds only `services/notify/test/config-catalogue.test.ts:101` and
  `services/notify/test/templates.test.ts:114`, both asserting the old id stays unknown and has no words.

Rows already stored under the old id: `plan_walk_in` was added in `2e20227f` (plg3t) on `oracle/plg3n1` and never
reached `main` (`git grep -n "plan_walk_in\|walkInOffer" main -- apps services packages supabase` is empty). So no
deployed database holds one; only a developer or test database could. Such a row cannot be sent twice or break the
drain: the drain marks an unknown type `failed` once and moves on (`service.ts:219-221`; `failed` rows are never
picked again, `service.ts:206-207` takes only `queued` or a stale `sending`). It does not block a new offer either:
the timer's `alreadySent` looks only for the new id, so a re-armed K13 on that plan would write one new row. The
person would see at most one walk-in line with words (the old failed row has no content). No migration needed.

### 2. No other catalogue row changed

`git diff b79b486d 2def682c -- services/notify/src/catalogue.ts` is one line: `catalogue.ts:123`, only `, later: true`
removed. Every other field of that row (label, group, base, planBound, liveStates, whatsapp, staleAfterMin, inApp) is
unchanged.

### 3. `night_home_safe` stays `whatsapp: "never"`

`services/notify/src/catalogue.ts:155`: `whatsapp: "never"`, untouched by the diff. Guarded by
`config-catalogue.test.ts` ("the night route's queued type is known": `toMatchObject({ ... whatsapp: "never" ... })`).

### 4. With `later` gone the row behaves as its comment says

Comment `catalogue.ts:122`: "In-app only, so it takes no cap slot."
- `later` is read in one place only, `settingsTypes()` (`catalogue.ts:196-197`). The policy and the drain never read
  it, so removing it changes no sending decision; it only adds the settings switch (finding 2).
- In-app only: `inApp: true` sends `decide()` to `policy.ts:205-207` before any channel is chosen: suppressed with
  `no_channel`, kept, stored with `channel = 'in_app'` and rendered words (`service.ts:229-232`), listed in Activity
  (`api.ts:136`). Never pushed, never WhatsApp (`whatsapp: "never"` too).
- No cap slot: no `planCap` on the row, so `planCapHold` returns null (`policy.ts:150`); and suppressed rows are not
  counted as sent. Test: `config-catalogue.test.ts` "in-app rows never carry a cap flag"; DB test
  `services/notify/test/db/plan-cap.test.ts:148`.
- Live in `locked` and `booking`: `liveStates: ["locked", "booking"]`; any other status is stale
  (`policy.ts:175`), matching the writer, which fires only from those two (`timers.ts:145`) and
  `plan/12-group-loop-build-out.md:201`.

## Test results

(pending; filled in below as each run finishes)
