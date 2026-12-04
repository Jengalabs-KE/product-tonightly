# 22. The habit loop

Written 4 Dec 2026 for build-plan row `pbp03`. A spec only: no code. Status: **draft for review** (`pbp14`), then for Nilay.

**What a person gets.** On a Thursday afternoon, one message with three ideas for the weekend, if their crew has nothing planned. One tap opens a ready plan; one more shares it. On the night, only messages about that plan. The morning after, one "How was it?". On Sunday, a card in the app with what friends did. That is all we start ourselves in a normal week. Every kind of message can be muted with one tap, from the message itself. A kind that is ignored three times goes quiet by itself.

**The aim.** Going out is a weekly habit, not a daily one. So we do not chase daily opens or minutes in the app. The aim: **when someone thinks "what are we doing this weekend?", Plansy is what they open, because last time it worked.**

**The seven parts.**

1. [Triggers](#1-triggers): what brings a person back, and who may start it.
2. [The weekly rhythm](#2-the-weekly-rhythm): what may reach a person on each day.
3. [Alert rules](#3-alert-rules): consent, caps, quiet hours, mute, quietening, which alert wins.
4. [The never list](#4-the-never-list): what we will not build, and the test that keeps it out.
5. [The words of each new alert](#5-the-words-of-each-new-alert).
6. [Measures](#6-measures): each one's exact definition and the events it reads.
7. [The experiment register](#7-the-experiment-register): switch, arms, measure, guardrail and stop rule for each.

Then: [what this spec changes](#what-this-spec-changes-or-found), [questions for Nilay](#questions-for-nilay), [questions for the advocate](#questions-for-the-advocate) and [the rows that build it](#the-rows-that-build-it).

## Sources and how to read this

| Source | Where | Used for |
| --- | --- | --- |
| The build plan, section 5 and wave 5 | `plan/PLANSY-BUILD-PLAN-2026-12-03.md` on branch `oracle/plansy-bplan-plan-mac` (read at `e9c03500`) | The loop, the rhythm, the measures, X1 to X6, the never list, rows `pbp93` to `pbp121` |
| The engagement addendum, section 3 | `plan/EXPLORE-ENGAGEMENT-2026-12-03.md` on branch `oracle/tonightly-engage-plan-mac` | Alert rules in detail; the guardrail per experiment |
| The alert service as built | `services/notify/src/catalogue.ts`, `policy.ts`, `config.ts`, `templates.ts`, `producers/` | Every type, limit and word that exists today |
| The tracking plan as built | `packages/analytics/src/plan.ts` | Every event that exists today |
| The measures as built | `services/warehouse/tonightly_warehouse/funnel.py` | How D7, D30, crews planning and alert opens are counted today |
| Metrics | `docs/product/13-metrics.md` | Targets and the north star |
| Consent wording | `docs/legal/07-consent-wording.md` | C-NOT, C-PER, C-MKT, C-WAR |
| The Explore spec | `docs/product/20-explore-and-things-to-do.md` on branch `oracle/pex02-fix1-mac` (not merged) | The time windows, the Explore request, the consent map, "Not for me" |
| The trending and good-for spec | `docs/product/21-trending-and-good-for.md`: **not written yet** (`pbp02`, queued) | Named here for the trending windows, the reason sentences and the good-for tags. Where this spec says "doc `21`", the words wait for it |
| Founder decisions | `DECISIONS.md` (repo) | #11 push limits, #12 consent v2, #13 quiet hours, #14 Thursday on WhatsApp, #21 advocate, #40 nothing paid, #43 how the app should feel |
| The play spec | `design/prototype-v2/MOTION-AND-PLAY.md` | Crew streaks, Stamps, the drop (decision #43) |
| Respia 2020 | `knowledge/respia-2020/A-product-record.md` | The old app had pushes only inside the group flow (activate, suggest, vote) and no rules on timing. Nothing to carry over beyond that |

**Decision numbers.** "Repo #11" is row 11 of the repo's `DECISIONS.md`. "Plan decision 31" is row 31 of section 8 of the build plan. **Plan decisions 20, 38 and 40 are drafts, not settled** (note on the build plan at Plansy main `7eff3f8a`). So every target in part 6 is a draft (plan decision 38).

**Marks.** [B] built on `main` (checked 4 Dec at `b9018383`). [R] a queued row builds it. [E] an estimate. [N] new in this spec: not in the plan; review it.

**Names.** An **alert** is a message we start ourselves (catalogue `base: "alert"`). A **plan message** is about a plan the person is in. A **crew** is a saved group of friends. The **organiser** of a crew is the person who made it, while they are still in it, or else its first owner [B].

---

## 1. Triggers

### The loop in one table

| Part | What it is here | State |
| --- | --- | --- |
| Trigger from outside | Thursday weekend ideas. "You're invited" from a friend. News at a saved place. A match for "tell me when". A new event that fits what you saved (with consent). Sunday: what friends did, in the app | First three [B]. Others [R] |
| Trigger from inside | "What's on tonight?" in your head; a friend's link; a poster in a chat | Ask bar on Explore (`pex41`); share to Plansy (`pex48`) |
| One-tap action | **One tap to a ready plan, one more to share it.** From an alert, an answer, a card or a friend's Take | `pbp62`, `pbp63`, `pbp94`, `pui18` |
| Reward | A good night that happened with little work. In the app: "It's on", friends' reactions, answers that get better | Mostly [B] |
| Investment | Tastes, crews, saves, Takes, watches. Each makes the next answer better, and "Why this" says so | `pex32`, `pex34` |

**The investment belongs to the person.** They can see it, switch it off, export it and delete it. A habit that holds people by hiding the door is not the one we want.

### Every trigger from outside

"Type" is the name in `services/notify/src/catalogue.ts`. All alerts are in the settings group "ideas". "Consent" is what must be granted before it is sent; C-NOT v2 means the notification consent in a wording that covers ideas (repo #12). The code asks for it as `c-not-2` (`alertWordings` [B]), **but the wording does not exist yet**: `docs/legal/07-consent-wording.md` has only C-NOT v1, which promises plan updates only. **So no alert in this table can reach anyone until C-NOT v2 is written, reviewed and live** (part 3, "Prerequisites, in order"). "C-PER" is the personalisation consent; a missing answer must read as **no** (prerequisite 2).

| Type | Who gets it | When | Only if | Consent | Channel | State |
| --- | --- | --- | --- | --- | --- | --- |
| `thursday_plan` | The organiser of an active crew (2 or more members; made or planned in the last 60 days) | Thursday 16:00 | The crew has no plan Friday to Sunday; the crew is not muted; one a week | C-NOT v2. **Taste-ranked ideas also need C-PER**: the three ideas come from `ranking.feed(..., 'this_weekend')`, which ranks by learned taste. **Without C-PER the ideas must be popular picks** (target behaviour) | Push. WhatsApp instead for people with C-MKT and WhatsApp, once Meta approves the template (repo #14; held in `pbp134`) | [B] in the code, but **cannot reach anyone until C-NOT v2 exists** (prerequisite 1). "Popular picks without C-PER" is **not built**: the feed reads only the `taste_profiles.personalisation` column, which defaults to yes (prerequisite 2). Ideas from the Explore request in `pbp94`; trending in `pbp102` |
| `favourite_place_event` | Anyone who saved the place; or who went there 2 or more times in 90 days | Daily run, 11:00 | A new verified event there; one per place per day | C-NOT v2; visits also need C-PER | Push | [B] |
| `opening_soon` | Anyone who saved a place that opens tomorrow | Daily run, 11:00 | The place opens tomorrow | C-NOT v2 | Push | [B] |
| `new_near_you` | People whose taste fits a new place in their area | Daily run, 11:00 | Opened in the last 7 days; 2 a week at most | C-NOT v2 and C-PER | Push | [B] |
| `watch_match` [N name] | The person who made the watch | Daily run, 11:00 | A newly published item matches the watch; the first match only; the watch then ends. **If that alert is suppressed** (limit, quiet hours, type off, no consent, and today every alert until C-NOT v2), the Activity row is still written and the watch still ends, so the person can learn it matched | C-NOT v2 | Push | [R] `pbp93` |
| `taste_match` [N name] | People with at least 3 saves or visits of one kind | **Tuesday 11:00** [N] | One new verified event a week that fits; switched on (off by default, plan decision 34) | C-NOT v2 and C-PER | Push | [R] `pbp100` |
| `saved_trending` [N name] | Anyone who saved the item | Daily run, 11:00, Monday to Thursday | The item starts trending for tonight or the weekend (doc `21`) | C-NOT v2 | Push | [R] `pbp102` |
| `deal_alert` | Anyone who saved the place | Daily run, 11:00 | A new offer at the place; shares the one-per-place-per-day cap with `favourite_place_event` | C-NOT v2 and C-MKT | Push | [B] (the saved-place run queues it; marked `later`, so it is not on the settings screen yet). Nothing here changes it |
| `group_memory` | A crew member | Later | A good night a year ago | C-NOT v2 | Push | Catalogued, not produced. Not in this spec's beta |
| `win_back` | Someone with no app open in 21 days | Later | One strong idea | C-NOT v2 | Push | Catalogued, not produced. Its stop rule is in part 3 |

**Plan messages are triggers too, but not alerts.** `plan_invite` ("You're invited") comes from a friend's action, not from us. Plan messages follow the 3-a-day cap and quiet hours. **They are not alerts, but they do count against the alerts' caps as built** (part 3, "The budget"): a plan message sent that day or in the last 7 days can block an alert [B]. `review_nudge` ("How was it?") is a plan message, sent once per plan at 10:00 the morning after [B].

**What never pushes.** The Sunday recap (in the app only, plan decision 33). `take_counted` [N name], "your Take helped", goes to Activity only (part 5 says why). Stamps, challenges, ranks and reactions (the play spec: "never push").

### Every trigger from inside

| Trigger | Where it lands | What it carries | Row |
| --- | --- | --- | --- |
| The Ask bar on Explore | Ask, with Explore's window and area filled in | The Explore request (doc `20`, part 3) | `pex41`, `pex44` |
| Explore opened | The window that fits the clock (or Tonight, by experiment X1) | The window | `pex41` |
| A friend's plan link | The plan, or the guest page | The plan | [B] |
| Share to Plansy (a link, a poster, a screenshot) | Ask; a social link is shown, never fetched | The user's own item | `pex47`, `pex48` |
| The Today feed | Cards with "Plan this" | The card's request | [B], `pbp63` |
| The Sunday recap card | Seen, then "Plan this" | Friends who share | `pbp101` |
| A watch the person made ("Tell me when one shows up") | Ask, when nothing is found | The parsed request only | `pbp93` |

---

## 2. The weekly rhythm

City time (Nairobi). These are the only slots in which we start anything. Plan messages (votes, "It's on", reminders, bookings) go whenever the plan needs them, inside quiet hours and their own cap.

| Day | What we may start | Slot | What the person does |
| --- | --- | --- | --- |
| Monday | Saved-place news, a watch match, an opening, a saved item trending | 11:00 | Browse, save, ask |
| Tuesday | As Monday; **plus** one taste match a week for people who turned it on [N] | 11:00 | Browse, save, ask |
| Wednesday | As Monday. (Experiment X4's third arm moves the weekend alert here, 18:00) | 11:00 | Browse, save, ask |
| Thursday | **At most one weekend alert, to the organiser of a crew with no plan.** The 11:00 run holds back for that person (part 3, "The Thursday slot") | 16:00 (X4 arms: 12:30) | One tap to a plan, one to share |
| Friday | Plan messages only | | Go out |
| Saturday | Plan messages only | | Go out |
| The morning after | "How was it?" once per plan | 10:00 | One-tap rating; maybe a Take |
| Sunday | Nothing pushed. A card in the app from 10:00 with what friends did | In the app | React, save, plan next week |

**Why taste matches go on Tuesday** [N]. The plan names no day for them (`pbp100`). Thursday belongs to the weekend alert, and with 1 alert a day a Thursday taste match would block it. Wednesday is X4's third arm. Tuesday is early enough to plan the weekend from.

**Why nothing new on Friday and Saturday.** By then the weekend is planned or not. A trending alert on Friday afternoon would compete with plan messages for the same lock screen.

**Times are settings** (`notify.schedule` in `app_config` [B]): `alerts_at` 11:00, `thursday_at` 16:00, `review_nudge_at` 10:00, `day_before_at` 18:00 (repo #15). A new `taste_match_day` setting is needed (`pbp100`); default Tuesday.

---

## 3. Alert rules

### Prerequisites, in order

Nothing in this spec reaches a person, and no alert or experiment goes to the beta, until both are done.

**1. C-NOT v2 (first).** The notification consent in a wording that names ideas and new places. **It does not exist:** `docs/legal/07-consent-wording.md` has only C-NOT v1 (register: current version 1). Without a `c-not-2` record, policy step 3 suppresses every alert, so `thursday_plan` [B] **cannot reach anyone** until this is live.

| Part | Decision |
| --- | --- |
| Owner | **B37** (`STATUS.md`: "C-NOT v2 that names ideas and new places … recorded as `c-not-2`; until then no alert goes out"), or a new `pbp` row if B37 is closed. One owner; Nilay names it. (Prerequisite 2 has two owners: `pex31` and a row Nilay names, below.) |
| Review | The advocate reviews the wording (repo #12, #21) before it goes live |
| Record of processing | **P17** (`docs/legal/08-record-of-processing.md`) gives the purpose as "Plan updates". It must change to "Plan updates, and ideas and alerts we start" for C-NOT v2, with the ideas types named, and the retention and recipients checked again |
| Re-ask rule, person said yes to v1 | Rule 9 of doc 07: a material change needs a new ask. They keep plan updates and get no alert until they answer v2. **Real choice, not decided here** (question 6): ask once, as a card in the app, never as a push |
| Re-ask rule, person said no to v1 (or "Not now") | **Conflict, not decided here.** The never list says "a consent is asked once; after that only from settings"; rule 9 says a new wording is a new ask. v2 is a different promise from v1, so a v1 no may not cover it. Options in question 6; the advocate decides whether a v1 no is a v2 no |

**2. A missing, refused or withdrawn personalisation answer reads as no.** Today a person never asked about C-PER is treated as a yes. A person who said no at sign-up, or who withdrew C-PER later in Settings, is not fully covered either: nothing sets the `taste_profiles.personalisation` column to false, and `STATUS.md` records that C-PER's Settings promise, "deletes your taste profile within 24 hours" (`apps/mobile/src/features/settings/consents.ts`), is **not built** (B37 with B25 and B14). The alert producers read the latest consent row, so a "no" already stops their alerts. `ranking.feed` reads only the column, so the Thursday ideas stay taste-ranked after a withdrawal. A missing answer, a "no" and a withdrawal must all read as **no in all four places**, as one change with one owner and one test each:

| Place | Built today | Needed |
| --- | --- | --- |
| `produceFavouritePlaceEvents` (`producers.ts`, visits path) and `producers/saved-place.ts` | `coalesce((select tp.personalisation ...), true)`, and a missing consent row reads as granted | Missing reads as no |
| `new_near_you` producer (`producers.ts`) | Same reading of a missing consent row | Missing reads as no |
| `taste_profiles.personalisation` column | `boolean not null default true` (`supabase/migrations/20261130100100_b08_02_reference_and_people.sql`) | Default false; a row is true only when C-PER is granted. Onboarding (`..._b25_04_taste_embeddings_rights.sql`) writes the taste row without reading the C-PER answer, so it must stop doing so or read it. **A "no" at sign-up, or a withdrawal in Settings, sets the column to false at once, in the same transaction as the consent write.** Only deleting the stored taste profile may take up to the promised 24 hours. This is the unbuilt deletion in `STATUS.md` |
| `ranking.feed` | Gates on the `taste_profiles.personalisation` column only, never on the consent | Reads the corrected column; without it the three Thursday ideas are popular picks, not taste-ranked. **A withdrawal or a "no" stops taste ranking from the next request.** A Thursday send minutes after a withdrawal is popular picks. `ranking.feed` reads the latest consent at call time, or the consent write sets the column to false in the same transaction. The 24 hours apply only to deleting the stored profile, never to using it |

**Owners: two rows, one each.** B37 is a workstream in `STATUS.md`, not a row in the build plan. (1) **`pex31`** ("Consent is the switch: personalisation consent drives the ranking switch", `plan/PLANSY-BUILD-PLAN-2026-12-03.md`) owns the `ranking.feed` change and its test; its done-test ("withdrawing consent gives the non-personal order in the next request") is the stricter one, so this spec's wording follows it. (2) The column default, the onboarding write and the 24-hour deletion (B37's note in `STATUS.md`, with B25 and B14) go to a new `pbp` row that Nilay names; B37 if it is still open. **The column write is required whatever `ranking.feed` does.** Other readers of the same column keep using a withdrawn profile until it flips: the taste-neighbours job (`supabase/migrations/20261201120200_b25_03_feeds.sql`), the taste-embedding job (`20261201120300_b25_04_taste_embeddings_rights.sql`, which promises "stops new learning" at once) and the warehouse profile export (`20261130120000_b32_warehouse.sql`, P27). They follow the column; they need no change of their own once it is written. **The gate opens when both rows are done.** **It is a gate:** no alert type and no experiment goes to the beta until the four places are fixed and tested. The gate test has three cases, and each gives the person a taste row with weights, as onboarding's taste tiles make it: a person with no C-PER answer, a person who said no, and a person who withdrew C-PER. None gets a learned-signal alert, and all three get popular-pick ideas. A timed case is added: C-PER withdrawn one minute before the Thursday run; that run's ideas are popular picks. Until then the two `coalesce` calls alone are not enough.

### The budget

| Rule | Value | State |
| --- | --- | --- |
| Quiet hours | 23:00 to 09:00 city time, plus the person's own. Only tonight's plan may break them, from 3 hours before it starts | [B] |
| Alerts we start, all types together: **the rule as built** | An alert goes only if **no push or WhatsApp message of any kind** went out to that person that local day, **and** all messages of any kind (alerts and plan messages) in the last 7 days are **under 5**. An alert also uses one of the 3-a-day plan-message slots (`today_capped` counts plan and alert together). Read from `services/notify/src/policy.ts` step 6 and `facts.ts` `countSent` | [B] |
| What that means for the numbers | "1 a day" and "5 a week" are caps on **all** messages, not only on alerts. Real cases: an organiser goes out with the crew on Wednesday, and the 10:00 "How was it?" on Thursday makes the 16:00 weekend alert fail with `limit`. A person with a live plan (vote nudges, "It's on", reminders) can reach 5 messages in a week and get no alert at all | [B]. Whether this is wanted: question 5 for Nilay |
| The numbers | **1 a day.** **5 a week today** (repo #11, Nilay: "Keep"). Plan decision 31 recommends **3 a week for the first 8 weeks** of the beta, raised only while turn-off stays under 2%. Question 2 says what the count includes | [B]; the weekly number is read from settings in `pbp99` |
| Per type | `thursday_plan` 1 in 6 days; `favourite_place_event` 1 a day (and 1 per place per day); `new_near_you` 2 a week; `win_back` 1 in 21 days; `watch_match` 1 per watch, ever; `taste_match` 1 a week; `saved_trending` 1 per item per window and 2 a week | First four [B]; the rest [R] |
| Plan messages | 3 a day, unless the plan is today; never paused. Their own cap counts alerts too, and the alert caps above count plan messages. A plan message does not wait for an alert; an alert **can** be blocked by a plan message | [B]; never paused: `pbp99` |
| A message too late to be useful | Dropped, not sent late. Each type has a stale time; quiet hours that outlast it drop it | [B] |
| WhatsApp | Thursday ideas only, for people who chose it, after Meta approves the template | [B] switch off; `pbp134` held |
| In-app rows (Activity, cards) | Not counted in any cap. Never a badge on the app icon for ideas | Badge rule: a `pbp98` test; `take_counted` [R] |

**Experiments stay inside all of this.** No arm adds an alert, moves one into quiet hours or past a cap (part 7).

### Consent

| Kind of alert | Needs | Why |
| --- | --- | --- |
| Any alert | The notification consent in a wording that names ideas (C-NOT v2) | Repo #12. C-NOT v1 promises plan updates only, and policy step 3 suppresses every alert without `c-not-2`. **C-NOT v2 does not exist yet** (prerequisite 1) |
| Thursday ideas, taste-ranked | C-NOT v2 **and** C-PER | The ideas are ranked by learned taste. Without C-PER they are popular picks (target; not built, prerequisite 2) |
| Built from the person's own explicit choice (a save, a watch, a crew) | C-NOT v2 only | The choice is theirs; like a follow, it is not a learned signal (doc `20`, consent map) |
| Built from what we learned (visits, taste, affinity) | C-NOT v2 **and** C-PER | Kenya Data Protection Act 2019: personal results only with the personalisation consent |
| Offers | C-NOT v2 **and** C-MKT | Repo #16 |
| Thursday ideas on WhatsApp | C-MKT and the WhatsApp consent in an account-wide wording (C-WAR v2) | Repo #14; `whatsappWordings` is `c-war-2` [B]. **Neither wording is ready:** the register in `docs/legal/07-consent-wording.md` has C-WAR at version 1 only, and C-MKT's final words still have placeholders (`STATUS.md`). C-WAR v2 and the final C-MKT words are prerequisites of `pbp134`, alongside Meta's template approval. WhatsApp is held, so nobody is reached wrongly today |

**The reason is said.** An alert built from learned taste says why ("Because you saved 3 live-music nights"). A reason is built by code from stored rows, never by a model. Nothing sensitive is ever a reason: no health, faith or diet target is learned (doc `20`, "Affinity never learns a sensitive target").

**What a locked screen may show.** The words of an alert show on a locked phone. So an alert never shows: a budget, a diet, an allergy, a faith rule, anyone's vote, a phone number, an address [B]; the name or title of a place the person **went to** (only places they saved) [B]; what a watch was for [N]; the place where a Take of theirs was written [N].

### Switches and mute

| Control | What it does | Where | State |
| --- | --- | --- | --- |
| A switch per type | Turns that type off | Settings → Notifications | [B] |
| Mute a crew | No Thursday ideas for that crew | Settings | [B] |
| **"Mute this kind"** | Turns the type off **in one tap**, with no further screen. An "Undo" line shows for 10 seconds and in Activity | An action button on the alert itself; the alert's row in Activity | [R] `pbp98`. **Must be in before the beta** |
| **"Turn off all ideas"** | Turns every type in the "ideas" group off in one tap. Plan messages, reminders, bookings, money and safety keep coming | Settings → Notifications, at the top | [R] `pbp98`. Must be in before the beta |
| STOP on WhatsApp | Turns that type off on WhatsApp | A reply to the message | [R] `pbp134`, held |
| The master switch | All notifications off | Settings | [B] |

Every alert type can be switched off on its own. Only sign-in codes, the home-safe check and the venue's booking replies cannot, and none of those is an alert [B]. A test should fail on a new alert type with no switch; **no row has it yet** (finding 11).

### Automatic quietening

| Rule | Exact meaning | State |
| --- | --- | --- |
| Three unopened pause a type | When the last 3 alerts of one type sent to a person were each sent more than 48 hours ago and none was opened, that type is paused for 28 days from that moment. A line in Activity says so, with "Turn back on" | [R] `pbp99` (plan decision 39). Must be in before the beta |
| What "opened" means | `notifications.opened_at` is set: a tap on the push, or opening its row in Activity [B]. For WhatsApp, a tap on its link. **Read receipts are never used** | [B] for push and Activity |
| An open resets the count | Any open of that type starts the count again at 0 | [R] `pbp99` |
| Win-back stops after 2 | After 2 win-backs with no app open between them, no more win-back until the person opens the app | [R] `pbp99` |
| Never paused | Plan messages, reminders, bookings, money, safety, sign-in | [R] `pbp99` (test) |

### Which alert wins on a day [N]

With 1 alert a day, two alerts due the same day cannot both go. Today the first one drained wins and the rest are suppressed with reason `limit` [B]. That lets a weak alert (a new place nearby) block a strong one (the thing you asked us to watch for). The rule instead:

1. **The daily run picks one alert per person, by this order:** `watch_match` (they asked for it), `favourite_place_event`, `saved_trending`, `opening_soon`, `taste_match`, `new_near_you`, `deal_alert`, `group_memory`, `win_back`. The others are not queued that day. **They are dropped, not carried over:** the built producers pick saved-place news by a 26-hour `first_seen` window (`producers.ts`, `producers/saved-place.ts`), so an alert not queued today is not picked tomorrow. A carry-over would be new work for `pbp99`; this spec does not require it.
2. **The Thursday slot.** On Thursday, the 11:00 run queues nothing for a person who will be offered the weekend alert at 16:00: the organiser of an active crew with no weekend plan, who has `thursday_plan` on and that crew not muted. In X4's arms the slot moves with the arm (Wednesday for the Wednesday arm). **As built, the slot can still be lost:** if any push or WhatsApp message already went out to that person that day (a plan message included), or they are at 5 messages in 7 days, the 16:00 alert fails with `limit` and is not sent. Nothing is held for later, and no other alert is picked in its place that day.
3. **A plan message never waits for an alert. As built, an alert can wait for a plan message:** one plan message that day blocks it. **Change for `pbp99`:** an alert is blocked only by other alerts for the day and week caps; plan messages count only against their own 3-a-day cap and the shared slot. "The shared slot" is the 3-a-day plan-message count (`today_capped`), which counts plan messages and alerts together. **Test:** a person with 5 messages in 7 days, one of them the 10:00 `review_nudge` that day, and no alert, still gets the 16:00 alert; the same person with 1 alert already that day does not. (The built rule fails the first case: 5 in 7 days is at the weekly cap, and the nudge already went that day.) This waits for Nilay's answer to question 5; until then the built rule above stands.

No row owns this yet. `pbp99` owns `services/notify/src/policy.ts` and is the nearest; its brief should take it, or a new row after it (question 4 for Nilay).

---

## 4. The never list

Each line has the test or review that keeps it out. `pbp12` is the banned-word check; `pbp118` is the nightly honesty audit; `pbp120` is the dark-pattern and privacy review.

| Never | What it means exactly | Kept out by |
| --- | --- | --- |
| Daily goals, "don't break it", streak guilt | No message or screen asks for a daily visit or warns of a loss for not coming back. (Weekly crew streaks: see the conflict below) | `pbp12` word list, English and Swahili |
| Fake scarcity | "Selling fast" or "few left" only when the seller's own page said so, with the source and the check time | `pbp12`; every number carries a source id (`pbp118`) |
| Made-up countdowns | No timer to a moment we invented. A real start time is said as a time ("starts at 8pm"), not as a ticking count | `pbp12` |
| Fake social proof | "2 friends are going" counts only real friends who allow sharing. **At zero, nothing shows** (not "0 friends", not "be the first") | J9 (`pbp115`); `pbp101` test |
| Shaming words | No "No thanks, I like boring weekends", no "You missed out", no "Brian is last" | `pbp12`; review `pbp120` |
| Asking again for a refused consent | A consent is asked once. After a no, only the person can turn it on, from settings | **No test row yet** (finding 11); review `pbp120` |
| Hiding the way out | "Turn off all ideas" in one tap; "Mute this kind" on the alert; delete account within 3 taps of Me | Screen tests in `pbp98`; J6 (`pbp112`) |
| Alerts at night | 23:00 to 09:00; only tonight's plan may break it | Policy tests [B]; every journey test asserts it again (`pbp106`) |
| Too many alerts | 1 a day; 5 (or 3) a week; per-type caps; quietening. As built the day and week counts include plan messages (question 5) | `pbp99` tests |
| Red badges for ideas | The app icon badge counts only plans the person is in | `pbp98` test |
| Reading contacts | Not built, not planned. Friends come from crews and invite links | Review `pbp120` |
| Acting before consent | Personal alerts and reasons only with C-PER; location only with C-LOC | J8; `pbp100` test |
| Paid placement in picks | Never in Tilly's picks, a group's shortlist, a trending list, a good-for chip, or an alert's ideas | Review `pbp120`; `pbp118` |
| A model writing a reason or an alert | Every word of an alert is a template with slots; every reason comes from stored rows | `pbp102` test ("every number in a template comes from a stored row") |
| An experiment that changes a count or a reason | Both arms show equal counts and reasons for the same item | `pbp103` test |
| Friends' activity as a push | The Sunday recap is in the app only (plan decision 33) | `pbp101` test ("no push is sent") |

### A conflict for Nilay: decision #43 and the never list

The plan's never list (section 5d) bans "streaks" and "countdowns". Repo #43 (Nilay, 2 Dec: "it has to be like an addicting feed ... gamified") asks for crew streaks, a drop streak and a streak reminder, specified in `design/prototype-v2/MOTION-AND-PLAY.md`. Their kit parts are already on `main` (`packages/ui-native/src/v2/play.ts`, `packages/ui-web/src/v2/play.ts`). Both cannot hold as written. **This spec does not decide.** It lists where they meet, with a recommendation (question 1 for Nilay).

| Item (from #43) | What the play spec says | What the never list says | Recommendation |
| --- | --- | --- | --- |
| Crew streak | Weeks in a row in which 3 or more of the crew went out together through Plansy. Flame in the nav. 1 free pause a month. "A missed week starts a new streak"; no "you broke your streak" | "Streaks" banned | **Keep, narrowly:** it counts nights out (the north star), weekly, in the app only, no loss words, no push. Say it as "weeks out together" |
| Drop streak ("6 days in a row") | One surprise pick a day at 5pm; a streak for opening it | "Daily goals" banned | **Drop the streak**, keep the drop. A daily count trains daily opens, which this loop does not aim for |
| Streak reminder push | Thursday 12:00, at most 1, only if nothing is planned | Not in the rhythm | **Merge into the Thursday weekend alert.** Two Thursday alerts for one need would fight over the 1-a-day cap |
| Drop countdown ("Opens in 1h 12m") | Counts down to the real 5pm drop | "Made-up countdowns" banned | **Say "Opens at 5pm"** with no ticking timer. The 5pm moment is ours, not the world's |
| The 5pm drop alert | Off by default; uses the day's 1 alert | Not in the rhythm | **Keep off by default**; if a person turns it on, it ranks last in the daily pick and never runs on Thursday |
| Crew board ("50 XP to 1st place") | Top 3 on a podium; others A to Z; anyone can leave the board | Shaming words banned | **Compatible** as specified (no last place, no "dropped a rank") |
| "12 friends out tonight" | Only friends who share; by area | Fake social proof banned | **Compatible** as specified (real friends, nothing at zero) |

**Hold for Nilay to confirm.** Repo #43 is a settled founder decision (Nilay, 2 Dec); the never list in plan section 5d is a proposal. This spec does not put the proposal above the decision. It holds the habit-loop rows from building a streak, a drop or a countdown only until Nilay answers question 1, and Nilay may confirm or lift the hold at once. `pbp12` puts "streak" and the countdown phrasing on a "held for decision" list that reports, not fails, so it does not break the kit parts already on `main`.

---

## 5. The words of each new alert

In the brand voice (`brand/BRAND.md`): sentence case, digits, short, at most one exclamation mark, at most one emoji (none here). Times as `templates.ts` writes them ("8pm", "7:30pm"); days as "tonight", "tomorrow", "Saturday". Title at most 50 characters, body at most 178 [B: `LIMITS`]. Names and titles from listings pass through `clean()` [B]. English first. Swahili versions are written and checked by a native speaker before the open beta, each as its own template version; no row owns them yet, so `pbp14` should name one.

Each template below lists its slots. **Every slot is filled from a stored row; a missing slot uses the fallback line, never a guess.**

### `watch_match`: a match for "tell me when" (`pbp93`)

| Field | Words |
| --- | --- |
| Settings label | Things you asked us to watch for |
| Title | Found one |
| Body | Something you asked us to watch for is on {day} at {time}. Take a look? |
| Body, no time known | Something you asked us to watch for is now on Plansy. Take a look? |
| Opens | The item's page (`tonightly://event/{id}`, or the place or thing to do) |
| Activity row (in the app, not the lock screen). **Written in every case, whether or not the push is sent**, and the watch ends then | {item title}, {day} at {time}. It matches your watch: {watch summary}. This watch is now done. [Watch again] |
| Lock-screen rule | Never says what the watch was for, nor the item's title (a watch can be about something private) |

`{watch summary}` is built by code from the parsed request, never from typed words: for example "live jazz · Karen · evenings".

Words around the watch (the Ask screen, `pbp93`):

| Moment | Words |
| --- | --- |
| The offer, when nothing is found | Tell me when one shows up |
| After the tap | We'll tell you once if one shows up in the next 30 days. |
| The sixth watch | You have 5 watches already. Remove one to add this. [See watches] |
| A watch ends unmatched (Activity row, no push) | Nothing showed up for {watch summary} in 30 days, so we've stopped watching. [Watch again] |

### `taste_match`: one event a week that fits (`pbp100`)

| Field | Words |
| --- | --- |
| Settings label | Picks that fit what you like |
| Title | One for you |
| Body, reason from saves | {event title}, {day} at {time}. Because you saved {n} {kind} nights. |
| Body, reason from visits, or no reason that can show | Something on {day} at {time} fits what you like. Take a look? |
| Opens | The event's page |
| Activity row | {event title} at {place}, {day} at {time}. Why: {reason sentence}. [Not for me] |
| Rules | Off by default (plan decision 34). Only with C-PER. `{n}` is at least 3 and is the real count. `{kind}` is a word from the event kinds of doc `20`, never a sensitive one. Live only after the advocate checks the C-PER words (plan decision 18; `pbp137`) |

Example: "Sauti Jazz Night, Friday at 8pm. Because you saved 3 live-music nights."

### `saved_trending`: a thing you saved is trending (`pbp102`)

| Field | Words |
| --- | --- |
| Settings label | When something you saved is trending |
| Title | Trending {window}: {item name} |
| Body | {reason sentence} Want to make a plan? |
| Body, no reason sentence | {item name} is trending {window} in {city}. Want to make a plan? |
| Opens | The item's page, with "Plan this" |
| Rules | `{window}` is "tonight" or "this weekend" (doc `20` windows). `{reason sentence}` is the trending reason of doc `21`, word for word, with its real count. No count under the trending threshold (plan decision 23). Monday to Thursday only |

Example: title "Trending this weekend: Mvua Rooftop"; body "14 people saved it this week. Want to make a plan?"

### `take_counted`: your Take helped (`pbp102`)

**In Activity only, never a push** [N]. The play spec says rewards never push, and a push naming where you wrote a Take would show on a locked screen where you went.

| Field | Words |
| --- | --- |
| Activity row, good-for | Your Take helped: {place} now shows "Good for {tag}". |
| Activity row, trending | Your Take is one of the reasons {place} is trending {window}. |
| Rules | Only when the Take is truly one of the counted rows (`pbp118` can recount it). The tag label is doc `21`'s |

### `thursday_plan` with trending and with X5 (`pbp94`, `pbp102`, `pbp105`)

The built words stay the default [B]:

| Version | Title | Body |
| --- | --- | --- |
| Default, as built | This weekend? | {n} ideas for Saturday with {crew}: {A}, {B}, {C}. Start a plan? |
| With a trending idea (`pbp102`) | This weekend? | {n} ideas for Saturday with {crew}, 1 trending: {A}, {B}, {C}. Start a plan? |
| X5 arm "1 idea with its reason" | This weekend? | {A} for Saturday with {crew}. {reason sentence} Start a plan? |
| X4 arm "Wednesday 18:00" | This weekend? | As the default |

"1 trending" shows only when an idea is on the weekend trending list at send time. The X5 reason is a trending or good-for reason (doc `21`), **never a personal one**: this alert opens a crew plan, and personal reasons never go on a plan (doc `20`). Example: "Mvua Rooftop for Saturday with Five Friends. Good for big groups, and 14 people saved it this week. Start a plan?" (113 characters).

### Mute, quietening and the switches (`pbp98`, `pbp99`)

| Moment | Words |
| --- | --- |
| Action button on every alert | Mute this kind |
| After the tap (a line in the app and in Activity) | Muted: {settings label}. [Undo] |
| Settings, top of Notifications | Turn off all ideas |
| Its line underneath | Plan updates, reminders and bookings still come. |
| Automatic pause (Activity row) | Paused until {date}: {settings label}. The last 3 weren't opened, so we're giving you a break. [Turn back on] |
| STOP on WhatsApp, the reply (`pbp134`, held) | Done. No more weekend ideas here. Plan messages still come in the app. |

### The Sunday recap card (`pbp101`, in the app only)

| Field | Words |
| --- | --- |
| Title | Your friends' weekend |
| Count line | {n} friends went out this weekend (1: "1 friend went out this weekend") |
| Each row | {first name} · {place} · {their reaction, if any} |
| Button | Plan next weekend |
| Rules | From Sunday 10:00 to Sunday 23:59. Counts only friends who allow sharing. **At zero, no card.** Never a push |

---

## 6. Measures

### Common definitions

| Term | Exact meaning |
| --- | --- |
| Week | Monday 00:00 to Sunday 23:59, Nairobi time (as `funnel.py` [B]) |
| Day | A Nairobi calendar day |
| Active | The person's own app or web sent at least one event (`fact_interaction.sent_by = 'client'`) [B]. An alert we sent does not make someone active; opening it does (`alert_opened` is a client event) |
| Weekly active users (WAU) | Distinct people active in the week |
| Sign-up cohort | People in `dim_user` by their first sign-up date, members and web guests together, as the built D7 and D30 count them [B]. `pbp97` also shows members alone [N] |
| Organiser | As in the notify service: the crew's maker while in it, else its first owner [B] |
| Shared | A plan is shared when someone other than the organiser is told: an `invite_sent` or `share_to_whatsapp` (`what = plan`) with that plan, or a `plan_invite` queued to another person |
| Explore session | A client `session_id` with an `explore_viewed` event; it ends 30 minutes after its last event |
| Not counted | Deleted accounts (removed within 30 days, doc `18`); staff accounts (people in `staff_roles`). People who switched experiments off are counted in these measures, but in no experiment |

### The measures

Each has an id used in part 7. Targets are first guesses, **drafts** (plan decision 38, itself a draft), reset after 8 weeks of data (`pbp141`). "Events" names every event and table the measure reads; events marked [R] are added by `pbp96`.

#### M1. D1 return

- **Counts:** people in the sign-up cohort of day d who are active on day d+1.
- **Out of:** everyone in that cohort, once day d+1 is over.
- **Events:** `signup_completed` (into `dim_user.signup_date`); any client event, in practice `app_opened`.
- **Target:** 25% [E]. Low on purpose: this is a weekly product.
- **State:** new, `pbp97`.

#### M2. D7 return

- **Counts:** people in the sign-up cohort active on any of days 7 to 13 after sign-up.
- **Out of:** the cohort, once day 13 is over.
- **Events:** `signup_completed`; any client event.
- **Target:** 35% (`13`, "week 1 retention").
- **State:** [B] `week_1_retention`.

#### M3. D30 return

- **Counts:** as M2, on days 28 to 34.
- **Out of:** the cohort, once day 34 is over.
- **Events:** `signup_completed`; any client event.
- **Target:** 25% (`13`, "month 1 retention").
- **State:** [B] `month_1_retention`.

#### M4. Plans per active user per week

- **Counts:** plans created in the week (`plan_created`, kinds plan and party).
- **Out of:** WAU of the same week.
- **Events:** `plan_created`; any client event.
- **Target:** 0.5 [E], one plan a fortnight each.
- **State:** new, `pbp97`.

#### M5. Time to first plan

- **Value:** the median, over a week's sign-up cohort, of the time from sign-up to the person's first `plan_created` as organiser, or first ticket tap (`ticket_link_tapped`, or `outbound_link_tapped` with `kind = ticket`), whichever is first. Someone with neither in 14 days counts as "over 14 days". If more than half are over 14 days, the value reads "over 14 days".
- **Events:** `signup_completed`, `plan_created`, `ticket_link_tapped`, `outbound_link_tapped`.
- **Target:** under 2 days (`13`).
- **State:** new, `pbp97`.

#### M6. Share rate

- **Counts:** plans created in the week that are shared within 60 minutes of being created.
- **Out of:** plans created in the week with a head count of 2 or more (solo plans are left out).
- **Events:** `plan_created`; `plan_shared` [B] (the first time each plan is shared). The event is built (`packages/analytics/src/plan.ts`) and its schema already has `via` and `minutes_from_create`; its `create_to_share_ms` stops at 999999 ms (about 16 minutes), so M6's 60-minute window is read from `minutes_from_create`, not from it. `pbp96` makes the sender fill `via` and `minutes_from_create` from `invite_sent`, `share_to_whatsapp` and `plan_invite` notifications. It adds no second event of that name.
- **Target:** 70% [E].
- **State:** new, `pbp96`, `pbp97`.

#### M7. Ask to shared plan

- **Value:** the median minutes from `ask_submitted` to `plan_shared` for a plan made from that Ask (`plan_created.run_id` [R] equals the Ask's `run_id`), in the same session and within 60 minutes. Asks with no shared plan are left out of the median; M8 counts them.
- **Events:** `ask_submitted`, `plan_created` (with `from = ask` and `run_id` [R]), `plan_shared` [B] (`minutes_from_create`; the sender fill is `pbp96`).
- **Target:** under 3 minutes [E]; about 8 taps or fewer (`pbp117`).
- **State:** new, `pbp96`, `pbp97`.

#### M8. Ask to plan rate

- **Counts:** Asks that showed at least one card (`ask_results_shown.count >= 1`) and led to a `plan_created` with that `run_id` within 24 hours.
- **Out of:** Asks that showed at least one card.
- **Events:** `ask_results_shown`, `plan_created` (`run_id` [R]).
- **Target:** 15% [E].
- **State:** new, `pbp97`.

#### M9. Explore sessions that end in an action

- **Counts:** Explore sessions with, after the first `explore_viewed`: a `place_saved`; a `plan_created` by the person with `from` in `explore`, `place`, `event`; a `ticket_link_tapped`; an `outbound_link_tapped` with `kind` in `ticket`, `venue_site`, `menu`; or a `booking_requested`.
- **Out of:** Explore sessions.
- **Events:** `explore_viewed` [R] and those above.
- **Target:** 35% [E].
- **State:** new, `pbp96`, `pbp97`.

#### M10. Crews with a plan in 2 of the last 4 weeks (the habit measure)

- **Counts:** for week W, crews with plans created in 2 or more different weeks among W and the 3 weeks before.
- **Out of:** crews with at least one plan created in those 4 weeks (active crews).
- **Events:** `fact_plan` (`crew_id`, `created_at`), from `plan_created`.
- **Target:** 30% of active crews (`13`).
- **State:** [B] `crews_planning_2_of_4_weeks`.

#### M11. Weekend alert accepted

- **Counts:** `thursday_plan` alerts sent in the week after which the same organiser creates a plan for that crew before the end of Sunday.
- **Out of:** `thursday_plan` alerts sent (state `sent`, `delivered` or `opened`).
- **Events:** `alert_sent` (`type = thursday_plan`), `plan_created` (`from = thursday`), `thursday_plan_accepted`.
- **Target:** 10% of crews shown it (`13`).
- **State:** events [B]; the measure is new, `pbp97`.

#### M12. Alerts opened, per type

- **Counts:** alerts of one type sent in the week and opened within 48 hours of sending.
- **Out of:** alerts of that type sent in the week (state `sent`, `delivered` or `opened`).
- **Events:** `public.notifications` (`type`, `class`, `state`, `sent_at`, `opened_at`) through `fact_notification`; `alert_sent`, `alert_opened`.
- **Target:** 15% (`13`).
- **State:** [B] as one rate over **all** notifications, plan messages included, with queued and failed ones in the count. `fact_notification` has no `class`, `sent_at` or `opened_at` today, only `state = 'opened'` [B]. `pbp97` adds those three columns and the rate per alert type as defined here, and keeps the old rate under its own name.

#### M13. Alert turn-off, per type

- **Counts:** people who turned a type off in the week, in any way (the switch, "Mute this kind", "Turn off all ideas", STOP, or the automatic pause).
- **Out of:** people sent at least one alert of that type in the 28 days before.
- **Events:** `alert_muted` [R] with `type` and `how`; `alert_sent`.
- **Target:** under 2% (`13`). The automatic pause is shown apart from people's own choices.
- **State:** new, `pbp96`, `pbp97`.

#### M14. Nights out confirmed (the north star)

- **Counts:** as `13` defines it: plans that lock and are booked or happened, plus visits outside a plan with booking or location evidence.
- **Events:** `fact_plan`, `cur_visits`; `booking_confirmed`, `plan_locked`.
- **Target:** 1,500 a month by month 3 (`13`).
- **State:** [B] `nights_out_confirmed`.

### Guardrails: must not get worse

| Id | Guardrail | Exact definition | Events | State |
| --- | --- | --- | --- | --- |
| G1 | Turn-off and mute | M13, all types together; plus "Turn off all ideas" taps out of people with any idea type on | `alert_muted` [R] | New |
| G2 | Account deletions | Deletion requests in the week per 1,000 WAU. Counted at the request, since the person's own events are then deleted | `account_deletion_requested` [R], a server event with **no person id** (the same name as the audit-log entry the privacy route writes today [B]) | New |
| G3 | "Did you go?" answered no | Answers "no" out of all answers in the week | `public.plan_night.went` [B]; `did_you_go_answered` [R] | New |
| G4 | Group rating | Mean overall rating of Takes on plans | `fact_take` | [B] `group_satisfaction`, 4.2 of 5 |
| G5 | Privacy complaints | Count of privacy complaints logged by the data protection contact in the week | The complaints log; no event | By hand |

### Measures the experiments read

| Id | Measure | Exact definition | Events |
| --- | --- | --- | --- |
| E1 | Time to first card tap | Median seconds from `explore_viewed` to the first `card_tapped` in the same session; sessions with no tap reported apart | `explore_viewed` [R], `card_tapped` (feed `explore` [R]) |
| E2 | Asks per Explore session | `ask_submitted` with `screen = explore` out of Explore sessions | `ask_submitted`, `explore_viewed` [R] |
| E3 | Asks with no result | `ask_no_result` out of `ask_submitted`, by `run_id` | Both [B] |
| E4 | Card tap rate | `card_tapped` out of `card_impression`, feed `explore` | Both [B]; feed `explore` [R] |
| E5 | "Not for me" rate | `not_for_me` out of `card_impression` | `not_for_me` [R] |
| E6 | Personalisation withdrawn | People who withdrew C-PER from settings in the week, out of people with it on at the week's start | `consent_withdrawn` [R] (`type = personalisation`). Built `consent_declined` has only `type` (area onboarding), so a withdrawal in Settings cannot be told from a "no" at sign-up |
| E7 | Plans locked from the alert | Plans with `from = thursday` that reach `plan_locked` within 4 days, out of `thursday_plan` alerts sent | `plan_created`, `plan_locked`, `alert_sent` |
| E8 | Visits with a review in 3 days | As `13`'s review rate, for visits from plans | [B] `review_rate` |

### Tracking events: what `pbp96` adds

Every property is a yes/no, a whole number, an id or a word from a fixed list, as `plan.ts` requires [B]. No typed words, no position finer than an area.

| Event | From | Properties | For |
| --- | --- | --- | --- |
| `explore_viewed` | client | `window`: now, today, tonight, weekend, day; `tab`: all, trending; `personal`: yes/no | M9, E1, E2 |
| `why_opened` | client | `target`: place, event, activity; `sheet`: why_this, why_trending, why_good_for | X3 |
| `not_for_me` | client | `target`: place, event, activity | E5 |
| `trending_tapped` | client | `window`; `position`; `target` | Trending use |
| `good_for_tapped` | client | `tag`: one of doc `21`'s tags; `level`: strong, fact, checked, likely | Good-for use |
| `handoff_made` | server | `party_size`; `reasons` (count) | J1 |
| Changed: `plan_shared` [B] | server | Already built with `mode`, `shape`, `create_to_share_ms` (capped at 999999 ms), `create_to_share_taps`, and the schema fields `via`: invite, whatsapp, link, crew, and `minutes_from_create`. `pbp96` fills the last two in the sender; no new event | M6, M7 |
| `alert_muted` | server | `type` (alert names below); `how`: alert_action, activity_row, settings, all_ideas, whatsapp_stop, auto_pause | M13, G1 |
| `alert_unmuted` | server | `type`; `how`: undo, settings, turn_back_on | M13 |
| `watch_made`, `watch_ended` | server | `kind`: place, event, activity; `why` (ended): matched, expired, removed | `pbp93` |
| `experiment_shown` | server | `experiment`: x1 to x6; `arm`: a, b, c | Part 7. Once per person, experiment and day |
| `did_you_go_answered` | server | `went`: yes/no | G3 |
| `account_deletion_requested` | server | none, and no person id | G2 |
| `recap_viewed` | client | `friends` (count) | `pbp101` |
| New: `consent_withdrawn` (or a `screen` property on `consent_declined`; `pbp96` picks one) | client | `type` (consent type) | E6, X3 |
| Changed: `ask_submitted` | client | gains `screen` (a route name from the fixed list, as `plan.ts` requires) | E2 |
| Changed: `plan_created` | server | `from` gains explore, ask, alert, seen, watch; new `run_id` | M7, M8, M9 |
| Changed: `card_impression`, `card_tapped` | client | `feed` gains explore | E1, E4 |
| Changed: `alert_sent`, `alert_opened` | both | `type` gains the new names; `channel` gains in_app | M12 |

**One name per alert** [N]. The tracking plan and the catalogue use different names today [B]. New types use the same name in both. For the old ones `pbp96` adds a map and a test that fails when a catalogue type has no tracked name:

| Catalogue type | Tracked name today |
| --- | --- |
| `thursday_plan` | `thursday_plan` |
| `favourite_place_event` | `new_event_favourite` |
| `new_near_you` | `new_opening_nearby` |
| `opening_soon` | `opening_soon` |
| `review_nudge` | `review_nudge` |
| `group_memory` | `group_memory` |
| `win_back` | `win_back` |
| `deal_alert` | none: `pbp96` adds `deal_alert` (not `price_drop`, which means something else) |
| `watch_match`, `taste_match`, `saved_trending`, `take_counted` | The same names, added |

---

## 7. The experiment register

### Rules for every experiment

| Rule | Exact meaning | Row |
| --- | --- | --- |
| A switch each | `app_config` key `experiments.<name>` holding: on or off, the arms, the share in each arm, the start and end dates. Off means everyone gets the default arm in the next request | `pbp103` |
| One at a time per screen | X1, X2 and X3 all change Explore: one runs at a time. X4 and X5 both change the weekend alert: one at a time. X6 (after the night) may run beside one of the others | `pbp103` |
| Stable arms | The arm is a hash of the person's pseudonymous id and the experiment's name, so the same person always gets the same arm | `pbp103` |
| A hold-out | One person in ten (by a separate hash) sees no experiment at all, so the sum of all changes can be read | `pbp103` |
| Who is in | Signed-in members only. Signed-out visitors and web guests get the default | `pbp103` |
| Opting out | **People who switch experiments off get the default and are not counted.** No such switch exists yet (see "What this spec changes") | `pbp103`; question 3 for Nilay |
| Never | An arm never changes a count or a reason, never adds an alert, never moves one into quiet hours or past a cap, never uses a personal signal without C-PER | `pbp103` test; `pbp105` |
| Shown | `experiment_shown` once a day per person and experiment, when the arm is actually seen | `pbp103` |
| How long | 2 full weeks, Monday to Sunday | Plan decision 37 |
| Reading the result | In a small beta the numbers are a direction, not proof. **No winner under 400 people an arm** [E]. A winner needs the main measure better and every guardrail no worse. **Read per arm:** G1, G3, G4 and each row's own guardrail. **Only watched overall, not split by arm:** G2 (deletions carry no person id) and G5 (complaints are logged by hand). A rise in either is a stop-at-once signal for the whole experiment, not an arm result | Plan decision 37 |

### Stop rules for every experiment

1. **Stop at once** (switch off the same day): any never-list breach; any alert sent in quiet hours or past a cap; any privacy complaint about the experiment; any count or reason that differs between arms.
2. **Guardrail stop:** after 7 days and at least 100 people in each arm, if an arm's guardrail is worse than the default arm by more than its margin below, switch that arm off.
3. **End:** after 2 full weeks. With 400 or more people an arm, a winner may be called. With fewer, the result is written as a direction, and the experiment may run once more, to 4 weeks in all. Then it stops and the default stays unless the direction was clear and Nilay agrees.
4. **Written down:** each result goes into `pbp141`'s note, with the numbers, the arm sizes and the decision.

### The six experiments

The **first arm is the default**: what everyone gets when the switch is off.

| # | Switch | Arms | Main measure | Guardrail and margin | Stop rule | Row |
| --- | --- | --- | --- | --- | --- | --- |
| X1 | `experiments.explore_default_window` | **a.** Explore opens on the window that fits the clock (doc `20`). b. Always on Tonight | M9 Explore sessions that end in an action | E1 time to first card tap: stop b if 20% slower | Stop rules 1 to 4; the guardrail stop uses this row's margin | `pbp104` |
| X2 | `experiments.ask_bar_prompts` | **a.** Plain Ask bar. b. 3 prompts that fit the time ("Tonight under 2,000") | E2 Asks per Explore session; M8 | E3 Asks with no result: stop b if 5 points higher | Stop rules 1 to 4; the guardrail stop uses this row's margin | `pbp104` |
| X3 | `experiments.why_line` | **a.** Why line on cards. b. Only in the "Why this" sheet | E4 card tap rate | E5 "Not for me" and E6 personalisation withdrawn: stop b if either is 1.5 times the default | Stop rules 1 to 4; the guardrail stop uses this row's margin | `pbp104` |
| X4 | `experiments.thursday_time` | **a.** Thursday 16:00. b. Thursday 12:30. c. Wednesday 18:00 | M11 weekend alert accepted | M13 for `thursday_plan`: stop an arm if over 2% and above the default | Stop rules 1 to 4, with this row's margin. Also stop an arm at once if anyone gets the weekend alert twice in a week | `pbp105` |
| X5 | `experiments.thursday_content` | **a.** 3 ideas named. b. 1 idea with its reason | E7 plans locked from the alert | M13 for `thursday_plan`, as X4 | Stop rules 1 to 4; the guardrail stop uses this row's margin | `pbp105` |
| X6 | `experiments.after_night_prompt` | **a.** "How was it?" as a one-tap rating first. b. The Take writer first | E8 visits with a review in 3 days (`13`: 20%) | M13 for `review_nudge`; G4 group rating: stop b if the mean falls 0.2 | Stop rules 1 to 4; the guardrail stop uses this row's margin | `pbp105` |

**Notes on single experiments.**
- **X4's Wednesday arm** needs the weekend window to start on Wednesday. Today `thursdayWindow()` returns nothing outside Thursday 12:00 to 18:00 [B]. `pbp105` must widen it for that arm only, and move the Thursday slot (part 3) with it.
- **X5's reason** is a trending or good-for reason, never a personal one (part 5).
- **Order.** Explore: X3, then X1, then X2 (X3 tests the reasons people see; the window and prompts build on that). Weekend alert: X5, then X4 (content before timing).
- **Not run.** The addendum had two more: "Send to my crew" in one tap, and the Sunday recap on or off. The plan dropped both; this spec keeps them out. The recap ships on, as plan decision 33 says.

---

## What this spec changes or found

Each item is new against the plan. The review (`pbp14`) should check each.

| # | What | Why | Who acts |
| --- | --- | --- | --- |
| 1 | Taste matches go on Tuesday 11:00 | The plan named no day; Thursday and Wednesday are taken | `pbp100` |
| 1a | **Monday to Wednesday is wider than plan section 5a.** The plan sends nothing then "unless a saved place has news or a watch matches". This spec also sends opening alerts, new places near you and trending saved items on those days (11:00), plus the Tuesday taste match | Part 2 lists every slot; the plan's one-line rhythm does not | `pbp14` to rate it; `pbp99`, `pbp100`, `pbp102` |
| 2 | One alert a day is picked by an order, and Thursday is kept for the weekend alert | Today the first alert drained wins, so a weak one can block a strong one | `pbp99` or a new row (question 4) |
| 3 | `take_counted` is in Activity only | Rewards never push (play spec); a push would show where you wrote a Take | `pbp102` |
| 4 | A watch alert never says what the watch was for on a locked screen | A watch can be about something private | `pbp93` |
| 5 | **There is no way to decline analytics.** The plan says such people get no experiment, but analytics runs on legitimate interest (record of processing P27, `docs/legal/08-record-of-processing.md`) with no opt-out | Experiments need a "Try new versions" switch in Settings → Privacy before X1 starts, or the plan's rule cannot be kept | Question 3 for Nilay; the advocate |
| 6 | The built alert open rate counts plan messages and failed sends | It cannot be read against the 15% alert target | `pbp97` (M12) |
| 7 | Alert names differ between the catalogue and the tracking plan | Measures per type cannot be joined | `pbp96` |
| 8 | X4's Wednesday arm needs the weekend window to start on Wednesday | The built window is Thursday only | `pbp105` |
| 9 | Decision #43 and the never list disagree on streaks and countdowns | See part 4 | Question 1 for Nilay |
| 10 | **A person never asked about personalisation is treated as a yes, and a withdrawal does not stop taste ranking.** The alert producers read a missing C-PER answer, and a missing `taste_profiles` row, as granted (`coalesce(..., true)` in `services/notify/src/producers.ts` and `producers/saved-place.ts`). So `new_near_you` and the visits path of `favourite_place_event` can reach someone who was never asked | Part 3 needs C-PER **granted** for any alert built from learned signals; a missing answer must read as no. The two producers are only half of it: the `taste_profiles.personalisation` column defaults to yes and `ranking.feed` reads that column only, so the Thursday ideas are taste-ranked for people never asked. Nothing sets the column to false on a "no" or a withdrawal either (`STATUS.md`: the 24-hour deletion is not built) | Two owners (prerequisite 2 in part 3): `pex31` for the `ranking.feed` change and its test, and a row Nilay names (B37 if open) for the column default, the onboarding write and the 24-hour deletion. A gate before the beta; it opens when both are done; `pbp14` to rate it |
| 10a | **C-NOT v2 does not exist, and no alert can reach anyone until it does.** Only C-NOT v1 is written (plan updates only). P17 in the record of processing still says "Plan updates" | Policy step 3 suppresses every alert without `c-not-2`; the rule for people who answered v1 is open | B37 (or a new `pbp` row) writes it; the advocate reviews it (repo #12, #21); questions 6 for Nilay and 6 to 8 for the advocate |
| 10b | **The alert caps count plan messages as built.** An earlier draft said plan messages sit outside the alert caps; the code says otherwise | An alert is blocked by any message that day, or 5 messages in 7 days | `pbp99` if Nilay answers question 5 "alerts only"; rule 3 of "Which alert wins" |
| 11 | **Two never-list checks have no test row.** "A refused consent is not asked again" and "every alert type has a switch" were tests in the addendum's honest-design row; the plan's `pbp12` kept only the banned words. **One case exists today:** `deal_alert` is queued by the saved-place run but marked `later`, so `settingsTypes()` leaves it off the settings screen and it has no switch of its own [B] | Without a test, a later change can bring either back unnoticed; the deal case needs a fix (show it in settings, or stop queuing it) | `pbp14` to rate it; suggest `pbp98` takes the switch test and the consent test |
| 12 | Docs `13` and `18` say other things: `18` sends Thursday ideas "for each active crew" (built: the organiser only); `13` says every alert type changes behind an A/B test (this spec: one at a time per screen, with a hold-out) | The docs are older than the build | `pbp121` brings them in line |

## Questions for Nilay

| # | Question | Options | Recommended |
| --- | --- | --- | --- |
| 1 | **Streaks and countdowns** (part 4). Decision #43 asks for crew streaks, a drop streak, a Thursday streak reminder and a drop countdown; the plan's never list bans streaks and countdowns | (a) As the table in part 4: keep the weekly crew streak in the app as "weeks out together"; drop the drop streak; merge the reminder into the weekend alert; "Opens at 5pm" with no timer. (b) Keep all of #43 as written; narrow the never list to "no loss words". (c) Drop all streaks | **(a)** |
| 2 | **Weekly cap** (plan decision 31 against repo #11). **The count as built includes plan messages and every other push or WhatsApp message, not only alerts** | 5 a week, as you kept on 30 Nov / 3 a week for the first 8 weeks. Either number is over all messages today, so 3 would switch alerts off for most active planners unless question 5 changes the count | 3 for the first 8 weeks, **only together with question 5 (a)** |
| 3 | **A switch to leave experiments** (finding 5) | Add "Try new versions of screens" in Settings → Privacy, on by default, words checked by the advocate / run no experiments until there is an analytics consent / run them with no way out | **The switch**, before X1 starts |
| 4 | **Who builds "which alert wins"** (part 3) | Fold it into `pbp99` / a new row after `pbp99` | **Fold into `pbp99`**: it already owns `policy.ts` and the caps |

| 5 | **What do the day and week caps count?** As built they count every push and WhatsApp message, plan messages included (part 3, "The budget") | (a) Alerts only: plan messages never block an alert (a `pbp99` change, rule 3 of "Which alert wins", with its test). (b) Keep as built: a plan message can block an alert | **(a)**, in `pbp99`, before the beta |
| 6 | **How is C-NOT v2 asked of people who answered v1?** Rule 9 of doc 07 says a changed wording needs a new ask; the never list says a consent is asked once | (a) A v1 yes: one card in the app. A v1 no: never asked, only from settings. (b) Both: one card in the app, once, for the new wording. (c) Both: asked again only at a natural moment, such as creating a crew | **(a)** for a yes. For a no, put it to the advocate (question 7) before choosing |

Already proposed in the plan and assumed here as recommended, until Nilay says otherwise: decision 32 (Thursday push on by default), 33 (recap in the app only), 34 (taste match built off, push only), 35 (watches now), 37 (experiments one at a time, 2 weeks, 400 an arm), 38 (targets as first guesses, **draft**), 39 (quietening).

## Questions for the advocate

Repo #21: the advocate reviews `docs/legal/` by mid-January. For this spec:

1. Does C-NOT v2 need to name each kind of idea (weekend ideas, watches, picks that fit you, trending saved items), or is "ideas from Plansy" enough, with a switch per kind?
2. Is an alert built from a person's own saves "personalisation" under C-PER, or the person's own choice (as a follow is)? This spec treats saves and watches as choices, and visits and taste as personalisation.
3. Experiments under legitimate interest: is an opt-out switch enough, and what must the privacy notice say about them?
4. The automatic pause reads whether alerts were opened. Is that covered by the notification consent?
5. A watch keeps a parsed request for 30 days. Does the privacy notice need a line for it?
6. C-NOT v2 wording: does the P17 purpose change ("Plan updates" to plan updates plus ideas and alerts we start) need anything more than the new wording, such as a new retention period or a recipients check?
7. Is a person who said no to C-NOT v1 (a promise of plan updates only) treated as having said no to v2, or is v2 a new ask? Rule 9 of doc 07 and "a consent is asked once" point different ways.
8. A person never asked about C-PER, a person who said no and a person who withdrew it later in Settings all read as no everywhere (prerequisite 2). A withdrawal stops taste ranking from the next request. Is deleting the stored profile within the 24 hours the Settings words promise enough, or must it be faster? Separately: must the Thursday ideas also say they are popular picks?
9. Thursday ideas on WhatsApp need C-WAR v2 (the register has only v1) and C-MKT's final words (still with placeholders). Do both need your review before `pbp134` is released from hold, and does C-WAR v2 need to name ideas as well as plan reminders?

## The rows that build it

| Part | Rows |
| --- | --- |
| 1. Triggers | `pbp93` watches, `pbp94` Thursday ideas from Explore, `pbp95` after the night, `pbp100` taste match, `pbp101` Sunday recap, `pbp102` trending in alerts |
| 2. The weekly rhythm | `pbp94`, `pbp99`, `pbp100`, `pbp105` |
| 3. Alert rules | `pbp98` mute, `pbp99` quietening and caps; `pbp134` WhatsApp (held) |
| 4. The never list | `pbp12` honest words, `pbp118` honesty audit, `pbp120` dark-pattern review; journeys `pbp106` to `pbp116` |
| 5. The words | `pbp93`, `pbp98` to `pbp102`; `pbp137` takes taste match live after the advocate |
| 6. Measures | `pbp96` events, `pbp97` warehouse and scorecard, `pbp141` first reading |
| 7. Experiments | `pbp103` switchboard, `pbp104` X1 to X3, `pbp105` X4 to X6 |
| Review | `pbp14` reviews this spec against section 5d, the privacy pack and repo #12, #21 and #40 |

**Nothing in this spec costs money** (repo #40). Push and in-app rows are free. WhatsApp alerts cost money per message and stay held (`pbp134`).
