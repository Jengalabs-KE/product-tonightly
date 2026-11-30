# Design: how Tilly works with WhatsApp groups, and Tilly everywhere

30 Nov 2026. Branch `oracle/tonightly-wa-agent`. Product design, not a build request: the group loop build is held until 7 Dec. Nilay decides section 10.

**Readable copy for Nilay:** https://claude.ai/artifact/TMMo3VaaMAmGhe2DyZHqZr (summary version; this file is the full design)

## Summary (for the orchestrator)

- **Answer:** Plansy's number cannot be added to a crew's own WhatsApp group, and WhatsApp has no "mini-app". The way in is **a link** in the crew's group plus **Tilly in a 1:1 chat with the organiser**. Tilly stays out of the friends' chat, which also answers the comfort worry.
- **Recommended default: "Tilly beside the group".**
  - The organiser plans with Tilly in the app or a WhatsApp 1:1 chat.
  - The crew gets one link in their own group. Friends tap once on a web page, with no install.
  - Tilly hands the organiser ready-to-send updates ("It's on", reminders, the bill) to post in one go.
  - Two shortcuts: "We decided in the chat" and "Forward to Tilly".
- **Other paths:**
  - Friends' own WhatsApp 1:1 with Tilly: opt-in, after "I'm in".
  - Plansy-made Plan group: opt-in and later, as decision 36 says (test, badge, advocate).
  - Adding Plansy to the crew's own group: not possible, except the hand-run desk test.
  - WhatsApp Flows: later polish. App Clips: no. Android Instant Apps: gone.
- **Tilly everywhere:** one plan record and one Tilly across app, web link and WhatsApp. The phone number joins them up. Every hand-off is a link or a WhatsApp message the person starts.
- **Applied now** (they follow decisions 36 and `plan/12` section 8): small edits to `docs/product/04`, `07` and `11` (section 9.1).
- **Proposed:** changes to `plan/12` (G5, G6, G7, WG2, WG5), `plan/13` (V3, V8, V9), `docs/legal/07` and the prototype (section 9.2).
- **11 decisions for Nilay** (section 10). The biggest:
  - D-1, the default path.
  - D-3, which half of WG2 is built first and kept if WG2 is trimmed.
  - D-4 and D-5, "Forward to Tilly" and signed links.
- **Extra build:** about **4.5 agent-days** inside existing workstreams (estimate). No new workstream.
- **Research:** `knowledge/research/2026-11-30-whatsapp-group-agent.md`. Every fact there has a source and date, or is marked [bg] (background, not re-checked); gaps are listed in its section 8.

---

## 1. Nilay's question, answered plainly

**"How will we get the agent in WhatsApp?"**

- **Not inside the crew's own group.** Meta does not let anyone add a business's API number to a group people made. A business can only create **its own** group, of at most 8 people, who join by link. That needs the blue-tick badge, and buttons do not work there (research 2.1).
- **There are no WhatsApp mini-apps.** Links open in the phone's normal browser. WhatsApp's in-chat forms (Flows) work only in 1:1 chats (research 2.3).

**"Is there anything like a link or a simple web app?"**

