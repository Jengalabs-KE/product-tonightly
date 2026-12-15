# Plansy pb2b: free and paid limits (row B2), build brief

- **Date:** 15 Dec 2026
- **Task ID:** D7
- **Files read:** `plansy/prototype-v3-data/README.md`, `plansy/prototype-v3-data/screens-tiers.js`, `plansy/DECISIONS.md`. Also looked at, for folder names and kit part names only: `plansy/code-file-list.txt`, `plansy/prototype-v3/kit.js`, `plansy/prototype-v3/README.md`, `plansy/CLAUDE.md` (the repo's rules file).
- **Home:** Plansy repo `briefs/`

## Summary

1. pb2b builds the B2 screens: the Tilly daily limit and the group reminder limit (near and at), the plan comparison, the Plus upgrade screen and its one end, "Payment is not open yet".
2. The core rule: a limit never stops anyone starting a plan, joining, voting or deciding. It only caps Tilly asks and how many people Tilly reminds.
3. Every price and limit comes from one settings file and shows an "Example" tag until Nilay decides the B2 row (task pbb1). No payment screen and no money: paying is row B3.
4. Two findings change the design: both app stores require their own billing for a subscription like Plus, and the comparison table promises things that no decision backs yet (promoted cards, priority booking, crew perks).
5. Size: about 6 agent-days (low 4, high 8). Nilay has 11 decisions below; pb2b can be built now on the defaults, with the figures switched later in one file.

## 1. What pb2b is, and what it is not

pb2b is the screen build for plan 19, row B2. Decision 48 (13 Dec) puts it after pb1 (UI kit) and pb2 (sign-up), and before pb3, pb4, pb6, pb7 and pu1.

It builds:

- the **Tilly ask limit**, near and at the limit;
- the **group reminder limit**, near and at the limit;
- the **plan comparison** (Free, Plus, Plus Group);
- the **upgrade screen** (monthly or yearly);
- the **"Payment is not open yet"** end screen;
- the **plan row and plan page in Me**, and a gentle limit note in Activity;
- the **server-side counting** that makes the limits real.

It does not build any way to pay. Every upgrade tap ends at "Payment is not open yet".

The prototype is phone only (`prototype-v3/README.md`, "Known limits": "Phone only. No web or Android screens"). The web build follows the same screens, states and wording in the web layout.

## 2. The rules every screen must keep

These come from the prototype README ("Choices made") and the screen notes in `screens-tiers.js`.

1. **Nobody is blocked.** Starting a plan, adding people, joining, voting, deciding, inviting and Book by tap are never limited and never use asks.
2. **The group limit is on reminders only.** On a free plan, Tilly reminds the first 15 people in a plan (Example). The 16th person and everyone after joins, sees the plan and votes like everyone else. The organiser shares the link with them. This is "option B" of the B2 decision row (business plan `docs/business/08-business-model.md`, section 7, quoted in the README: "no limit ever stops anyone joining a plan or the group deciding"). Nilay has not chosen an option yet.
3. **The Tilly limit counts asks only.** Asks come back at midnight, Nairobi time. Answers are never cut short when the count runs low.
4. **Offered, not pushed.** Plus appears only at a limit, on the comparison, or in Me. No pop-ups when the app opens. Activity carries a gentle note, never a sales push.
5. **Every price and limit shows an "Example" tag** until Nilay decides.
6. **Money never buys a better score.** The comparison says: "Ratings, the order of places and Tilly's picks are the same on every plan."
7. **No payment.** No phone number asked, no money taken, no payment state stored. The README's B3 rule: "no money is taken until Nilay says yes in `DECISIONS.md`."
8. **Plus does not renew by itself** (upgrade screen: "It doesn't renew by itself. You can stay on Free and keep every plan."). See question 9: the app stores may change this.

## 3. Screens and states

Screen ids are from `prototype-v3-data` (row B2). Figures in brackets are the drawn Example values.

| # | Screen id | What it shows | Build notes |
| --- | --- | --- | --- |
| 1 | `plans` | Plans tab, so the tab bar has a home. Starting a plan is never limited. | The Plans tab exists in prototype v3 and is pb4's or the plan feature's. pb2b adds nothing here except the route into `plan-people-near`. Do not rebuild the list. |
| 2 | `plan-people-near` | Adding people. A quiet line: "15 added · Tilly reminds up to 15 on a free plan" with the Example tag. Nobody is blocked. | Show the line only on the free plan, and only once the count is within 3 of the limit (see question 6). Below the limit, no line. |
| 3 | `plan-people-limit` | The 16th person. Top line: "16 people in this plan. Tilly reminds the first 15." A sheet: "Faith is the 16th person", explains she joins and votes but gets no reminders, "share the plan link with Faith yourself". Buttons: "Add Faith" (main) and "Let Tilly remind up to 40 with Plus" (plain). | The sheet shows once per plan, the first time the count passes the limit. After that, only the top line shows. "Add Faith" always adds the person. |
| 4 | `tilly-near` | Tilly chat with a quiet line above the box: "2 asks left today" and the Example tag. | Show the line when 2 or fewer asks are left (see question 6). The answer above is never cut short. |
| 5 | `tilly-limit` | Sheet: "You've used today's 10 asks". "Tilly answers again from midnight. Your plans keep working: voting, deciding, inviting and Book by tap don't use asks." Buttons: "Get 60 asks a day with Plus" (main), "Back to my plan" (plain). The line above the box reads "No asks left today". | The send button is off while no asks are left; the text box still shows. The server refuses an ask over the limit even if the app is old or tampered with. |
| 6 | `plus-compare` | "Plansy plans". Example tag and "Prices and limits are examples, not decided yet". Table: Free, Plus, Group. Rows: price a month (KES 0, 299, 799), plans and voting (Yes for all), Explore and trending (Yes for all), Tilly asks a day (10, 60, 60), Tilly reminds people in a plan (15, 40, 40), priority booking (—, Yes, Yes), promoted cards (Some, None, None), perks for your crew (—, —, Yes). Footer on fair ranking. Button: "Choose Plus". | Build the table from the settings file, not hard-coded. Rows with no decision behind them must be easy to hide (see question 8). |
| 7 | `plus-upgrade` | "Plansy Plus", Example tag, "More Tilly, bigger plans". Monthly (KES 299 a month, selected) or Yearly (KES 2,500 a year, "about 2 months free"). List: 60 Tilly asks a day; Tilly reminds up to 40 people in a plan; priority booking on busy nights; no promoted cards. "It doesn't renew by itself. You can stay on Free and keep every plan." Button: Continue. | Continue always goes to `plus-not-open` while Plus is not on sale. The "about 2 months free" text must be worked out from the two prices, not typed (299 × 12 = 3,588; 3,588 − 2,500 = 1,088, about 3.6 months of the monthly price, so "about 2 months free" understates it; see question 3). |
| 8 | `plus-not-open` | Empty state: "Payment is not open yet". "Plus isn't on sale yet. Nothing has been charged. We can tell you in the app when it opens." Buttons: "Tell me when it opens" (to `me-plus`), "Back to Plansy" (to Today). | The one end of every upgrade tap. "Tell me when it opens" saves a flag on the account and shows a short confirmation. It sends nothing now (see question 10). |
| 9 | `me` | Me with the "Plansy plan" row showing "Free", plus Low data and "Where the data comes from". | Me exists in prototype v3 (pb6's row 3.6). pb2b adds only the "Plansy plan" row. Check with pb6 so they do not clash. |
| 10 | `me-plus` | "Plansy plan": Free with Example tag. "Your plan": Tilly asks today "8 of 10", Tilly reminds people in a plan "Up to 15", Plans, voting, Explore "Unlimited". Footer: "Asks come back at midnight, Nairobi time." Button: "Compare plans". | Today's count is live from the server. |
| 11 | `activity` | Activity list with a gentle note: "Tilly's asks are back · You have 10 for today (example)". | In-app list item only. No push for it (decision 11 caps alerts at 1 a day and 5 a week; see question 10). Shown only to people who hit the limit the day before. Activity exists in v3; pb2b adds this one item type. |

### Journeys to keep working (from the README)

1. Tilly limit: `tilly-near` → send → `tilly-limit` → "Get 60 asks a day with Plus" → `plus-compare` → "Choose Plus" → `plus-upgrade` → Continue → `plus-not-open`.
2. Group limit: `plans` → a plan → `plan-people-near` → the 16th person → `plan-people-limit` → "Let Tilly remind up to 40 with Plus" → `plus-compare`.
3. Settings: `me` → "Plansy plan" → `me-plus` → "Compare plans" → `plus-compare` → `plus-upgrade` → `plus-not-open`.

### States the prototype does not draw (build them, keep them plain)

- **Plus user** (for later): `me-plus` shows "Plus", the plan rows show no limit lines. Build the view now behind the settings switch; nobody can reach it yet.
- **Count not loaded** (offline or server error): hide the "asks left" line; never show a wrong number. If the server refuses an ask over the limit while the app thought there were asks left, show `tilly-limit`.
- **Clock edge:** an ask sent at 23:59 and answered at 00:01 counts for the day it was sent.

## 4. Parts to reuse from the pb1 kit

Prototype helpers (from `prototype-v3/kit.js`) and what they map to. The code names of the pb1 parts were not in my files: **check** each against the pb1 kit when it lands.

| Prototype helper | Used for | Check against pb1 kit |
| --- | --- | --- |
| `sheet` | `plan-people-limit` and `tilly-limit` bottom sheets | sheet part |
| `empty` | `plus-not-open` | empty-state part |
| `.tag` span ("Example") | the Example label everywhere | the one-tag rule on cards; here the tag is a small label, not a card tag |
| `btn` (main, `plain`, `tint`) | every button | the three buttons |
| `li`, `grp` | `me`, `me-plus`, `plus-upgrade` list, Activity rows | inset grouped list rows |
| `rad` | monthly or yearly choice | radio |
| `ck` | people picked in `plan-people-near` | check mark in list rows |
| `tile` | icon tiles in Me and the upgrade list | icon tile |
| `navBar`, `largeTitle`, `gb` | screen headers and the send button | nav bar, large title, glass button (44 px tap area) |
| `tag('Tilly', …)` | Tilly's answer card | Tilly tag |

New part for pb2b: the **comparison table** (four columns, one row per feature, light and dark). Build it as one kit part so the web and phone share it.

## 5. Data each screen needs

All limits and prices come from **one settings file**, for example `limits.ts` or a server table. This is what lets Nilay's answers land in one change.

```text
tiers: {
  decided: false,            // true hides every "Example" tag
  plusOnSale: false,         // false sends every Continue to plus-not-open
  free:  { asksPerDay: 10, remindPerPlan: 15 },
  plus:  { asksPerDay: 60, remindPerPlan: 40, priceMonthKes: 299, priceYearKes: 2500 },
  group: { priceMonthKes: 799, shown: true },
  compareRows: [ ...each row with its own "shown" switch... ]
}
```

These numbers are the drawn Examples, not decisions.

| Screen | Needs |
| --- | --- |
| `tilly-near`, `tilly-limit`, `me-plus` | The account's plan; asks used today; the day's limit; the next reset time (midnight, Africa/Nairobi, UTC+3, no daylight saving). Counted on the server. |
| `plan-people-near`, `plan-people-limit` | Number of people in the plan; the organiser's plan (Free or Plus: the organiser's plan sets the plan's limit, see question 5); who is inside the reminded set; whether the limit sheet was already shown for this plan. |
| Reminder sending (no screen) | The reminded set per plan. Every reminder and nudge Tilly sends for a plan goes only to that set. |
| `plus-compare`, `plus-upgrade` | The settings file above. |
| `plus-not-open` | `plusOnSale`; writes a "tell me when it opens" flag on the account with the date. |
| `me` | The account's plan name. |
| `activity` | A "Tilly's asks are back" item for people who hit the limit the day before. |

**Server work (folders not in the code file list, check):** the ask counter and refusal, the reminded-set filter in the notification sender (`services/notify` is named in decision 50), and the "tell me when it opens" flag. The code file list covers only `apps/`.

**Watch for this:** decision 49 puts the "Are you still coming?" check (Yes / No / Late) on the day-of reminder. With a reminder limit, people beyond the 15th get no day-of reminder, so they also get no "still coming?" check. The organiser should see who is outside the reminded set on the plan's people list. See question 4.

## 6. Likely code folders (all "check")

From `code-file-list.txt`. None was opened; each is a guess from its name.

**Phone app (`apps/mobile/src/features/`):**

- `ask/model/caps.ts` (check: may already hold the decision 18 cap of 5 live searches a day; reuse it, do not add a second counter); `ask/model/useTilly.ts`, `ask/model/liveTilly.ts`, `ask/model/errors.ts`; `ask/AskScreen.tsx`, `ask/components/Composer.tsx` (the "asks left" line and the off send button); `ask/anywhere/TillyAnywhere.tsx` (the same limit must show here).
- `plan/screens/Members.tsx`, `plan/screens/NewPlan.tsx`, `plan/logic/invite.ts`, `plan/data/people.ts` (group limit lines and sheet); `plan/__tests__/vote-reminder.test.ts` (reminders must respect the reminded set).
- `me/index.tsx`, `me/ui.tsx`, `me/nav.ts` (plan row and plan page); `settings/Home.tsx` (check whether the plan row lives here instead).
- `activity/index.tsx` (the asks-back item).
- New folder: `plus/` for the compare, upgrade and not-open screens (new, does not exist yet).

**Web app (`apps/web/app/(consumer)/`):**

- `ask/page.tsx`, `ask/AskCard.tsx`, `ask/model.ts`.
- `plans/page.tsx`, `plans/new/page.tsx`, `plans/[planId]/page.tsx`.
- `me/page.tsx`; new `me/plan/page.tsx` and new `plus/` pages (new).
- No web Activity tab page is in the list (`activities/[activityId]/page.tsx` looks like something else: check). If web has no Activity tab, skip the asks-back item on web.

## 7. Acceptance checks (a reviewer can tick each)

1. [ ] On a free plan with 16 or more people, every person can join, see the plan, vote and decide. A test proves the 16th, 20th and 40th person can vote.
2. [ ] Tilly reminders and nudges go only to the reminded set. A test with 16 people shows 15 reminders sent and none to the 16th.
3. [ ] `plan-people-limit` sheet shows once per plan; "Add Faith" always adds the person.
4. [ ] Starting a new plan is never limited, whatever the count.
5. [ ] Asks counted on the server. An ask over the limit is refused by the server, and the app shows `tilly-limit`.
6. [ ] Voting, deciding, inviting and Book by tap never change the ask count (test each).
7. [ ] Asks reset at 00:00 Africa/Nairobi. Tests at 23:59 and 00:01 Nairobi time.
8. [ ] The "asks left" line shows only at 2 or fewer (or the number Nilay picks), and never shows a guessed number when the count did not load.
9. [ ] Every price and limit on every B2 screen shows the Example tag while `decided` is false, and none shows when it is true.
10. [ ] Changing a figure in the settings file changes it on every screen, phone and web (one test reads the file and checks each screen).
11. [ ] Every upgrade tap ends at `plus-not-open` while `plusOnSale` is false. No screen asks for a phone number, and no payment call exists in the code (search for it in review).
12. [ ] "Tell me when it opens" stores a flag and sends nothing.
13. [ ] No pop-up offers Plus when the app opens. Plus appears only at a limit, on the comparison and in Me.
14. [ ] The "Tilly's asks are back" item appears in Activity only. No push is sent for it.
15. [ ] Ranking and Tilly's picks do not read the account's plan (a test runs the same search as Free and as Plus and gets the same order).
16. [ ] Every B2 screen works in light and dark, at 390 by 844 on phone and in the web layout.
17. [ ] All copy matches the prototype word for word, except where a question below changes it.
18. [ ] No mention of the AI vendor in code, comments or screens (repo rule 8, decision 146).

## 8. Snapshot tests to add

Follow the repo's pattern (phone: `features/me/__tests__/reskin.test.tsx` with `__snapshots__/`; web: the `explore/__snapshots__/*.html` files). One snapshot per screen, light and dark:

- `plan-people-near`, `plan-people-limit` (sheet open), `tilly-near`, `tilly-limit` (sheet open), `plus-compare`, `plus-upgrade` (monthly and yearly picked), `plus-not-open`, `me` (plan row), `me-plus`, Activity with the asks-back item.
- Two extra snapshots of `plus-compare` and `me-plus` with `decided: true` (no Example tags).

Logic tests (not snapshots): the reminded-set filter, the ask counter and reset, the server refusal, and acceptance checks 1, 2, 6, 7, 11 and 15.

Run tests on the machine before pushing, only for what changed (repo rule 11: no GitHub Actions runs from agents).

## 9. Out of scope

- Any payment: the M-Pesa pay sheet, PIN prompt, renewals, grace, refunds (row B3, `docs/product/26-paying-for-plus-by-mpesa.md`, task pbb3).
- App Store and Google Play billing set-up (see question 9).
- The KES 99 Plan pass and WhatsApp Plan groups (decision 36: Plan groups are tested by hand first, built in V1 only if the test passes).
- Plus Group perks for the crew, and Plus for up to 10 crew (not designed).
- Priority booking and removing promoted cards (no build exists to switch; promoted placements start in V2, decision 20).
- Tilly limits inside WhatsApp chats (decision 36 allows free Tilly in 1:1 WhatsApp chats with caps). Only the shared counter, if Nilay says it is shared (question 7).
- Swahili and Sheng copy (not drawn).
- Rebuilding the Plans, Me and Activity tabs (other builds own them).

## 10. Size

Rough guess, in agent-days. Not checked against the real code.

| Part | Low | Likely | High |
| --- | --- | --- | --- |
| Settings file and server ask counter, refusal and reset | 1 | 1.5 | 2 |
| Reminded-set filter in reminders and nudges | 0.5 | 1 | 1.5 |
| Phone screens (11, mostly sheets and lines on existing tabs) | 1.5 | 2 | 2.5 |
| Web screens | 0.5 | 1 | 1.5 |
| Tests and snapshots | 0.5 | 0.5 | 0.5 |
| **Total** | **4** | **6** | **8** |

The high end is if `caps.ts` and the notification sender need reshaping rather than a small change.

## 11. What I found on the web

1. **Apple requires its own in-app purchase for a subscription like Plus.** Guideline 3.1.1: "If you want to unlock features or functionality within your app, (by way of example: subscriptions …), you must use in-app purchase." Guideline 3.1.3 says apps "cannot, within the app, encourage users to use a purchasing method other than in-app purchase, except for apps on the United States storefront." Plus unlocks more Tilly asks and reminders, which are app features, so paying by M-Pesa inside the iPhone app looks not allowed. Guideline 3.1.2(a) also says a subscription must be "available across all of the user's devices". Source: https://developer.apple.com/app-store/review/guidelines/ (read 15 Dec 2026; the page shows no last-updated date).
2. **Google Play requires Play billing for subscriptions and in-app features.** The policy names "subscription services" as covered. It allows other billing only through enrolment programmes in eligible countries; whether Kenya is eligible is **unverified** (the eligible list is on a separate Google help page; reading it would check this). Physical services, such as tickets for live events and food, are excluded, so table bookings are not affected. Apps may not lead users to other payment methods through "buttons, links, messaging … or other calls to action" except under those programmes. Source: https://support.google.com/googleplay/android-developer/answer/9858738?hl=en (read 15 Dec 2026).
3. **A local price point.** Spotify Premium in Kenya: Individual KES 419 a month (after a 6-month offer at KES 209), Duo KES 549, Family KES 669, Student KES 209. Source: https://www.spotify.com/ke-en/premium (read 15 Dec 2026, from a copy of the page dated 27 Oct 2026; prices may have changed since). This only shows that the drawn KES 299 sits below a well-known paid app in Kenya. It is not evidence of what Plansy users would pay.

What this means for pb2b: nothing changes in the build now, because no screen takes money. But the upgrade screen's "It doesn't renew by itself" and the M-Pesa plan for B3 may not survive the app stores' rules on phones. The web app can take M-Pesa. Decide this before B3 (question 9).

## Questions for Nilay

Each starts with my recommendation. pb2b can be built now on the defaults; answers land as edits to the settings file and copy.

**The B2 decision row (pbb1)**

1. **Which B2 option?** Recommend **option B**: the group limit is on who Tilly reminds, never on who joins or votes. It is already drawn and fits the business plan's rule that no limit stops a group deciding. Default if no answer: option B.
2. **Free limits.** Recommend **Tilly reminds up to 15 people in a free plan**, and **20 Tilly messages a day, of which 5 can be live searches**. The 5 matches decision 18 (5 free live Ask searches a day at beta). The 20 matches option B. The drawn "10 asks a day" matches no decision. If you pick this, the screens say "messages" and the line reads "2 messages left today". Default: as drawn (10 asks, 15 people), with the Example tag.
3. **Plus prices.** Recommend **keeping KES 299 a month and KES 2,500 a year as Examples until B3**, because the app stores take a share of phone sales and may force a price tier (question 9). Also fix the yearly copy: KES 2,500 against 12 × 299 = 3,588 saves KES 1,088, about 3.6 months, so either say "about 3 months free" or raise the yearly price to about KES 2,990 for "2 months free". Default: as drawn, with the Example tag, and the copy changed to "save KES 1,088" worked out from the two prices.
4. **Plus limits, and the day-of check.** Recommend **Tilly reminds up to 40 people on Plus**, and **the "Are you still coming?" check (decision 49) goes to everyone in the plan, even beyond the reminder limit**, because the organiser needs to know who is coming. That check is part of the day-of reminder today, so this means splitting it out for people outside the reminded set, which uses one notification within decision 11's caps. Default: 40 people, and people outside the reminded set get no day-of reminder (as the prototype implies), with the organiser told who is not reminded.
5. **Whose plan sets a plan's limit?** Recommend **the organiser's plan**: if the organiser has Plus, Tilly reminds up to 40 in that plan. Default: the organiser's plan.
6. **When do the "near the limit" lines appear?** Recommend **at 2 asks left, and at 3 people below the reminder limit**. Default: as recommended.

**The comparison table**

7. **Is the Tilly count shared between the app and WhatsApp?** Recommend **one shared daily count** across the app and 1:1 WhatsApp chats (decision 36), so nobody gets a second free allowance by switching. Default: shared.
8. **Which comparison rows to show?** Recommend **hiding "Priority booking", "Promoted cards" and "Perks for your crew" until each is decided and built.** Promoted placements start in V2, Dec 2027 (decision 20), so "Free: Some promoted cards" is not true at launch. Priority booking and crew perks have no decision or design behind them. Also recommend **showing the Plus Group column marked Example** (README default), with "4 WhatsApp Plan groups a month" added once Plan groups pass their hand test (decision 36). Default: hide the three rows; show the Group column.

**Before payments (B3)**

9. **How will Plus be sold on phones?** Recommend **App Store and Google Play billing on the phone apps, and M-Pesa on the web**, and drop the in-app "doesn't renew by itself" line on phones unless the stores' non-renewing type is chosen. Both stores require their own billing for subscriptions (section 11). Whether Kenya is in Google's alternative billing programmes is unverified. Store developer accounts are already on your to-do list under Jenga Labs (founder to-do 2). Selling through the stores costs a share of each sale (rate unverified here) and needs Nilay's yes. Default for pb2b: no change; every Continue ends at "Payment is not open yet".
10. **"Tell me when it opens": which consent?** Recommend **treating it as a marketing message**, so it needs the separate marketing consent (decision 16) before any push or WhatsApp is sent, and showing the news in Activity for everyone else. Default: save the flag only, send nothing.
11. **Should real beta users see the limits and the Example tags?** Recommend **switching the limits on in production only with your yes, and hiding the upgrade buttons in production until `decided` is true**, because limits nobody can pay to lift only frustrate beta users, and "Example" prices look unfinished to the public. Decision 18's 5 live searches a day stays on as decided. Default: all B2 screens live on staging; in production only the decision 18 cap is on.
