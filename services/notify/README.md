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
| **Done:** tests for every limit and quiet-hour case | see above | 178 tests, 27 SQL checks |
| **Done:** a dry-run tool that shows what a user would get this week | `src/dry-run.ts`, `scripts/dry-run.ts`, staff route `notifyDryRun` | `test/db/dry-run-api.test.ts`; the database is unchanged afterwards |

**Stubbed, and why:**

- **WhatsApp.** In the API, pass `whatsappOutbox: whatsappNotifyOutbox` (apps/api's WhatsApp module).
  The gateway runs only in the WhatsApp worker, so a WhatsApp send is a hand-over: the row moves to
  `whatsapp_queued` and the worker's `notify` job is queued in the same transaction; the worker sends
  with the gateway's send key (the same key as the Plan-wide "It's on" and reminders, so nothing goes
  twice), inside the gateway's STOP, consent, window and budget rules, and records the outcome with
  `recordWhatsAppOutcome` (sent, back to `queued` for a retry, or failed). A row the worker never
  answers for fails after 30 minutes (`src/whatsapp-outbox.ts`). Today the worker sends "It's on"
  (`plan_locked`), `plan_reminder`, `plan_nudge` and `thursday_plan` (template `weekend_ideas`); other types fail as "no WhatsApp template".
  `WhatsAppChannel` and its mock stay for the dry run. No Meta account exists.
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
3. **Consent and switches** (`no_consent`, `type_off`):
   - Alerts need the notification consent given on a wording that names them. C-NOT v1 promises
     only plan updates, so alerts wait for C-NOT v2 (`notify.limits.alert_wordings`, B37 request).
   - Offers (deals) also need the marketing consent.
   - The master switch (`all` row), the type's own switch and muted Crews. A switch turned off is
     off on every channel; WhatsApp stays on for a type only if the person said so.
4. **Channel:** push if the person gave the notification consent and has a phone with the app;
   otherwise WhatsApp, only for Plan messages on the day of the Plan (or any day for a web guest,
   who has no app), with a WhatsApp consent that covers all the person's Plans (C-WAR v1, recorded
   by B19 as `c-war-1`, says "this plan", so WhatsApp waits for `c-war-2`, B37 request), a linked
   number and no STOP; otherwise held
   (`no_consent` or `no_channel`). If every phone refuses a push on the day, WhatsApp is tried.
   SMS is only for sign-in codes, which apps/api sends itself: `queueNotification` refuses them.
   **Thursday ideas** go on WhatsApp instead of push to a person with the marketing consent (C-MKT),
   the WhatsApp consent and the notification consent that covers ideas, while app_config
   `notify.thursday_whatsapp` is `true` (founder decision #14; `false` until Meta approves the
   marketing template `weekend_ideas`). Everyone else gets the push.
5. **Quiet hours:** 23:00–09:00 in the city's time, plus the person's own. The message waits until
   they end, or is dropped if it would be stale by then (`quiet_hours`). Exempt: from 3 hours before
   the person's own Plan until 12 hours after it starts.
