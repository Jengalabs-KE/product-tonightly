# 04. Group decision

The core of Plansy. This builds on the Respia 2020 group spec (`App_Specs_` item 10 and section 2, `Changes_to_wireframe`, `Final_changes`, `Features`) and the 2026 research ideas RS-1, 2, 3, 5, 11, 28 and 32.

## Goals

1. From "let's go out" to a locked, booked plan in under 30 minutes of elapsed time, and under 2 minutes of each person's attention.
2. Fair: no single person carries the choice, nobody's hard needs are outvoted, and the rule is simple enough to explain on one screen.
3. Works for people without the app.

## Roles

| Role | Who | Can do |
| --- | --- | --- |
| Organiser | Whoever starts the plan | Set occasion, time window, deadline, area; confirm the time; lock early; pick in a tie (only if the tie-break rules cannot); hand over the organiser role. |
| Member | Anyone who joined | Answer availability, set private budget, suggest within the limit, vote, say "can't make it", chat. |
| Web guest | Joined by link, no app | Same as member, in the browser. Identified by first name and phone number (one-time code) so the plan can send reminders. |
| Concierge | Tilly, the AI concierge (`07`) | Add up to 3 picks, summarise, answer questions, run the booking after the lock. Never votes. |

The organiser has **no extra vote weight**.

## Flow, step by step

### Step 1. Create
- Tap **New plan** (or ask the concierge: "plan Friday dinner with the crew").
- Choose: an existing group, or new people.
- Pick a template (V1, D20) or go straight on.

### Step 2. Invite (D2, D3)
- Sources: recents, an existing crew, phone contacts (only with consent; matched by hashed number), a 6-letter keycode, or a share link.
- **WhatsApp link with no install:** the share sheet opens WhatsApp with a short message and link: "Wanjiru started a plan: Dinner, Fri 7:30–10pm. Say if you're in and vote: [plan link]". The domain is not chosen yet (see `brand/NAME.md`).
- The link opens a light web page (under 300 KB first load). The guest enters a first name and phone number, gets a one-time code, and is in. No password.
- **Plansy never joins, reads or posts in the crew's own WhatsApp group.** Meta's business platform does not allow it, and decision 36 rules out unofficial tools. Anything the group should see is a line or card the organiser posts (`plan/12` sections 1.7 and 8). Two exceptions, both from decision 36: a Plansy-made Plan group, which each member joins by their own yes (V1 at the earliest); and the hand-run desk test in the pilot (WG-T, consent C-WAG-T), run by a person, never in code. Design: `docs/product/audits/2026-11-30-whatsapp-agent-design.md`.
- Link rules: a link expires when the plan ends. The organiser can turn off "anyone with the link can join" and approve each join. Maximum 40 people per plan (bigger is an event, see `09`).

### Step 3. Occasion and time (D4, D5, D6)
- Organiser picks the occasion (Breakfast, Brunch, Lunch, Dinner, Munchies, Drinks, Coffee, Night out, Event, Party, Date, Birthday, Team outing), the day, and a **suggested time window** on a range slider (for example 7:30–10:00pm).
- The plan posts the automatic message, as in 2020: "Hey, does Dinner on Friday 7:30–10pm work for you?"
- Each member answers:
  - **Works for me**
  - **Suggest a different time**: opens the slider; they mark the times that work for them.
  - **I can't make it**: they are out; their picks and votes are not counted. They can rejoin.
- When answers conflict, the app shows the **overlap**: the time band that works for the most people, and who is missing for each option. The organiser confirms the agreed window with one tap. If the organiser does nothing for 2 hours, the app takes the window with the most "in" members.
- Optional for later plans: **date finder** (D26) when no day is fixed.

### Step 4. Private needs (D19)
Each member's profile already holds allergies, diet, faith and taste. In the plan, each member can also set, privately:
- Max budget per head (slider in KES).
- "Not tonight" items (for example "no clubs", "no alcohol tonight").
- Start area (home, work, or "I'll be in Westlands").

Nobody sees anyone else's private settings. The group only sees the effect: "Some places were hidden to fit everyone's budget and needs."