- **Yes, and it is the best way in.** We already have it: the plan link (B19). It shows a card in the chat and opens a light page with no install. After G5 a friend answers with one tap and a first name (today's page still asks for a phone code).
- Partiful, Doodle and Kenyan chama tools all enter WhatsApp groups this way (research 6.1).

**"How comfortable are people with adding an agent to the group chat?"**

- Not very, and they misjudge what bots can see. In a 2026 study only 41.7% of people could say what a group bot could read (research 5.1).
- In Kenya, Meta AI's arrival set off viral "it reads your chats" warnings.
- So the strongest promise is **"Tilly is not in your group"**. Tilly helps the organiser from the side. The friends' chat stays theirs.

**"Or they can add it back and remove once done?"**

- The nearest lawful version is a **Plan group**: Plansy makes a group for one plan, each friend joins by their own yes, and the group closes 48 hours after the night.
- It is already decided as a paid feature, tested by hand first (decision 36). It stays the opt-in, not the default (section 3).

**"Like Slack?"**

- In Slack a bot is invited in, sees only what mentions it, answers privately when asked, and is removed in one step.
- On WhatsApp the same parts live in different places:
  - the invitation is the organiser messaging Tilly;
  - the private answers are Tilly's 1:1 chat;
  - the shared screen is the plan link;
  - removal is trivial, because Tilly never joined (research 4).

**"Make it stick and become natural."**

- The organiser's job gets smaller each time: no chasing, counting or calling.
- The crew sees the result in their own chat: the "It's on" card with a booked table.
- Something stays open after the night: the bill, the recap and "same crew again?" (section 7).

---

## 2. The paths compared

Taps are counted from the moment the person sees the message or opens the app. "Decisions" are choices they must think about. **These are estimates to check in the pilot.** Costs per plan are for a crew of 6 and come from B48 5.1. Kenya rates are reported, not confirmed.

| Path | Organiser's steps | Friend's steps | Meta allows? | Cost a plan | Privacy | How it feels |
| --- | --- | --- | --- | --- | --- | --- |
| **A. Link first.** Organiser shares a plan link into the crew's own group; friends vote on the web; Tilly prepares ready-to-send updates | In the app: 4–6 taps and 2 decisions to make it (Simple mode, B48 2.3). **3 taps to share**: Send to crew, pick the group, send. 3 taps for each update | **2 taps, 1 decision**: tap the link, tap "I'm in, B works". First time only: type a first name | Yes. No API at all | About **KES 0.1** (model only) | Best. Plansy never sees the group. The page asks only a first name | Like Partiful: familiar, light. The organiser does the posting, as they do today |
| **B. Tilly in a 1:1 WhatsApp chat with the organiser**, plus the link for friends | **1 message** ("Dinner Friday 8, Kilimani, 6 of us"), 1–3 button taps, then 4 taps to forward the card (long-press, Forward, the group, Send) | As A. Optional: 4 more taps to get updates on WhatsApp (tap, send JOIN, yes to the chat, yes to reminders) | Yes. The organiser writes first; buttons work 1:1 | About **KES 8**, or about **KES 25** if every friend also takes WhatsApp updates | Good. Tilly sees only the organiser's chat. Friends' chats only if they start them (C-WAC) | Most natural for a WhatsApp-first organiser. No app needed |
| **C. Plansy-made Plan group** for one plan, Tilly in it, closes after the night (decision 36) | As B, plus 1 tap "Make a WhatsApp group", then share its link (3 taps) | **4–6 taps and reading a notice**: tap the link, tick or say yes (C-WAG), tap the invite, Join. Then votes by typing "1", "2" or "3" | Yes, **only with the blue tick**. Max 8. No buttons | About **KES 40** | Weaker. Tilly is in the room. A filter drops messages not meant for it. Everyone's number is visible to the group | "Another group." Good for birthdays and office outings that make a group anyway. Not for a quick Friday |
| **D. Add Plansy's number to the crew's own group, remove it after** | **Not possible** with the API number (research 2.1). Only possible with a desk phone on the WhatsApp Business **app**, used by a person by hand, after every member's yes (C-WAG-T): save the contact and add it, about 5 taps | Each member says YES in a 1:1 chat first | API: no. Business app run by a person: yes. **Automating it would break the terms** (decision 36) | Desk time | Worst. The desk person sees every message | Feels like a stranger in the chat. Only for the March hand-run test (WG-T) |
| **E1. "We decided in the chat"**: the crew settles it their own way (WhatsApp's own poll, or just talking); the organiser tells Tilly the result | 1 message ("We're going to Mama Rocks, 8pm, 6 of us") or 1 tap in the app, then 1 Book tap | **0** | Yes | KES 0.1 to 8 | Best. Plansy sees only what the organiser types | Respects how crews already decide. Tilly does the booking and the night |
| **E2. "Forward to Tilly"**: the organiser forwards one friend's message from the group to Tilly 1:1 ("running late 20", "can't make it"). **Logistics only:** late, out, +1, head count | Long-press, Forward, Tilly, Send, then pick who it is from (a forwarded message does not say who wrote it): 5–6 taps | 0 | Yes. The organiser's own act | Inside the free 1,000 replies, then about KES 0.5 | Tilly sees only what the organiser picks. It is a friend's words, so it is treated as the organiser's note. **Tilly keeps no diet, faith or health details from a forward**: it takes the logistics, then blanks the forwarded text from the chat log (they need the friend's own consent); it replies "Ask Achieng to add that on the plan page, where only she sees it". Advocate question (section 10) | Natural for WhatsApp users. Forwarding is already a habit |
| **E3. WhatsApp Flows** (in-chat forms) | One form for the organiser: what, when, area, budget, in one screen | Friends who chose WhatsApp: one form for "I'm in" plus a pick plus a private note | Yes, **1:1 only**, after business verification | As B | As B | Smooth, native. Not in groups. Polish for V1 |
| **E4. iOS App Clip / Android Instant App** | — | A mini version of the app from the link | App Clips: needs the Apple account; unproven from WhatsApp links. Instant Apps: **gone since Dec 2025** | Build time | As the app | Not worth it. The web page is lighter and works on every phone |

### Verdict

| Path | Use |
| --- | --- |
| **A + B together: "Tilly beside the group"** | **The default** for every plan |
| E1 "We decided in the chat" | Always offered. It is how many nights are really decided (`plan/12` section 9, row 1) |
| E2 "Forward to Tilly" | Always available to the organiser in the 1:1 chat (decision D-4) |
| Friend's own 1:1 with Tilly | Opt-in, after "I'm in" ("Get updates on WhatsApp", `plan/12` 1.4), for friends who want reminders without the app |
| C. Plan group | Opt-in, ≤ 8 people, later. Only if the March test passes, Meta grants the badge and the advocate agrees (decision 36) |
| D. Plansy in the crew's own group | Only the hand-run desk test (WG-T). Never in code |
| E3 Flows | V1 polish, after verification (D-8) |
| E4 App Clip / Instant App | No (D-7) |

---

## 3. The recommended default: "Tilly beside the group"

Codes used below: G5, G6, G7 and WG2 are build workstreams in `plan/12`; K9 (ask a friend to help book), K14 (keep or release a held table) and T25 (table lost) are its rules; B19 is the built guest page, B28 the built Tilly service, B39 the security review. Three words used below: a **card** is a ready-made message with the plan link that the organiser posts in the crew's group; **relay** means Tilly writes it and the organiser sends it; the **blue tick** (Official Business Account, OBA) is Meta's badge for notable businesses.

### 3.1 The idea in one picture

```
 Crew's own WhatsApp group             Plansy
 ─────────────────────────             ──────────────────────────────
 Organiser posts the link  ──────────▶ Plan page (web, no install)
 Friends tap once          ──────────▶   one tap = I'm in + my pick
                                          │
 Organiser posts "It's on" ◀── ready ──  Tilly (organiser's 1:1 chat
 Organiser posts reminder  ◀── to send ─  on WhatsApp, or in the app)
 Organiser posts the split ◀──────────    counts, picks, books, reminds
                                          │
 (Tilly is never a member of this group)  Friends who opted in: their own
                                          1:1 updates from Tilly (≤ 3 a plan)
```

### 3.2 Rules that make it feel safe

1. **Tilly never joins, reads or posts in the crew's own group.** This is a decided rule (decision 36, `plan/12` section 8): Meta's business platform does not allow it, and no unofficial tools are used. The only time a Plansy number is ever in a crew's own group is the March hand-run test, run by a person after every member's yes (WG-T, C-WAG-T). Every card and link says so in plain words: "Plansy isn't in your group chat."
2. **Tilly sees only:**
   - what the organiser sends it;
   - what each friend taps or types on the plan page;
   - what a friend writes in their own 1:1 chat after saying yes (C-WAC).
3. **Every message names whose plan it is:** "Wanjiru's dinner".
4. **Friends need only a first name.** No phone number or code to vote (light guest, `plan/12` 1.4). A number only if they choose WhatsApp updates.
5. **The organiser stays in charge.**
   - Tilly drafts, the organiser posts.
   - Tilly proposes, the organiser's tap books (`07` rule 1).
6. **Few messages.**
   - Nothing in the crew's group unless the organiser posts it.
   - A friend on WhatsApp gets the capped set of `plan/12` 1.7: "It's on", one reminder, and one more only if the place or time changes or a quick re-pick starts (2, or 3 with a change). That sits inside decision 36's ceiling of 4.
   - The organiser gets at most 5 capped messages before the table time (`plan/12` 1.7). The reminder and "leave now" reach the organiser as push or in the app, as 1.7 says; on WhatsApp the organiser gets them when they open the chat or ask ("what's next?"), with the card ready to forward, or as one approved template if they said yes to C-WAR and it fits inside their 5 capped messages (for organisers with no app). A score comes only on request.

### 3.3 Ready-to-send updates (the "relay")

`plan/12` 1.7 already says that friends who cannot be reached get "a line the organiser posts". This design turns that line into a **one-tap card**, because it is the main way the crew hears anything.

| Moment | What Tilly hands the organiser | How it is sent |
| --- | --- | --- |
| Invite | "Dinner Fri 8pm 🍽 Pick one: Mama Rocks, Cultiva or About Thyme. Tap: plansy.link/K7Q2" + card | App or web: **Send to crew** opens WhatsApp's picker with the text filled in (`wa.me/?text=`); pick the group, Send. 3 taps. In the WhatsApp 1:1: Tilly sends it as its own message to forward (long-press, Forward, group, Send: 4 taps) |
| Score, on request | "3 of 6 in so far. Cultiva leads. Closes 3pm: plansy.link/K7Q2". Only when the organiser asks ("who's in?") or opens the plan; never pushed | Same |
| It's on | "It's on: Cultiva, Fri 8pm, table for 6, booked ✅ Directions: plansy.link/K7Q2" | Same. The card image shows "It's on" |
| Reminder | "Tomorrow 8pm at Cultiva. Leave by 7:15 from CBD" | Same. Friends with the app or WhatsApp updates get **one** reminder of their own: the day-before one for plans made ahead, else the leave-now one (`plan/12` 1.7) |
| Change | "Moved to 8:30, same place" | Same |
| Square up | "Bill KES 14,600 for 6: KES 2,433 each to Wanjiru, 07XX…" | Same. Each friend pays on M-Pesa themselves. Not sent to friends' own WhatsApp (it is outside the `plan/12` 1.7 set); a friend who asks Tilly "what do I owe?" gets the answer |
| Recap | "Great night! 📸 Add your photos and say how it was: plansy.link/K7Q2" | Same |

**Details to build and test:**

- **The link card shows the plan's state** ("Voting", "It's on", "Done"). WhatsApp builds the preview when the link is pasted.
- **Whether WhatsApp re-reads the same address for a fresh card is unconfirmed.** Test it in G5. If it does not, use a state page in the path (for example `/p/K7Q2/on`), never a query tag. Our reading of Meta's link-preview page, which asks for the page's `og:url` to be "undecorated, without session variables, user identifying parameters", is that clean addresses are safest.
- **Cards meant to be forwarded carry only the plain plan link**, never a personal or organiser link (D-5).
- `plansy.link` in the samples is a placeholder; the domain waits on decision 25.
- **The organiser may @mention friends** when posting. A muted group still alerts the people mentioned. Tilly cannot do this; the organiser's post can.
- **Language.** Each card comes in English or Swahili. The organiser picks once, and it is remembered.

---

## 4. The flows, step by step

Names and places are made up. Taps are estimates.

### 4.1 Organiser who starts on WhatsApp

| # | What happens | Taps |
| --- | --- | --- |
| 1 | In the crew's group someone asks "what are we doing Friday?" Wanjiru opens her chat with Plansy (saved from a past plan or the "Plan on WhatsApp" link) and types: "dinner fri 8 kilimani 6 of us not too pricey" | 1 message |
| 2 | First time only: Tilly's C-WAC notice ("I'm Tilly, Plansy's assistant. I'm an AI…") [Yes, let's plan]. Then, as a separate ask, C-WAR for reminders outside the chat [Yes, use WhatsApp] | 2 |
| 3 | Tilly: "Dinner, Fri 8pm, Kilimani, about KES 2,500 a head. Here are 3 that take 6:" (list) [Use these] [Let Tilly pick one] [Swap one] | 1 |
| 4 | Tilly sends the invite card as its own message: "Forward this to your crew 👇". She forwards it to "Friday Crew" | 4 |
| 5 | Friends tap (4.3). Wanjiru hears nothing until the first reply ("Brian's in"). She can ask "who's in?" any time | 0 |
| 6 | Cutoff: "Cultiva won, 4 in, 2 no answer. Book a table for 6 at 8pm?" [Book] [Pick another] [We'll walk in] | 1 |
| 7 | "Asking Cultiva…" then "Confirmed by Cultiva ✅" + the "It's on" card to forward | 4 |
| 8 | Thursday: Wanjiru gets the day-before reminder as a push if she has the app. In WhatsApp, when she next writes or asks "what's next?", Tilly returns the reminder card to forward (an approved template only if she said yes to C-WAR and it falls inside her 5 capped messages) | 4 |
| 9 | Friday: Brian posts "running late 20" in the group. Wanjiru forwards it to Tilly (E2). Tilly asks "Who's this from?" [Brian] [Achieng] [Other], notes it, and if over 15 minutes offers to tell the venue | 5 |
| 10 | Saturday 10:00: "How was Cultiva? Send me the bill total for the split." She types 14600; Tilly returns the square-up card to forward | 1 message + 4 |

**Total:** 2 typed messages, about 6 decisions and roughly 25 taps, spread over three days. All of it is in WhatsApp. Without Tilly she would type, chase, count, call and work out the split herself.

### 4.2 Organiser who starts in the app

1. Plan tab → **Simple mode**: "Dinner" chip, "Fri 8pm" chip, then "Let Tilly pick" or 2–3 places (4–6 taps).
2. **Send to crew**: WhatsApp opens with the card text filled in. Pick the group, Send (3 taps).
3. Push notifications, not WhatsApp: first reply, cutoff with [Book], "Confirmed", reminder. Each push has a **Send to crew** button for the card.
4. The same plan can be continued on WhatsApp at any time. Wanjiru messages Plansy and Tilly says "Your Friday dinner: 4 in, Cultiva leads" (section 6.2).

### 4.3 Friend: the default (link)

| # | What happens | Taps |
| --- | --- | --- |
| 1 | Sees Wanjiru's message and the card in "Friday Crew". Taps it. The page opens in their browser (Chrome or Safari) in about 2 seconds on 3G (B19: 270 KB first load) | 1 |
| 2 | "Wanjiru's dinner, Fri 8pm. Pick one:" three big buttons with photo, price and travel time. "Can't make it" below. A small line: "Plansy isn't in your group chat. People in this plan see who's in and the vote totals; in a small plan they can tell who picked what." (decision 4) | 0 |
| 3 | Taps "I'm in, Cultiva works". First time on this phone: "Your first name?" Then Done | 1 (+ name once) |
| 4 | "You're in ✅ 4 in so far. Want reminders? [App] [WhatsApp] [No thanks]" | 0 or 1 |
| 5 | Later sees "It's on" posted by Wanjiru in the group. Taps for directions if needed | 0 or 1 |

**Total:** 2 taps and 1 decision. No install, no account, no phone number. **This is the page after G5** (`plan/12` G5, light guest). B19 as built today still asks for a phone number and a code.

### 4.4 Friend who chooses WhatsApp updates

1. After "I'm in", taps [WhatsApp]. WhatsApp opens a chat with Plansy with a short code typed in ("JOIN K7Q2-B4": the plan code plus a code for this guest, valid for a day, so the number is linked to this guest). They press Send (2 taps). Sending opens the chat; it is not yet consent.
2. Tilly sends the C-WAC notice [Yes, let's plan] (1 tap), then the C-WAR question [Yes, use WhatsApp] (1 tap). These are two separate asks, because `docs/legal/07` rule 1 allows one purpose per ask.
3. From then on, the `plan/12` 1.7 set: "It's on", one reminder, and a change if any (at most 3, inside decision 36's ceiling of 4).
4. They can ask "who's coming?" or "what do I owe?", or say "can't make it" in the chat. If they tell Tilly a private need here ("no pork for me"), it is kept as a private answer for this plan only, as C-WAC's note says, and never shown to the group. Saving it to a profile needs C-SEN in the app.
5. STOP ends it. They stay in the plan.

### 4.5 The night, the morning after, and next week

| When | Organiser | Friends |
| --- | --- | --- |
| Day before, 18:00 (plans made ahead) | Push or in-app: the reminder card to post. No app: one WhatsApp template (C-WAR, inside the 5) | **One** reminder only (`plan/12` 1.7): this one, if they took app or WhatsApp updates |
| 45 min before | Push or in-app: "Leave now" | **Only** for plans made the same day (else the day-before one was their reminder) |
| At the table time | "We're here" tap: confirms the night happened (`plan/12` 1.7) | — |
| Running late | Forward to Tilly, or friends tell Tilly in their own chat | — |
| Next morning 10:00 | "How was it?" Split card. Recap card with "Add your photos and a Take" | Through the recap link: a Take in one minute (B30) |
| The Thursday after | **"Same crew this Friday?"** inside the Thursday ideas message (decision 14), only for those who said yes to it | — |

---

## 5. Where each other path fits

| Path | When it is used | How the person gets there |
| --- | --- | --- |
| Friend's own WhatsApp 1:1 | A friend wants reminders without the app | [WhatsApp] after "I'm in" (4.4) |
| Plan group (C) | A crew asks for "Tilly in the group", ≤ 8 people. Birthdays, office outings, trips that make a group anyway. Paid (Plus Group or the KES 99 pass, decision 36). **Only after the test, the badge and the advocate** | Organiser taps "Make a WhatsApp group for this plan". Each friend joins by their own yes (C-WAG) |
| D (desk in the crew's own group) | Only the March hand-run test, never in code | The desk asks every member first (C-WAG-T) |
| E1 "We decided in the chat" | The crew decided in WhatsApp (a poll, or "Mama Rocks it is") | The organiser tells Tilly, or taps it in the app. Tilly books and runs the night |
| E2 "Forward to Tilly" | Something in the group changes the plan: late, out, +1 | Organiser forwards that one message |
| E3 Flows | V1: organiser set-up in one form; a friend's private note | Opens from Tilly's 1:1 message |

---

## 6. Tilly everywhere: app, web links and WhatsApp

### 6.1 One Tilly, one plan, three places

**The rule: the plan is the memory.** Tilly's knowledge of a plan lives in the plan record: who's in, the options, the vote, private needs, the booking and the log. It does not live in any one chat. Every surface reads and writes the same record. So a person can start anywhere and continue anywhere.

**Chats are not merged across surfaces.** WhatsApp messages are kept 30 days (C-WAC). App Ask texts are kept 90 days (B28). Each stays where it was said; only its effect on the plan is shared. That keeps each consent honest.

| Surface | Who it is for | What Tilly does there | What it costs to run | What is allowed (Meta, Apple, Google, Kenya) | How it feels |
| --- | --- | --- | --- | --- | --- |
| **App** (iOS, Android) | Members, organisers who plan often | Everything: Ask, Tilly chat, "Plan with Tilly", Tilly's picks in a plan, booking, the night, Takes. Push for updates. **Send to crew** cards | Model only, under KES 1 a plan (decision 33) | Apple 5.1.2(i): ask permission before personal data goes to a third-party AI host (D-9). Apple 1.2 / 4.7 and Google Play: a "Report this answer" control on Tilly's answers. C-NOT for push | Richest. Needs an install, which most friends will not do for one dinner |
| **Web link** (plan page, no install) | Every friend; organisers without the app | One-tap RSVP and pick, private needs, "It's on", directions, calendar. Tilly's picks shown as "Tilly's pick". Ask about this plan's places (B28 gives web guests 20 Asks a day) | Model only | Light guest data: first name and a browser token (`plan/12` 1.4). 18+ rule. The cookie note | Fastest for friends. Opens in the phone's browser, not inside WhatsApp |
| **WhatsApp 1:1** (people number) | Organisers who live in WhatsApp; friends who opt in | Plan from one message, buttons and lists, ready-to-send cards, Book, reminders, Forward to Tilly, split. **Plans and going out only**: off-topic gets one polite line (Meta's AI rule) | About KES 8 a plan (organiser), about 25 with every friend | Meta: the person writes first; templates outside 24 hours; AI incidental to the service; STOP honoured. Kenya: C-WAC, C-WAR | Most natural in Nairobi. Feels like texting a helpful friend |
| **WhatsApp Plan group** (later) | Crews that ask, ≤ 8 | Runs the plan in the group by numbered replies; private things in 1:1 | About KES 40 a plan | Blue tick; C-WAG each; filter; delete after 48 hours (decision 36) | "Tilly in the room". Only for some |

### 6.2 How a person moves between them without losing the plan

**The join key is the phone number.**

- App sign-in is by phone code (decision 5).
- A WhatsApp message arrives from a number that WhatsApp has already verified.
- A web guest can add a number when they choose WhatsApp updates.
- Plansy stores numbers hashed for matching (`services/whatsapp` privacy rules).

| Hand-off | How it works | Sign-in needed? |
| --- | --- | --- |
| App → crew's WhatsApp group | **Send to crew** opens WhatsApp's picker with the card text | No |
| WhatsApp group → web page | Tap the link. The card shows the plan's state | No: first name only |
| Web page → friend's WhatsApp 1:1 | [WhatsApp] after "I'm in" opens a chat with "JOIN K7Q2-B4" (plan code plus a one-day guest code). Sending it opens the chat and links that number to this guest; Tilly then asks C-WAC, and C-WAR for reminders | No: the WhatsApp message proves the number |
| Web page → app | "Get the app" after the lock (B19 W4). After install, signing in with the same phone number brings their plans. **No paid deep-link service needed** | Phone code, once |
| Link tapped with the app installed | The plan address is an **app link** (iOS Universal Links, Android App Links): the app opens on the plan. Otherwise the web page opens. **Test from inside WhatsApp on real phones** (unconfirmed) | No |
| App ↔ WhatsApp 1:1 for the organiser | Same phone number: when Wanjiru messages Plansy, Tilly sees her open plans and says "Your Friday dinner: 4 in". In the app, the plan shows "Also on WhatsApp" | No |
| WhatsApp 1:1 → web page | **Personal signed links** (D-5), with strict rules. (1) Sent only in their own message, marked "Your own link, don't forward"; **cards meant for the group always carry the plain plan link**. (2) Opening the link does nothing by itself (WhatsApp's preview robot also opens it). The person taps "Yes, I'm Brian", and only that ties the link to this one browser; a second browser gets "Join as yourself". At that moment the person also gets "Was this you?" in their own WhatsApp chat; a No undoes the tie and any changes made through it. A signed link can never mark the person out (`plan/12` 1.4, name chips). (3) It never gives organiser rights. Organisers run a plan in the app, in their WhatsApp chat, or on the web after a phone code (decision 5). (4) **Private answers can be added through it but never read back.** To see saved private answers, the person confirms in their own WhatsApp chat: "Your plan opened in a new browser. Was this you?" [Yes] [No]. A No resets the link. (5) One plan, 7 days, no profile. B39 checks it | No |
| Any surface → the night | Reminders go to wherever the person said yes: push, WhatsApp, or the organiser's card | — |

**What is not merged:** a person's app taste profile is never used in a WhatsApp chat unless they are the same signed-in person. Private needs said in one plan stay in that plan (C-WAC note).

### 6.3 Default channel for each person

| Person | Default | Second choice |
| --- | --- | --- |
| Organiser, has the app | App, with **Send to crew** | WhatsApp 1:1 (same plan) |
| Organiser, no app | **WhatsApp 1:1 with Tilly** (from a "Plan on WhatsApp" link or a past card) | Web, after a phone code (decision 5), no install |
| Friend | **Web link** from the crew's group | WhatsApp updates (opt-in), then the app |
| Friend with the app | The app opens from the link (app link) | Web |
| Venue | Venue number (G7) or the desk (GD-18) | Organiser's own WhatsApp with Tilly's text |

### 6.4 Build order (fits `plan/13` waves and the held group loop; no code now)

| When | What | Where it sits |
| --- | --- | --- |
| **Wave 0, to 6 Dec** | G0 spec takes in this design. Prototype v2 adds the relay cards, "Plansy isn't in your group" line, and the WhatsApp start screen | G0 (B49); D9 prototype |
| **Wave 1, 7–20 Dec** | Paper pilot (stage A: 11 and 18 Dec, and a third weekend in early January as `plan/13` sets): the founder, as Plansy's desk, chats 1:1 with organisers from the desk phone, by hand (allowed). He says he is a person from Plansy, not an AI (as C-WAG-T and `plan/12` 10.1 do). He sends ready-made cards and counts friend taps. **This tests the default path before any code** | `plan/12` 10.1 |
| **Wave 2, 21 Dec–10 Jan** | G5: the one-tap page, a link card that shows the plan's state, the "Plansy isn't in your group" line, [App] [WhatsApp] after "I'm in". G6: **Send to crew** on every plan card and push. App links on the plan address (needs the domain, decision 25). Test them from WhatsApp on 2 iPhones and 2 Androids | G5, G6 (+1.5 days) |
| **Wave 3, to 17 Jan (alpha)** | The default path works end to end **with no WhatsApp number at all**: the organiser posts the cards | Alpha |
| **Wave 4, 18 Jan–14 Feb** | G7 (venue side), then **WG2 organiser side first**: plan from one message, the cards as forwardable messages, Book, reminders, Forward to Tilly, signed links. Then the friend's opt-in chat. 14 Feb gate: live number or test number | G7, WG2 (+1 day); B39 checks signed links (+0.5) |
| **Beta, March weekends** | WG-T hand-run Plan group test, compared against default-path crews (D-10) | WG-T |
| **V1** | WG5 Plan groups if the test passes, the badge comes and the advocate agrees. Flows polish (D-8) | WG5 |

**Extra build: about 4.5 agent-days** inside existing workstreams (estimates):

- the cards and Send to crew in G5 and G6: 1.5 days;
- app links (the link files for iOS and Android, and tests on real phones from WhatsApp): 0.5 days. These need the domain (decision 25) and the Apple account;
- Forward to Tilly and signed links in WG2: 1 day;
- the B39 check of signed links: 0.5 days;
- Swahili card texts and templates: 0.5 days. Swahili consent texts are V1 (`docs/legal/07` rule 5), and `plan/13` puts the Swahili app screens in phase 3, so Swahili cards in the beta are a choice (D-11).
- the `docs/legal/07` lines and the prototype screens: 0.5 days.

These are estimates. No new workstream.

---

## 7. Making it stick

| Habit step | Design | Measured by (`plan/13` P marks and `plan/12` pilot marks) |
| --- | --- | --- |
| **Trigger:** "what are we doing Friday?" in the group | The organiser's chat with Plansy is pinned or saved after the first plan. The Thursday message (decision 14, opted-in only): "Same crew this Friday? Reply YES and I'll start it" | Share of plans started from the WhatsApp 1:1 or the Thursday message |
| **Action:** as small as typing in the group | One message to Tilly, or 4–6 taps in Simple mode. "Same as last time" fills it | Time to share; taps (B48 2.2) |
| **Friends' action:** one tap | First name once; the browser remembers them next time | P2: share of plans where a friend taps; time to first answer |
| **Reward in public** | The "It's on, booked ✅" card in the crew's own chat, posted by the organiser | Share of plans with "It's on" posted |
| **The night happens** | Reminders, leave-now, "We're here" | Nights confirmed |
| **Something stays open** | Split card, recap with photos and Takes, "Did you go?" | Recaps opened; Takes |
| **Investment** | The crew is remembered (the people who tapped), with favourite areas and budgets. The next plan is faster | **Same crew plans again within two weeks** (`plan/13` test) |
| **Rotation** | "Brian, your turn?" on the recap card, only if the crew turns it on. Later, not in the MVP (D-11) | Second organisers per crew |

**Things that would kill the habit:**

- posting into the group for the organiser without being asked;
- more than 4 messages to a friend;
- asking friends for phone codes;
- "install the app" before they can vote;
- Tilly answering off-topic questions and getting the number restricted.

---

## 8. Every case

| Case | What happens | Path |
| --- | --- | --- |
| **Friend without WhatsApp** | The organiser sends the same link by SMS, iMessage, Telegram or email. The page works in any browser. Reminders: the app or the organiser's card | A |
| **Friend without the app** | The default. Nothing to install | A |
| **Organiser without the app** | Plans with Tilly on WhatsApp (B), or on the web plan page from a link | B |
| **iPhone** | The web page and cards work the same. Push needs the app; web push only if the page is added to the home screen [bg]. App Clips not used (D-7). The optional in-app browser WhatsApp is building must not break sign-in, so the page keeps its token in the page and does not rely on shared cookies | A, B |
| **Android** | Same page. Push in the app, or web push in Chrome after a yes. Instant Apps no longer exist | A, B |
| **Low data or an old phone** | Page under 300 KB, text first (B19). WhatsApp 1:1 uses almost no data | A, B |
| **Group bigger than 8** | The default path works up to 40 (`04` link rules). Plan groups are not offered above 8 | A, B |
| **Group bigger than 40** | It is an event: the party page (`09`) | — |
| **A member will not consent to anything** | They tap the link with a first name only, or say nothing, and the organiser counts them in by name (named guest, `plan/12` 1.4). No WhatsApp chat, no Plan group. One person's No never blocks the others | A |
| **Someone joins mid-plan** | They tap the same link: "Cultiva, 8pm, 5 going. In?" One tap. The head-count rule applies. Tilly tells the organiser; a change of 2 or more is sent to the venue after one tap | A |
| **Someone drops out mid-plan** | "Can't make it" on the page, in their 1:1, or the organiser forwards it (E2). Same head-count rule | A, B, E2 |
| **Organiser goes quiet** | `plan/12` rules: the cutoff picks the leader; the hold is kept or released by K14; K9 asks a **reachable** friend to help book. On the default path most friends are light guests and not reachable, so often nobody can be asked: the card then shows walk-in places (`plan/12` section 9, row 5). Friends who took WhatsApp updates or the app make K9 possible. Tilly nudges the organiser once | B |
| **Organiser drops out** ("can't make it" or deletes the account) | The role passes to the co-organiser, else the first member who joined (`plan/12` 1.4). The new organiser gets the cards | A, B |
| **Several plans in one group** | Each plan has its own code, link and card. In the 1:1, Tilly asks "Friday dinner or Saturday party?" when unclear. Cards always name the plan | A, B |
| **Several organisers in one group** | Each has their own chat with Tilly. A friend may be in two plans; the page shows only the one they tapped | A, B |
| **Kiswahili and Sheng** | Tilly reads English, Swahili and Sheng and answers in the person's language (`07`). Cards in English or Swahili, chosen once by the organiser. Templates submitted in both. Sheng is read, not written. WG2 scope evals cover all three | B |
| **Muted group** | The card may go unseen. The organiser can @mention people when posting; mentions reach people in a muted group. Friends who took WhatsApp updates or the app get their own reminder | A |
| **STOP and opt-out** | STOP in any 1:1 chat ends WhatsApp messages for every plan; Tilly confirms once. The person stays in the plan by link. The organiser cannot STOP for someone else. Plan group: leave, or STOP, and Plansy removes them | B, C |
| **Withdrawing consent on the web** | "Stop updates" on the page; delete my guest answers (privacy notice) | A |
| **Blue tick not granted** | Nothing in the default path needs it. Plan groups stay unavailable. Plus Group sells "Tilly runs it for you" in 1:1 (decision 36, B-12) | A, B |
| **Meta restricts or bans the people number** | The default path keeps working: cards are the organiser's own messages, the page is ours. Reminders fall back to push and the organiser's card. The venue and Plan-group numbers are separate (B48). Status banner in the app. **A WhatsApp-only organiser** carries on in the web app after a phone code (decision 5): the plan is there, with every card. No special organiser link is sent | A |
| **Meta refuses a template** | Inside 24 hours: a normal reply. Outside: the organiser's card | A, B |
| **Message costs climb** | Friends default to the link (KES 0.1 a plan); WhatsApp only where someone asked; caps; push first; the cost meter and the "Unit check" breaker (`plan/03` 7) | All |
| **1,000 free replies used up** | Replies cost about KES 0.52 each (reported). Caps hold. Budget redone (WG7) | B |
| **Someone asks Tilly off-topic on WhatsApp** | One polite line pointing back to plans, and how to STOP (`services/whatsapp` scope guard). Never a general assistant (Meta's AI rule) | B |
| **The night itself** | Reminder, leave-now, directions, running late, "We're here" | All |
| **Recap and "plan again"** | Morning after: split card, recap card, Take prompt. Thursday: "Same crew this Friday?" only inside the Thursday ideas message, to people who said yes (decision 14) | All |
| **Under 18** | The 18+ rule holds on every surface (terms of use; C-WAC's 18+ line). Tilly refuses plans for under-18s | All |
| **A signed link is forwarded** | Nothing happens on opening. The first browser that taps "Yes, I'm Brian" is tied to it; others see "Join as yourself". Saved private answers cannot be read through the link; the real Brian gets "Was this you?" in his WhatsApp chat, and a No resets the link. No organiser rights; one plan, 7 days (D-5) | B |
| **Two people share one phone** | Each can join on the page by first name. WhatsApp updates go to the number's owner only | A |
| **Organiser started in the app, continues in WhatsApp** | Same phone number, same plan. Tilly picks it up (6.2) | A, B |
| **Web guest installs the app later** | Signs in with the same phone; plans appear | A |
| **Link tapped with the app installed** | The app opens on the plan if app links work from WhatsApp; else the page with "Open in app" (test) | A |
| **Crew already voted with a WhatsApp poll** | "We decided in the chat" (E1): the organiser tells Tilly the winner; Tilly books | E1 |
| **Friend writes private things in the group** ("no pork for me") | Plansy never sees it. If the organiser forwards it, Tilly uses only the logistics in it (here: none), does not keep the text (it is blanked from the chat log once read) and replies "Ask Achieng to add it on the plan page, where only she sees it". On the page the friend's own private answer needs a one-plan consent (to add, section 9.2) | A |
| **The organiser's 5th WhatsApp plan in a month** | Free 1:1 planning is capped at 4 plans a month per organiser (decision 36). The 5th: Tilly says so plainly and gives a link to run it in the app or on the web, with the same cards; later, Plus Group | B |
| **A 9th person wants to join a Plan group** (later) | The group is full at 8. They join the plan by the link and get updates in their own chat or the app; Tilly says so in the group once | C |
| **Venue uses Meta's own business agent** | Our booking agent may get answers from a bot. G7's reader must handle it; test | — |
| **A crew wants Tilly "in the group"** | Offer the Plan group if available (C); else explain plainly: "WhatsApp doesn't let Plansy into your group. Post this card and I'll do the rest." | C |

---

## 9. Changes to other files

### 9.1 Applied in this branch (they follow decision 36 and `plan/12` section 8)

| File | Change |
| --- | --- |
| `docs/product/07` rule 9 | Adds the decided exception: a Plansy-made Plan group, joined by each member's own yes (decision 36, B-9) |
| `docs/product/07` section 1 | WhatsApp line: free planning in 1:1 chats with the caps of decision 36 |
| `docs/product/07` section 2 | "Where": on WhatsApp Tilly works beside the crew's group, never in it; the Plan group is the only exception |
| `docs/product/11` Platforms | WhatsApp row: buttons and lists in 1:1 chats only; never in a crew's own group |
| `docs/product/11` F-12 | Plan from one message (decision 36); friends join with JOIN from the plan page (`plan/12` 1.4) |
| `docs/product/04` step 2 | Plansy never joins, reads or posts in the crew's own group; the organiser posts the lines |

### 9.2 Proposed (need Nilay's answer in section 10, or belong to a held workstream)

| File | Proposed change | Decision |
| --- | --- | --- |
| `docs/product/04` (G0 rewrite) | Step 2 Invite becomes "Send to crew" with the card. The default path from section 3. E1 "We decided in the chat" and E2 "Forward to Tilly" as named steps | D-1, D-4 |
| `docs/product/07` | New short section "Where Tilly lives": the table in 6.1, "the plan is the memory", the hand-off rules in 6.2. "Report this answer" control. Third-party AI permission | D-1, D-9 |
| `docs/product/11` | Web guest W1: first name only, one tap (already in `plan/12` G5). Ready-to-send cards on the decided screen, the reminder and Square up. The WhatsApp start screen. "Plansy isn't in your group chat" line | D-1, D-2 |
| `plan/12` G5 | A link card that shows the plan's state; "Plansy isn't in your group" line; [App] [WhatsApp] [No thanks] after "I'm in" (+0.5 day) | D-2 |
| `plan/12` G6 | **Send to crew** on every plan card and organiser push (+1 day) | D-1 |
| `plan/12` G7 | Reader test: venue replies that come from a venue's own bot (Meta Business Agent) | — |
| `plan/12` WG2 (7.4 row) | Organiser side first: plan from one message, forwardable cards, Book, reminders, Forward to Tilly, signed links. The friend's opt-in chat second (+1 day) | D-3, D-4, D-5 |
| `plan/12` 7.4 and 10.1 | WG-T moves from stage A to the March beta weekends, as `plan/13` already says | — |
| `plan/12` WG5 | Unchanged rules. Add: offered only to crews of ≤ 8 who ask; the default path stays available inside every Plan group | D-10 |
| `plan/12` 1.7 | "A line the organiser posts" becomes a one-tap card with **Send to crew**. The capped sets stay as they are | D-1 |
| `docs/product/16`, `17` | Rule 9 there still has no exception; add the Plan group and WG-T lines as in `07` (G0 owns these files) | — |
| `plan/13` V3 | Add "ready-to-send cards" and app links to the link promise | D-1 |
| `plan/13` V8 | Reword: "Tilly beside the group: plan from one message in a 1:1 chat, ready-to-send cards for the crew's group, Book, reminders". Cut line: keep the organiser's side; the friends' 1:1 vote chat is what gets trimmed | D-3 |
| `plan/13` V9 | Add the comparison with default-path crews to WG-T | D-10 |
| `docs/legal/07` | C-WAC: a line on forwarded messages ("If you forward me a friend's message, I use it only for this plan's logistics, and I don't keep its text"). A new one-plan consent for a light guest's private answers on the plan page (diet, faith, allergies), since C-SEN is for account profiles (WG3). C-WAG-T's scope line: the test now runs on the March beta weekends (`plan/13`), not stage A. The signed link note. A permission line for third-party AI in the app if the model host is a third party (Apple 5.1.2(i)). The light guest's notice on the plan page ("Plansy isn't in your group chat") | D-4, D-5, D-9 |
| `docs/legal` advocate questions | Is forwarding a friend's group message to Tilly lawful processing on the organiser's word? Is a WhatsApp-proven number enough to sign someone into a plan? | D-4, D-5 |
| Prototype (`design/prototype-v2`) | Add: the cards and Send to crew (decided screen, reminder, split); the friend's one-tap page with the "isn't in your group" line; a WhatsApp chat mock of 4.1 | D-1 |
| `services/whatsapp/GO-LIVE.md` | Templates to add: forwardable reminder and "It's on" texts for the organiser, in English and Swahili | D-3 |

---

## 10. Decisions for Nilay

| # | Question | Options | Recommendation |
| --- | --- | --- | --- |
| **D-1** | What is the default way Tilly works with a crew on WhatsApp? | (a) **"Tilly beside the group"**: the organiser plans with Tilly (app or WhatsApp 1:1); the crew gets one link; Tilly hands the organiser ready-to-send cards. (b) Tilly in a 1:1 chat with every friend by default (B48's forwarded JOIN message). (c) The Plan group by default | **(a).** Cheapest (about KES 0.1–8 a plan), no badge, works for any group size, and keeps Tilly out of the friends' chat, which is the comfort answer. (b) stays as the friend's opt-in; (c) stays as decided in 36 |
| **D-2** | Which link leads the message the organiser posts? | (a) **The web link** (one tap, no business chat); WhatsApp updates offered after "I'm in". (b) The wa.me JOIN link first, as in B48 3.3. (c) Both side by side | **(a).** Two taps instead of four or more, no consent screen up front, and no cost. `plan/12` 1.4 already puts "Get updates on WhatsApp" after "I'm in" |
| **D-3** | WG2 (free WhatsApp 1:1): which half is built first, and kept if WG2 is trimmed? | (a) **Organiser side first**: plan from one message, ready-to-send cards, Book, reminders, Forward to Tilly; then friends' opt-in chat. (b) As `plan/13` version 2's cut line: JOIN and one-tap answers for friends; no start from one message | **(a).** The organiser is the one who makes it a habit, and their chat is cheap. Friends already have the link. This reverses `plan/13`'s trim of "start from one message" |
| **D-4** | "Forward to Tilly": may the organiser forward a friend's message from the group to Tilly to update the plan? | (a) **Yes, for logistics only** (late, out, +1, head count). Tilly asks who it is from. It never stores diet, faith or health details from a forward. A line goes in C-WAC, and the advocate is asked. (b) No | **(a).** It is the most natural WhatsApp habit and keeps Tilly out of the group. Ask the advocate in January |
| **D-5** | Signed personal links: may a link Tilly sends in someone's WhatsApp chat sign them into that plan without a phone code? | (a) **Yes, with the five rules in 6.2**: sent only in its own "don't forward" message (cards for the group always carry the plain link); nothing happens until the person taps "Yes, I'm Brian", which ties it to one browser; never organiser rights; private answers can be added but read only after "Was this you?" in their own WhatsApp chat, and a No resets the link; it can never mark the person out; one plan, 7 days; checked by B39. (b) No: always a first name, or a code for private fields | **(a).** WhatsApp has already proven the number; asking for a code again loses people. The rules keep a forwarded link from exposing anyone |
| **D-6** | "Plan again" nudges on WhatsApp | (a) **Only inside the Thursday ideas message** (decision 14), for people who said yes to it. (b) A separate "Same crew again?" message after each night | **(a).** No extra marketing message, no extra quality risk to the number |
| **D-7** | iOS App Clip or Android Instant App for the plan link | (a) **No**: the web page is lighter and works on every phone; Instant Apps are gone; App Clips need the Apple account and are unproven from WhatsApp. (b) Build an App Clip after launch | **(a)** now. Revisit after launch only if iPhone friends drop off at the web page |
| **D-8** | WhatsApp Flows (in-chat forms) | (a) **V1 polish**: the organiser's set-up form and a friend's private note, 1:1 only, after verification. (b) In the beta | **(a).** Buttons and lists cover the beta; Flows need verification and add build time |
| **D-9** | App store rules for Tilly in the app | (a) **Add a "Report this answer" control** (Google Play requires it; Apple 1.2 and 4.7 expect it), and **ask permission before Tilly's first answer** if the model host is a third party (Apple 5.1.2(i)); a new consent row in `docs/legal/07`. (b) Self-host the model so (a)'s permission is not needed | **(a)**, whatever the host. The cost is small, and it keeps both stores happy. Pairs with decision 33 |
| **D-10** | The March Plan group test (WG-T) | (a) **Keep the two arms as decided, and compare against crews on the default path the same weekends.** Add one pass mark: Plan-group crews book at least as often as default crews and no more than 1 in 10 mute or leave. (b) Keep WG-T as written | **(a).** Otherwise a pass would not show that the group beats the cheaper default |
| **D-11** | Swahili cards in the beta, and crew rotation ("Brian, your turn?") | (a) **Swahili cards and templates in the beta** (short texts, about 0.5 days; consent texts stay English until V1); rotation later. (b) English only until the Swahili screens in phase 3 | **(a).** The card is what the crew reads; Swahili there costs little and helps reach. Rotation waits for pilot data |

**Already decided and unchanged:**

- No unofficial WhatsApp tools (decision 36).
- Plan groups: paid, tested by hand first, built in V1 only with the badge and the advocate's yes (decision 36).
- Free Tilly in 1:1 chats with caps (decision 36).
- Simple mode is the default (decision 36).
- In / Maybe / Pass in the open vote (decision 17).
- Thursday ideas on WhatsApp for those who opted in (decision 14).
- Booking always needs the organiser's tap (`07` rule 1).

---

## Sources

All facts, with links and dates, are in `knowledge/research/2026-11-30-whatsapp-group-agent.md`. Its section 8 lists what could not be confirmed. The most important open checks:

- whether the business counts in the 8;
- what the group webhook really delivers;
- Meta's own Kenya rates;
- app links tapped inside WhatsApp;
- whether link previews are cached per address;
- the exact current wording of Meta's AI clause.
