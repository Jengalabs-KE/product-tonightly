Status: finished
Model and effort I ran as: Opus 5.5 (claude-opus-5-5), medium

What I did: Added two alert producers in `services/notify/src/producers/`: the Thursday weekend-plan nudge to the organiser of each active Crew with no weekend plan, and saved-place alerts for a new event or offer, capped at one per person per place per day. Both leave out opted-out people before they queue anything. They only write to `public.notifications`. The existing drain still decides the channel, quiet hours and the alert limits. Tests run on a fake clock: pure rules without a database, plus the real tables with the drain.

Files changed:
- services/notify/src/producers/index.ts (exports, plus a wiring note)
- services/notify/src/producers/rules.ts (pure rules: Thursday window, week key, opt-out, per-place-per-day pick)
- services/notify/src/producers/people.ts (loads the latest consents and notification_prefs for a set of people)
- services/notify/src/producers/thursday-nudge.ts (`produceThursdayNudge`)
- services/notify/src/producers/saved-place.ts (`produceSavedPlaceAlerts`)
- services/notify/test/al-producers.test.ts (25 unit tests, fake clock, no database)
- services/notify/test/db/al-producers.test.ts (12 tests on the real tables, own database `tonightly_b24_al`, dropped afterwards)
- .handover/plalerts-al.md

Tests run and result (every run went through the heavy-test gate):
- `pnpm install --frozen-lockfile`: pass
- `pnpm --filter ./services/notify typecheck`: pass (exit 0)
- `pnpm --filter ./services/notify test`: pass
  ```
   Test Files  6 passed (6)
        Tests  159 passed (159)
  ```
- `npx eslint src/producers test/al-producers.test.ts test/db/al-producers.test.ts`: pass (exit 0)
- Database tests: `NOTIFY_DB_NAME=tonightly_b24_al NOTIFY_DB_URL=…/tonightly_b24_al npx vitest run --config vitest.db.config.ts test/db/al-producers.test.ts test/db/producers.test.ts`: pass
  ```
   Test Files  2 passed (2)
        Tests  25 passed (25)
  ```
  (This builds its own database `tonightly_b24_al` from the migrations. The run also includes the existing B24 producer tests, to show nothing next to mine broke.)

Self-check against the brief:
- **The Thursday nudge fires once a week, only for Crews with no weekend plan (test).** Unit tests: the window opens on Thursday 12:00–18:00 in the city's time only, and every run in a week shares the key `thursday_plan:<ISO week>`, which changes the next week. DB test "fires on Thursday afternoon only, to the organiser only, once a week": nothing on Wednesday, Thursday morning, Thursday evening or Friday. Exactly one row from several Thursday runs. A Crew member who is not the organiser gets nothing. The next Thursday gives one more. DB test "nothing for a Crew that already has a plan for the weekend": a plan dated Saturday blocks the nudge, and so does a plan timed for Sunday. A called-off plan and next week's plan do not block it. DB test: an organiser of two quiet Crews gets one nudge, about the most active Crew. If that Crew is muted, the nudge goes to the next one.
- **Saved-place alerts are capped per user per place per day (test).** Unit tests: `pickSavedPlaceAlerts` returns one pick per person, place and day. It prefers the soonest event over an offer, in any input order (a shuffle test runs 20 rounds). A key already used today blocks the place until tomorrow. DB tests: 2 events and an offer at one saved place give 1 alert. A new event later the same day, picked up by runs at 13:00 and 22:00, gives nothing more. The next day the place may alert again, with an item not sent before. Two saved places are capped separately.
- **Opted-out users and quiet hours get nothing (tests).** Opt-out: unit tests on `optOutReason` cover consent withdrawn or missing, a consent wording that covers plan updates only (C-NOT v1), the master switch off, the type's own switch off, a muted Crew, and offers without the marketing consent. DB tests show these people get no row at all, not even a held-back one in Activity. Quiet hours: unit tests on the real `decide()` cover all three types. At 23:30 the alert waits until 09:00, and it is dropped if it would be stale by then. The person's own quiet hours over Thursday afternoon hold it too. DB tests run the producer and then the real `Notifier.drain`: Thursday 16:00 with own quiet hours 14:00–19:00 gives queued, nothing sent, then sent at 19:00. A saved-place alert made at 23:30 gives queued, nothing sent, then sent at 09:00.
- **The hand-over says `Status: finished` and is pushed.** Committed on `oracle/plalerts-al-a1`. This is a server session, so I committed and did not push, as the brief says.

Known limits:
- **Not wired into the worker yet.** `src/jobs.ts` and `src/index.ts` are outside the files I may touch. Three one-line changes are needed (written at the top of `src/producers/index.ts`):
  - `notify.thursday_ideas` calls `produceThursdayNudge`.
  - `notify.alerts` calls `produceSavedPlaceAlerts` in place of `produceFavouritePlaceEvents`.
  - `src/index.ts` exports `./producers/index`.

  Until then the producers are tested but no worker calls them. The new nudge uses the same `thursday_plan:<week>` key as the old `produceThursdayIdeas`, so if both run, a person still gets one a week.
- The old `src/producers.ts` file and the new `src/producers/` folder sit side by side. `import "./producers"` still resolves to the file. A later tidy-up could merge them.
- **Offers go out as `deal_alert`.** It already exists in the catalogue with a template, and it needs the marketing consent. The catalogue marks it `later: true`, so the settings screen does not list a switch for it yet. The master switch and the marketing consent still apply. Removing `later` is a one-line change in `src/catalogue.ts` (not in my files).
- The `thursday_plan` template says "3 ideas for Saturday…", so the nudge needs ideas from B25's This weekend feed. If the feed returns none, the organiser is skipped (counted as "no ideas").
- **Only active Crews get the nudge:** made, or had a plan made, within `schedule.activeCrewDays` (60 days). This avoids nudging dead Crews, following Q8's "each active crew".
- **The organiser** is `crews.created_by` while that person is still a member, otherwise the first `owner` member.
- A new offer is found by `deals.created_at` in the last 26 hours, because deals have no `first_seen`. An offer blocked by the per-place cap on its first day is not alerted later.

What is left or risky: the wiring above (owner of `src/jobs.ts`). Nothing else.

## Founder said
nothing
