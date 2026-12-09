# plmin2 review, round 2

Reviewer: fresh session, sonnet, effort medium. Reviewed `git diff 2dbdde28..b69d0b03 -- apps tests` on `oracle/plmin2`.

Round: 2
Findings: 3
Blockers: 0
Majors: 0

1. [minor] apps/api/src/modules/ask/test/tilly-picks-rules.test.ts:75 The `pick_time` case will fail in setup, not in the code under test. `plan()` calls `createPlan` with `shape: "pick_time"` and `options` but no `slots`; `v2.checkSetup` returns `needs_slots` for that shape (packages/huddle-engine/src/v2/plan.ts:48) and `createPlan` answers 400. Fix: pass `slots: [<one ISO time inside the window>]` when `shape` is `pick_time`, or drop the case. Fix this before the server run.
2. [minor] apps/api/src/modules/ask/test/tilly-picks-rules.test.ts:75 and apps/api/src/modules/ask/suggest.ts:121 The `rsvp` case does not test the new rule. An RSVP Plan is locked the moment it is created (`status = 'locked'`, plans/routes.ts and loop.ts `lockLoop`), so `savePicks` throws `PlanNotOpen` (409 `plan_closed`) at the `isOpen` check before it reaches the new shape check. The test expects only 409 and passes without the fix. The new `rsvp` branch is likely unreachable (an RSVP Plan is never open); harmless. Fix: assert `code === "conflict"` for the shape rule and use `pick_time` (if it stays open after create), or accept that the rule is defensive and drop the `rsvp` row.
3. [low] apps/api/src/modules/linkouts/index.ts:99 The agent list is by name, so an older Discord link preview that sends a plain `Firefox/38.0` string (no "Discordbot") is still counted as a person. Missed on the safe side; leave it unless it shows in the numbers.

Tests: pass
Verdict: minors only

## Round 1 majors

1. Four code fixes and `/out` wiring had no test: **fixed in the code that can run, tests for the rest read and plausible but NOT RUN.**
   - `/out` wiring (HEAD and preview agent: 302, `x-robots-tag`, no count; a person and an in-app browser counted): runs and passes (`linkouts.test.ts`, 31 passed).
   - `out` member 404: `planForPicks` already filters `m.state <> 'out'`; the test sets `plan_members.state = 'out'`. Would fail without the fix. Sound.
   - Friend after K3 409 `plan_closed`, organiser still gets picks: `settings.custom_deadline` plus a past `deadline` makes `cutoffOverride` the past time, so `suggestionsCloseAt` is in the past (timers.ts:62-70). Setup is right: `createPlan` takes `mode`, `shape`, `options`, and `suggest_another` is read from `plans.settings` (loop.ts:142, pitches/routes.ts:119). Sound.
   - Suspended staff 403, deleted staff 401: `requireStaff` is the only check for this route; the test inserts `staff_roles (user_id, role='ops')` as the other tests in the file do. Sound.
   - Count that times out still 302: the test takes the same advisory lock key as `pg-store.ts:35` (`linkout|day|kind|id|target`) with `lock_timeout` 500 ms, so the tap waits, gives up, and redirects. The 400 ms floor and zero rows match. Sound, as long as the day and time zone agree (they use the same `linkoutDay` call).
   - `tilly-picks-rules.test.ts` and `linkouts-db.test.ts` could not be run: this session has no Docker daemon. They are owed to the server run. See findings 1 and 2 for the two Tilly cases that will not behave as the builder expects.
2. Tests package typecheck on `import type { Context } from "hono"`: **fixed.** `pnpm --filter @tonightly/tests run typecheck` and `pnpm --filter @tonightly/api run typecheck` both pass.

## Minors and lows fix2 claims

- 4 (agents): **holds.** Checked both ways with the new pattern. Not counted: Slackbot-LinkExpanding, Slack-ImgProxy (via "robots"), TelegramBot, Discordbot, SkypeUriPreview, `WhatsApp/…` (iOS and Android preview), facebookexternalhit, LinkedInBot, Twitterbot, Pinterestbot. Counted: `[LinkedInApp]`, `[Pinterest/iOS]`, TwitterAndroid, Telegram-Android, Twitter for iPhone, FB_IAB, Skype for Business. Only the old Discord string (finding 3) is missed.
- 5 (savePicks host-only rules): **holds, with one open question.** Compared with `addLoopPitch`/`createPitch` (pitches/routes.ts:116-125): the RSVP/pick_time 409 message, the Simple-mode 403 message and the `suggest_another` test are the same; the K3 check is the same. The host and a friend with `suggest_another` still get picks. Not copied: the one-pitch-per-friend limit and the pool maximum (Tilly's picks have their own caps and replace their own earlier picks), which is reasonable. **Open founder question:** friends in Simple mode without `suggest_another` now get no Tilly's picks at all (403). I found no spec in `docs/product/` that says otherwise; Nilay decides if friends should still see picks there.
- 6 and 8 (comment wording): **hold.** The `index.ts` "What is stored" note and the `contract.ts` summary now say what the code does.
- 7 (suspended staff 403, deleted 401): **holds** in the code (`requireStaff` selects `u.status`, 401 if no live row, 403 if suspended). The new test is written, not run.

## Commands run

- `pnpm --filter @tonightly/tests exec vitest run unit/linkouts-minor.test.ts`: 8 passed.
- `apps/api/test/contract/linkouts.test.ts` (memory store, scratch config kept outside the repo): 31 passed.
- `pnpm --filter @tonightly/tests run typecheck`, `pnpm --filter @tonightly/api run typecheck`: clean.
- `npx eslint` on the seven changed files: clean.
- Not run (no Docker): `tilly-picks-rules.test.ts`, `linkouts-db.test.ts`.