6. **Limits** (`limit`):
   - **Alerts** (Thursday ideas, favourite places, new near you, opening tomorrow, deals): none if
     anything was sent to the person today, or 5 in the last 7 days, counting every message; plus
     each type's own limit (new near you 2 a week, favourite place 1 a day, deals 2 a week).
   - **Plan messages:** at most 3 a day, as the consent wording C-NOT promises ("No more than 3 a
     day unless your plan is tonight"). On the day of the person's own Plan there is no cap.
     Invites and join requests never count as "today" (the Plan is not theirs yet), nor do the
     review nudge and Square up, which come after the night.
   - **A venue that needs the person's answer to their own booking** (declined, another time): the
     same quiet hours and daily cap as any Plan message (founder decision #13, 30 Nov 2026). A
     counter-offer lapses in 15 minutes, so one held by quiet hours is dropped as stale but stays in
     Activity, and the booking agent's 15-minute hold moves the booking on by itself.

"Today" is the city's calendar day. Counting is done under a per-person lock, and a send counts
from the moment it is claimed, so two workers can never both use the last slot. Sending is
at least once: if a worker dies after Expo took a push but before it was recorded, it is sent again
after the 5-minute lease (Expo has no idempotency key). A send that keeps failing stops after 4 tries.

## The types

`src/catalogue.ts` lists every type with its rules. Queued by B09 today: `plan_invite`,
`plan_join_request`, `plan_join_approved`, `plan_nudge` (50% and 85% to the deadline),
`plan_extended`, `plan_locked`, `plan_reopened`, `plan_cancelled`. Queued by the night route in
apps/api today: `night_home_safe` ("Baraka got home safe.", to each other member still in the Plan,
on the first "I'm home safe" tap; the first name comes in the payload; dropped after 2 hours; push
only for now, because the WhatsApp worker has no template for it yet). It is not `home_safe`, the
reminder to the person who went home. Made here: `plan_reminder` (the
day before at 18:00, 2 hours before, leave now 45 minutes before), `party_reminder` (the day before
and 3 hours before), `review_nudge` (10:00 the morning after), `thursday_plan` (Thursday 16:00),
`favourite_place_event`, `opening_soon`, `new_near_you` (11:00 daily). Ready for others to send:
`booking_*` (B29), `squareup_*` (B23/B16), `home_safe` (B28). Queued by the database (pt28,
DECISIONS #50): `freed_up`, "a table or ticket you asked about frees up", when a Plansy booking at the
place is cancelled or a sold-out event is back on sale; an alert (1 a day, 5 a week, the alert wording),
push only, dropped if the person switched the alert off or the listing was taken down. Queued by the
parties module, only while parties are on: `party_join_request`, `party_rsvp` (host); `party_accepted`, `party_declined`,
`party_updated`, `party_message`, `party_cancelled` (guests). They never carry an address, a door code, an answer to the
host's question or the host's words, and never go on WhatsApp. Known but not produced yet (V1):
`deal_alert`, `group_memory`, `win_back`.

## Use it

```ts
import { connect, createNotifyJobs, ExpoPush, MockWhatsApp, Notifier, queueNotification } from "@tonightly/notify";

const notifier = new Notifier({ db: deps.db, push: new ExpoPush({ fetch }), whatsappOutbox: whatsappNotifyOutbox });
// Inside a write, so the message exists only if the change commits (the insert wakes the worker):
await queueNotification(tx, { userId, type: "booking_confirmed", payload: { planId } });
// The worker's jobs (one line in apps/api/src/worker/handlers.ts):
const notifyJobs = createNotifyJobs({ db: deps.db, notifier });
```

`deps.db` is apps/api's `Db`: services/notify only needs its `service(actor, fn)` method and the
API's column transform. Payloads carry IDs and small values only (`planId`, `placeId`, `eventId`,
`crewId`, `when`, `expiresAt`); the words are made at send time from the live rows.

## The dry run

It runs the real producers and policy on a simulated clock, for at most 7 days, in one transaction
that is always rolled back. It decides only rows made inside that transaction and takes a lock of
its own, so it never holds up or claims a real message, and it wakes no worker. Messages already
waiting for the person in the live queue are not shown. The staff route asks for a reason, which
apps/api writes to `audit_log`.

## Run it

```bash
pnpm install                                            # from the repo root
pnpm --filter @tonightly/notify test                    # 123 unit tests, no database
pnpm --filter @tonightly/notify test:db                 # builds tonightly_b24 (about 7 s), then 55 database tests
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
  19:15  push     plan_reminder: Nearly time | Saffron Yard at 8pm. Time to get ready.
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
   cap of one push a day would hide the vote nudges and "It's on" that the core loop needs. Every
   message counts toward the budget, and an alert goes only if the budget is free; Plan messages
   keep the consent wording's 3 a day, without exceptions except the day of the person's own Plan.
   Founder question in STATUS.md.
2. **"Tonight" has two widths.** For the cap, the whole day of the person's own Plan; for quiet
   hours, only from 3 hours before it starts (a 03:00 nudge for a 20:00 dinner still waits).
3. **The review nudge is a Plan message**, so a busy Plan week does not block the morning-after
   "How was it?" (plan/03 lists it under the plan manager). It is never "tonight".
4. **Thursday ideas are push only**, although docs/product/18 allows WhatsApp for people who opted
   in: C-WAR's own words are "only messages about your plans and bookings", and Meta would likely
   class "3 ideas for Saturday" as marketing (R8). One per person a week, for their most active
   Crew they have not muted, and not if they already have a Saturday Plan or party.
5. **Alerts wait for a consent that names them** (C-NOT v2). Until B37's wording is in the app, no
   alert goes out; Plan messages are not affected.
6. **Held-back messages stay in Activity** (channel `in_app`), and so do messages no phone took,
   unless they no longer apply, the person switched them off, or they are offers without the
   marketing consent. Two party notices are a line in Activity also when switched off (`keepsLine` in the
   catalogue): the party is called off, and "Not this time" to a guest who had been let in. Blocks still hold.
   If the party is called off before that no went out, the guest gets the call-off instead (`noNotSent` in its payload).
7. **Ideas and new-near-you come from B25's feeds** (`ranking.feed`, `this_weekend` and
   `new_this_week`), so the person's hard limits always apply. Favourite-place events check age
   limits here the way B25 does: nobody is asked their age, so only "I'm under 18" or a date of birth
   the person gave leaves an 18+ or 21+ event out. "Often visited" needs personalisation on.
8. **Only "device not registered" deletes a device.** A token we cannot read, or a web device, is
   left alone.
9. **The wake trigger takes no lock.** It adds a drain job only if none is waiting; two at once is
   possible and harmless.
10. **WhatsApp waits for an account-wide consent wording** (`c-war-2`), as alerts wait for C-NOT v2.
    WhatsApp is a mock until B22 anyway.
11. **Favourite-place alerts found from visit history name neither the place nor the event on the
    lock screen** ("New at a place you like"); both are in the app. Saved places keep the name.
12. **Wording versions are compared without regard to case** (B19 records `c-war-1`).
