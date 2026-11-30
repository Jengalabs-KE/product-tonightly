# @tonightly/notify (B24): notifications

## Hand-over (30 Nov 2026, branch `oracle/tonightly-notify`)

**What it does for people:** the right message, on the right channel, never too many. A person gets
"It's on", reminders before a Plan and nudges to vote on their phone; on the day of a Plan, WhatsApp
if their phone can't be reached; Thursday weekend ideas and alerts about places they like, but at
most one such alert a day and five a week; nothing between 23:00 and 09:00 unless their Plan is
tonight. Every message they did not get on the lock screen is still in Activity, and the reason it
was held back is logged.

**Done (every item in plan/04 B24):**

| Brief item | Where | Proof |
| --- | --- | --- |
| One `send()` used by everything | `src/service.ts`: `Notifier.send()`, and `queueNotification(tx, …)` inside a caller's transaction | `test/db/delivery.test.ts` |
| Channel choice: push first; WhatsApp utility for day-of messages to people who opted in; SMS only for sign-in codes | `src/policy.ts` step 4, `src/catalogue.ts` (`whatsapp`, `sms`) | `test/policy.test.ts` "channel", a property test that SMS is never chosen for anything else |
| Consent checks | `src/facts.ts` (latest `consents` row), `src/policy.ts` step 3 | policy and delivery tests (missing, withdrawn, marketing) |
| Limits: 1 push a day, 5 a week, quiet hours 23:00–09:00 except tonight's Plan | `src/policy.ts` steps 5–6, numbers in `app_config` `notify.limits` | 30+ limit and quiet-hour cases, 5 property tests, end-to-end tests on the real tables, a two-worker race test |
| Per-type switches | `notification_prefs` rows per type and an `all` row; `src/api.ts` | policy, delivery and API tests |
| Templates in the brand voice | `src/templates.ts` | `test/templates.test.ts`: every type, lock-screen lengths, brand rules, nothing private, hostile names |
| Expo push with receipts | `src/channels/expo.ts`; `Notifier.receipts()` | `test/expo.test.ts` (fake fetch, Expo's documented shapes); receipts end to end |
| Schedule: reminders, nudges, Thursday ideas, favourite-place and new-near-you alerts | `src/producers.ts`, `src/jobs.ts`, `job_schedules` rows in the migration | `test/db/producers.test.ts` |
| Suppression reasons logged | `notifications.state = 'suppressed'` with `suppression_reason` and the plain reason in `last_error` | every held-back test checks the reason |
| **Done:** tests for every limit and quiet-hour case | see above | 160 tests, 27 SQL checks |
| **Done:** a dry-run tool that shows what a user would get this week | `src/dry-run.ts`, `scripts/dry-run.ts`, staff route `notifyDryRun` | `test/db/dry-run-api.test.ts`; the database is unchanged afterwards |

**Stubbed, and why:**

- **WhatsApp.** `WhatsAppChannel` is an interface with a recording mock. The real adapter on top of
  `services/whatsapp` (templates, the 24-hour window, STOP, the cost meter) is B22's, which owns the
  go-live. No Meta account exists.
- **Expo.** The adapter is complete but has never talked to Expo: there is no Expo project or test
  build (founder's account, plan/00 decision 6). The answers it is tested against are hand-written in
  Expo's documented shapes (`fixtures/expo/README.md`). Expo push itself is free.
- **Not mounted yet.** The routes and worker jobs are ready for apps/api, which B09 owns. One-line
  requests are in `STATUS.md`. Until they land, nothing calls `drain()` in a running worker.

**Changes needed outside this folder** (one line each, in the root `STATUS.md`, B24 section).

## How it decides (the order of the checks)

1. **Account:** suspended, being deleted or gone: nothing (`account_inactive`).
2. **Still true:** past its expiry, the Plan moved to a stage the message does not fit, the Plan's
   time changed since a reminder was made, or the person left the Plan: dropped (`stale`).
3. **Consent and switches:** offers need the marketing consent; the master switch (`all` row), the
   type's own switch and muted Crews (`type_off`).
4. **Channel:** push if the person gave the notification consent and has a phone with the app;
   otherwise WhatsApp, only for Plan messages on the day of the Plan (or any day for a web guest,
   who has no app), with the WhatsApp consent, a linked number and no STOP; otherwise held
   (`no_consent` or `no_channel`). SMS only for sign-in codes. If every phone refuses a push on the
   day, WhatsApp is tried as a fallback.
5. **Quiet hours:** 23:00–09:00 in the city's time, plus the person's own. The message waits until
   they end, or is dropped if it would be stale by then (`quiet_hours`). Exempt: from 3 hours before
   tonight's Plan until 12 hours after it starts, and sign-in codes.
6. **Limits** (`limit`):
   - **Alerts** (Thursday ideas, favourite places, new near you, opening tomorrow, deals): none if
     anything was sent to the person today, or 5 in the last 7 days, counting every message; plus
     each type's own limit (new near you 2 a week, favourite place 1 a day, deals 2 a week).
   - **Plan messages:** at most 3 a day (the consent wording C-NOT), except essential ones (It's on,
     called off, reminders, bookings, home safe) and anything about a Plan that is today.
   - **Today's Plan:** no limit.

"Today" is the city's calendar day. Counting is done under a per-person lock, so two workers can
never both use the last slot.

## The types

`src/catalogue.ts` lists every type with its rules. Queued by B09 today: `plan_invite`,
`plan_join_request`, `plan_join_approved`, `plan_nudge` (50% and 85% to the deadline),
`plan_extended`, `plan_locked`, `plan_reopened`, `plan_cancelled`. Made here: `plan_reminder` (the
day before at 18:00, 2 hours before, leave now 45 minutes before), `party_reminder` (the day before
and 3 hours before), `review_nudge` (10:00 the morning after), `thursday_plan` (Thursday 16:00),
`favourite_place_event`, `opening_soon`, `new_near_you` (11:00 daily). Ready for others to send:
`booking_*` (B29), `squareup_*` (B23/B16), `home_safe` (B28). Known but not produced yet (V1):
`deal_alert`, `group_memory`, `win_back`.

## Use it

```ts
import { connect, createNotifyJobs, ExpoPush, MockWhatsApp, Notifier, queueNotification } from "@tonightly/notify";

const notifier = new Notifier({ db: deps.db, push: new ExpoPush({ fetch }), whatsapp: b22Adapter });
// Inside a write, so the message exists only if the change commits (the insert wakes the worker):
await queueNotification(tx, { userId, type: "booking_confirmed", payload: { planId } });
// The worker's jobs (one line in apps/api/src/worker/handlers.ts):
const notifyJobs = createNotifyJobs({ db: deps.db, notifier });
```

`deps.db` is apps/api's `Db`: services/notify only needs its `service(actor, fn)` method and the
API's column transform. Payloads carry IDs and small values only (`planId`, `placeId`, `eventId`,
`crewId`, `when`, `expiresAt`); the words are made at send time from the live rows.

## Run it

```bash
pnpm install                                            # from the repo root
pnpm --filter @tonightly/notify test                    # 114 unit tests, no database
pnpm --filter @tonightly/notify test:db                 # builds tonightly_b24 (about 7 s), then 46 database tests
pnpm --filter @tonightly/notify test:sql                # 27 pgTAP checks of the B24 migration
bash services/notify/scripts/run-sql-tests.sh supabase/tests   # B08's and B09's suites on tonightly_b24
pnpm --filter @tonightly/notify db:demo                 # a made-up week in tonightly_b24
pnpm --filter @tonightly/notify dry-run -- --demo       # what that person would get
pnpm --filter @tonightly/notify dry-run -- --user <uuid> --from 2027-02-01 [--days 7] [--json]
```

The database tests and scripts use only `tonightly_b24` (they refuse any other name). The shared
`postgres` database is never touched. `NOTIFY_DB_REUSE=1` skips the rebuild.

The demo dry run prints:

```
Tuesday 2 Feb
  11:00  push     opening_soon: Opens tomorrow | Mercato Verde opens tomorrow. Want to go?
Thursday 4 Feb
  11:00  push     favourite_place_event: New at Hornbill Taproom | Jazz night, Fri 12 Feb at 9pm.
Friday 5 Feb
  18:00  push     plan_reminder: Tomorrow | Saffron Yard, tomorrow at 8pm.
Saturday 6 Feb
  18:00  push     plan_reminder: See you soon | Saffron Yard at 8pm. Directions are in the app.
  19:15  push     plan_reminder: Time to go | Leave now to make your 8pm at Saffron Yard.
Sunday 7 Feb
  10:00  push     review_nudge: How was it? | How was Saffron Yard? Rate it in one tap.
```

## Tables (migration `20261202120000_b24_01_notify.sql`)

- `notifications` gains: `class`, `dedupe_key` (unique per person), `deliver_after`, `claimed_at`
  (a 5-minute lease while a send is in flight), `attempts`, `content` (the words), `deliveries`
  (device IDs and Expo ticket IDs, never tokens), `sent_at`, `delivered_at`, `opened_at`,
  `last_error`; states `sending` and `failed`; reasons `type_off`, `no_channel`, `stale`,
  `account_inactive`. Retention stays B08's 90 days.
- `notification_prefs` gains `muted_crews`. The row with type `all` holds the master switches and
  the person's own quiet hours. A missing row means on. B08's column default for `whatsapp` is
  false, so whoever writes a row must say `whatsapp` explicitly (`updateSetting` does).
- `app_config`: `notify.limits`, `notify.schedule`. `job_schedules`: six `notify_*` rows.
- A statement trigger enqueues one `notify.drain` job whenever rows are queued.

## Decisions made here (for review)

1. **"1 a day, 5 a week" limits alerts, not Plan messages.** docs/product/18 says "all types", but a
   cap of one push a day would hide the vote nudges and "It's on" that the core loop needs. So every
   message counts toward the budget, and an alert goes only if the budget is free; Plan messages have
   their own cap of 3 a day (C-NOT) and essential ones pass it. Founder question in STATUS.md.
2. **"Tonight" has two widths.** For limits, the whole day of the Plan; for quiet hours, only from 3
   hours before it starts (a 03:00 nudge for a 20:00 dinner still waits).
3. **The review nudge is a Plan message**, so a busy Plan week does not block the morning-after
   "How was it?" (plan/03 lists it under the plan manager).
4. **Thursday ideas are push only**, although docs/product/18 allows WhatsApp for people who opted
   in: Meta would likely class "3 ideas for Saturday" as marketing, and the risk register's R8 is a
   suspended number. One per person a week, for their most active Crew they have not muted, and not
   if they already have a Saturday Plan.
5. **Held-back messages stay in Activity** (channel `in_app`) unless they no longer apply or the
   person switched them off.
6. **Offers (deals) need the marketing consent**; other alerts need only the notification consent
   and their switch.
7. **Ideas and new-near-you come from B25's feeds** (`ranking.feed`, `this_weekend` and
   `new_this_week`), so the person's hard limits always apply. Favourite-place events check age
   limits here (an 18+ event is never offered to someone under 18).
8. **Only "device not registered" deletes a device.** A token we cannot read, or a web device, is
   left alone.