### Step 5. Suggest (D8, D9, D10)
- Members add places (or events) from search, feeds, favourites, collections, Right Now, events, or by pasting a Google Maps or Instagram link (the app matches it to a place).
- **Suggestion limit:** each member can add up to **L** places, where L = 3 for groups up to 4 people, 2 for 5–8, 1 for 9 or more. The organiser can raise it to 5. The counter always shows "2 of 3 suggestions left", as the 2020 final notes asked.
- **Concierge picks:** as soon as the time is set, the concierge adds up to 3 picks marked "Plansy pick", each with a one-line reason ("Fits everyone's budget, has vegetarian and halal options, 20 min max travel for all"). The organiser can turn concierge picks off.
- **Hard limits filter every suggestion.** If a member suggests a place that breaks someone's allergy, diet or faith rule, or is closed at the time, the app warns the suggester privately ("This place may not work for someone in the group: no vegetarian mains") and lets them keep or swap it. Places that break hard limits are shown at the bottom with a flag, and cannot win.
- Suggestions are **anonymous by default** (D13). The group can turn on "show who suggested".
- Pool cap: 12 places. When full, new suggestions replace the suggester's own oldest pick.

### Step 6. Vote or swipe (D11, D12)
- Voting runs in parallel with suggesting, as in 2020.
- For each place: **Yes**, **Fine by me**, **No**. In the app the vote is the **Huddle** and the labels follow `brand/BRAND.md`: **In, Maybe, Pass**, three votes only (founder decision #17, 30 Nov 2026). The database keeps room for a fourth value, **Love** (max one per member per plan), but the app and web never offer it; a stored Love shows as In.
- **Swipe mode:** cards one by one: right Yes, left No, tap Fine (no swipe up: Love is not offered). New suggestions appear at the end of the stack.
- Each card shows: photo, name, type, price per head, travel time for *you*, rating by source, tags, booking method, and why it is here (if a concierge pick).
- Live results show totals only ("4 yes, 1 fine, 0 no"), not names, unless open voting is on. Totals stay live in small Plans too (founder decision #4, 30 Nov 2026), so a small Plan is not anonymous: in a Plan of two or three the totals can show how each person voted. The vote screens (app and web) and the privacy notice (`docs/legal/01`) say so plainly.
- A member who has not voted on a place is counted as "no vote" (not a No).

### Step 7. Deadline and lock (D14, D15)
- Default deadline: the earlier of (a) 2 hours before the start of the window, or (b) 3 hours after the plan was created. The organiser can change it.
- **Nudges:** at 50% and 85% of the time to deadline, members who have not answered, suggested or voted get a push, or a WhatsApp message for web guests (with consent).
- **Auto-lock** happens when:
  - everyone who is "in" has voted on every place, or
  - the deadline passes and **quorum** is met (at least half of "in" members have voted on at least 3 places, or on all places if fewer than 3).
- If quorum is not met at the deadline, the deadline extends once by 30 minutes and everyone is nudged. After that the plan locks anyway, and the organiser is asked to confirm.
- The organiser can **lock early** if quorum is met.

### Step 8. Decision (D16)
- A short "deciding..." moment (under 2 seconds; the 2020 decision splash).
- The **decided screen** is simple, with no vote buttons (2020 final notes): the winner, the reason ("Most liked, nobody said no, fair travel for all"), the time, the runners-up (collapsed), and the booking status.
- Members can still tap **Can't make it** (D7).

### Step 9. Booking
- The concierge starts the booking route that fits the place (see `07`): partner system, WhatsApp request, AI call (V1), or "call it yourself", or tickets for an event.
- **The organiser taps "Book"** to approve the request. If a deposit is needed, each payer confirms on their own phone.
- The booking request uses the agreed window: "Table for 6, Friday, 8:00pm (we can do 7:30–9:00)".
- The plan card shows the status: Sent, Seen, Confirmed, Declined, No reply.

### Step 10. Re-plan when full (D21)
If the venue declines or does not reply in time (see timers in `07`):
1. Offer another time at the same place, inside the window, if the venue suggested one.
2. Otherwise offer the **runner-up** if it scored at least 85% of the winner and its booking route is likely to succeed.
3. Otherwise the concierge finds up to 3 similar places with space and the same fit, and the group gets a **10-minute quick re-vote** (Yes / No only). With no answers, the top one is booked after the organiser's tap.
4. If nothing can be booked, offer walk-in places with queue estimates or a waitlist (the ETA fallback, F6, F7).

## Scoring formula

All scores are between 0 and 1.

### Hard filters (applied first)
A place can win only if:
- It is open for the whole agreed window (or the booking slot), as far as we know.
- It meets every "in" member's allergy, diet and faith limits, and "not tonight" items, based on the best data we have. If the data is unknown, the place is allowed but flagged "not confirmed for X", and loses 0.1 in the final score. This holds even when a member has a severe allergy: founder decision #10 (30 Nov 2026) keeps it as built (allowed to win, flagged, -0.1), so the flag must stay visible on the pick and on "It's on".
- Its price per head is at or below the lowest private budget cap, with a 10% margin.
- It can take the group size (if known).
- Age rules fit everyone (18+ venues only if all members declared 18+).

### Member score for a place
For each member *i* who is "in", and each place *p*:

```
u(i,p) = 0.50 × V(i,p) + 0.20 × T(i,p) + 0.15 × R(i,p) + 0.15 × B(i,p)
```

| Part | Meaning | How it is calculated |
| --- | --- | --- |
| V | Vote | Yes 0.8, Fine 0.55, No 0.0 (Love 1.0 kept in the engine for later; not offered in the app, decision #17). No vote: use T(i,p) × 0.8 as a stand-in, so silent members still count but less than voters. |
| T | Taste match | From the member's taste profile and the place's features (cuisine, vibe, tags, music, venue type). Starts with the onboarding picks; learns from history (A9). |
| R | Reach | 1 − min(1, travel_minutes(i,p) / 60). Travel time from the member's start area at the chosen time. If unknown, use the group median. |
| B | Budget comfort | 1 if price per head is at or below the member's usual spend; falls linearly to 0.5 at their private cap. |

When a member has voted on the place, their own vote matters most. When they have not, taste and reach do the work.

### Group score for a place

```
S(p) = 0.45 × mean_i u(i,p)
     + 0.25 × min_i u(i,p)
     + 0.10 × Fairness_travel(p)
     + 0.10 × Q(p)
     + 0.10 × A(p)
     − penalties
```

| Part | Meaning |
| --- | --- |
| mean u | How happy the group is on average. |
| min u | How happy the least happy member is. This is the main fairness lever: a place everyone finds "fine" can beat a place half love and half hate. |
| Fairness_travel | 1 − (0.5 × average travel + 0.5 × longest travel) / 60 minutes, floored at 0. Stops a place that is close for four people and 90 minutes for two. |
| Q | Quality: our trust-weighted rating, shrunk towards the city average when there are few reviews (Bayesian average with 10 "virtual" average reviews). Friends' ratings count double. Third-party ratings are used only where the data plan allows (see `08`); if not, Q uses our own data only. |
| A | Bookability: 1.0 instant booking, 0.85 venue usually replies on WhatsApp within 30 min, 0.7 call only, 0.6 walk-in with known queue, 0.4 unknown. |
| Penalties | 0.15 for each "No" beyond the first; 0.1 for "not confirmed" diet data; 0.05 if the place won this group's last plan (variety). |

**Veto rule:** if more than one third of "in" members vote No on a place, it cannot win.

### Fairness memory (V1, D18)
Each member carries a fairness credit *f* between 0 and 0.2. When a plan locks on a place that member voted No or Fine on (or that scored in their bottom third), *f* rises by 0.05. When a plan locks on a place they loved, *f* resets to 0. In scoring, their u(i,p) is weighted by (1 + f) in the mean. The credit is per group, not global, and is never shown as a number ("Plansy keeps it fair over time").

### Tie-breaks
When the top two scores are within 0.02:
1. Higher min u (the least happy member is happier).
2. Fewer No votes.
3. Shorter longest travel time.
4. Higher bookability.
5. The place suggested by a member with the higher fairness credit.
6. Otherwise a random pick, shown as "It was a tie, so we flipped a coin", with a one-tap "pick the other" for the organiser.

### Weights are settings
All weights are stored as configuration per city and per occasion (for example, travel matters more on a weekday after work). They are tuned by A/B tests (see `13`), not changed by hand in code. The decided screen always shows the top two reasons in plain words, never the numbers.

## Edge cases

| Case | What happens |
| --- | --- |
| Only one person votes | Plan locks at the deadline only after the extension; organiser must confirm. |
| Organiser leaves | Role passes to the member who joined first. |
| Someone says "can't make it" after booking | The plan tells the venue the new party size if the booking route allows (WhatsApp message drafted for the organiser's tap). Deposits follow the venue's refund rule. |
| Two plans for the same group on the same night | The app asks whether to merge. |
| Member changes budget after the lock | Ignored for this plan; noted for next time. |
| No places pass the hard filters | Concierge explains which limit is the blocker in general terms ("budget and halal together leave nothing open at 11pm") without naming the person, and suggests loosening one shared setting (time, area). |
| Event plans | Places are events; A uses ticket availability; R uses travel to the venue; price per head is the ticket price plus a typical spend. |
| Multi-stop nights (V1) | Each stop is scored separately; travel between stops counts in R. |
| Big groups (over 12) | Suggestion limit 1, concierge picks on, open voting off, deposit expected. |

## What the group sees, in words

On the decided screen: "Kilimani Rooftop won. 5 of 6 said yes, nobody said no, and everyone can get there in under 35 minutes." Below: "How we decide: everyone's vote counts the same, we make sure nobody is left unhappy, and we keep travel fair."
