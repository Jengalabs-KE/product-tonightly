# Audit: the group flow, a Simple mode, and Plansy inside WhatsApp groups

30 Nov 2026. Workstream B48. Product audit, not a decision. The founder decides (section 7).

**The founder's ask:** "I don't know how practical it is for this group flow to work. We need simple options. An agent in WhatsApp can decide for us: a group is created, or they add the agent to their group, and the agent takes the process from there. So it is not a headache and easy to manage." And: "That can be a paid feature."

**Founder's addition (same day):** "For WhatsApp, on the free plan, if feasible, you can have it as a chat, but on paid it can be in a group. Research if it will be useful, and it should handle the whole suggestion and group flow." Folded in below: free = Tilly in 1:1 WhatsApp chats running the whole flow (section 3.3, Free mode); paid = Tilly in a WhatsApp group (section 3.3, Group mode); where a link is still needed (3.4); usefulness research and a verdict (section 5.3).

**Builds on, does not repeat:** the Reaper review (`docs/REAPER-2026-11-30-group-loop-and-personas.md`: the organiser decides, the vote is an extra) and the group loop build-out (`plan/12-group-loop-build-out.md`: GD-1 to GD-15, the state machine, the ten Nairobi nights, the pilot pass marks). Both are drafts in the checkout and are referenced here, not edited. This audit changes one thing they said: `plan/10` section 8 rules out messages from the Plansy number into a crew's WhatsApp group. Section 3 proposes a narrow, consent-based exception.

---

## 1. Short answer

1. **The flow in `docs/product/04` is not practical as written.** It asks an organiser for about 30 taps and 12 decisions, and a friend for about 18 taps and 8 decisions. Real crews give the organiser 1 minute and each friend 1 tap. `plan/10` already fixes most of this. One step more is needed: a **Simple mode** that is the default for every new plan (section 2).
2. **Plansy cannot be added to a crew's existing WhatsApp group.** Meta's official API does not allow it. A business number can only **create its own group and invite people by link**, with at most **8 participants**, and only if the number has the **Official Business Account** badge (blue tick). Buttons and lists do not work in groups. Every message we post is charged per person who receives it (section 3.1, with sources).
3. **So the founder's split works, with one change.** **Free: Tilly runs the whole plan in 1:1 WhatsApp chats**, with the organiser and with each friend who taps "vote on WhatsApp". Feasible today, no badge needed. **Paid: Tilly in a group**, but it must be **a group Plansy creates for the Plan** (the crew joins by link), not the crew's own group. That needs Meta's badge, so it is V1 at the earliest (section 3.3).
4. **Privacy works only with each member's own yes.** Each person joins the Plan group themselves after a notice; Plansy acts only on messages addressed to it and drops the rest unread (section 4).
5. **Cost and price:** about KES 10–30 a plan in free mode and about KES 30–40 in group mode, almost all of it WhatsApp fees; the AI model is under KES 1. A crew doing 3 plans a month costs about KES 100 in group mode against a Plus Group price of KES 799 (section 5).
6. **Worth building? Free 1:1 mode: yes. Paid group mode: test first.** There is no hard evidence that crews will join a business's group; Meta AI is already free inside every WhatsApp group; and the badge may not come. Test it by hand in the pilot before building (section 5.3).

---

## 2. Practicality audit and Simple mode

### 2.1 Real life in Nairobi

One person plans. One or two reply. The rest say "I'm in" in the WhatsApp group and ask "where are we going?" on the day. Someone joins at 6pm. The `plan/10` walks found voting decided only 2 of 10 nights. Every extra screen loses people.

### 2.2 Taps and decisions per person

Reasoned counts, from opening the app or the link. "Decisions" are choices the person must think about. These are estimates to check in the pilot (`plan/10`, section 9.4, marks 5 and 6).

| Person | `04` as written | `plan/10` (GD-1 to GD-15) | **Simple mode** (proposed) | **WhatsApp: free 1:1 chats, or paid Plan group** (section 3.3) |
| --- | --- | --- | --- | --- |
| **Organiser** | About 30 taps, 12 decisions: occasion, day, time slider, deadline, invite source, private needs (3), suggestions, votes on 6 places, confirm time, lock, Book | About 11 taps, 5 decisions (8 to share, about 3 to lock and book) | **4 to 6 taps, 2 decisions:** when, and "these 2–3" or "Tilly picks". Then one Book tap | **One message to start ("start our planning session…"), 1 forward, 2 decisions,** then one Book tap. Same in both modes |
| **Keen friend** | About 18 taps, 8 decisions: name, phone, code, availability, private needs, a suggestion, votes on 6 places | 3 to 6 taps, 2 to 3 decisions | **1 to 2 taps, 1 decision** ("I'm in, option B") | Free: **send JOIN, then 2 taps** (In, a place). Group: **1 message** ("2") |
| **Silent friend** | About 6 taps before anything counts (name, phone, code); most drop out here | 0 or 1 tap | **0 or 1 tap** (counted in by the organiser, or one tap) | **0** (the organiser counts them in by name) |
| **Late joiner** | About 6 taps (code), and cannot vote after the lock | 1 tap | **1 tap** ("I'm in"), head count goes up | Free: **send JOIN, 1 tap**. Group: **join by link (consent step), then "in"** |

**Verdict:** `04` is built for a fair vote among six engaged people. That crowd does not exist on a Friday. `plan/10` makes the flow survivable. Simple mode makes it **faster than typing "Mama Rocks, 8pm, who's in?" in the group**, which is the bar the Reaper review set for the organiser.

### 2.3 Simple mode

A preset on top of the `plan/10` state machine, not a second engine. It is the **default for every new plan**. "More options" opens the full Huddle.

**Organiser, four steps:**

1. **What and when.** One occasion chip ("Dinner") and one time chip ("Fri 8pm"). "Same as last time" fills both.
2. **Options.** Either pick 2 or 3 places (from Tilly's shortlist, search or a pasted link), or tap **"Let Tilly pick"**: Tilly picks one place that fits everyone's hard limits, and the plan becomes RSVP only (shape D in `plan/10`).
3. **Share.** One message into the group: "Dinner Fri 8pm. Pick one: A) Mama Rocks B) Cultiva C) About Thyme. Tap: [link]".
4. **Book.** At the cutoff the leading option wins (`plan/10` T4, GD-2). The organiser gets "Mama Rocks won, 4 in. Book a table for 5?" and taps once. The booking agent does the rest (GD-0a).

**Friend, one step:** the link opens to the three options. One tap is both the RSVP and the vote ("I'm in, B works"). "Can't make it" is the only other button.

**Rules that stay on, unseen:** allergy, diet, faith and age limits from profiles still filter options (`04` hard filters). Budgets set in a profile still apply privately. The organiser can still "Just pick" (GD-1) and it is shown honestly (GD-14).

### 2.4 What happens to each step of `docs/product/04` in Simple mode

| `04` step | Simple mode | Where it goes |
| --- | --- | --- |
| 1. Create | **Kept**, one screen | |
| 2. Invite | **Share link only.** Contacts, keycode and join approval hidden | "More options" |
| 3. Occasion and time | **One time, no slider.** Friends cannot propose times; "Can't make that time" is the friend's way out. No overlap screen | Full Huddle (shapes B and C) |
| 4. Private needs | **Hidden in the plan.** Profile limits apply silently. The organiser may set one shared budget chip | Full Huddle |
| 5. Suggest | **Hidden.** Organiser's 2–3 or Tilly's. Friends get a small "Suggest another" link, off by default | Full Huddle |
| 6. Vote or swipe | **One tap: pick one option.** No Maybe, no Pass, no swipe | Full Huddle |
| 7. Deadline and lock | **Fixed cutoff, leading option wins** (GD-2). No quorum, no extension. Organiser can lock any time | |
| 8. Decision | **Kept** (the decided screen) | |
| 9. Booking | **Kept**, one Book tap | |
| 10. Re-plan when full | **Runner-up offered with one tap.** The 10-minute re-vote is hidden | Full Huddle (`plan/10` T21) |

**What "the agent decides for us" means here:** "Let Tilly pick" is the honest version. Tilly proposes; the organiser's tap locks it. Tilly never locks or books on its own (`07` rule 1).

---

## 3. WhatsApp modes: free 1:1 chats and paid group

### 3.1 What Meta allows (checked 30 Nov 2026)

| Question | Answer | Source |
| --- | --- | --- |
| Can a business number **be added to a crew's existing group**? | **No.** The business number that creates a group is always its creator and admin. People join only by an invite link or an approved join request; the business cannot add people, and nothing lets a crew add a business to its own group. | Meta, Groups API overview and Group management reference [1][2] |
| Can a business **create a group**? | **Yes**, through the Cloud API Groups API: up to 10,000 groups per number, one business per group. | [1][3] |
| **Who can use it?** | Only numbers with an **Official Business Account** (OBA, the blue tick). Not WhatsApp Business app numbers, not numbers on Multi-solution Conversations. | [1][3] |
| How hard is the OBA badge? | Needs Meta business verification first, then a "notable" display name, judged mainly by press coverage. Meta decides alone; approval is not guaranteed. A sub-brand can apply as "X by Notable-Name". | Meta OBA page and provider guides [6] |
| **Group size** | **8 participants** at most. Meta's page does not say whether the business counts in the 8; plan for 7 friends plus Plansy until tested. | [1] |
| How people join | Invite-only. We send the link (an approved "group invite link" template exists) and each person chooses to join. Join requests can be approved by the business. | [3][2] |
| Can we **remove people or close the group**? | Yes: remove participants; delete the group (removes everyone, Plansy included). No documented way for the business just to leave. | [2] |
| **Message types in groups** | Text, media, text and media templates. **Interactive messages (buttons, lists) are not supported in groups.** Calling, disappearing and view-once messages are not supported. Messages cannot be edited or deleted. | [1] |
| **Polls** | No poll message type in Meta's official Cloud API docs. Poll "APIs" sold online run on WhatsApp Web automation, which breaks WhatsApp's terms and puts the number at risk. **Do not use them.** Votes in a group must be numbered text replies ("reply 1, 2 or 3") or a tap on our link. | Search of Meta docs; third-party pages [7] |
| Does the business **see every message** in the group? | The docs list "receive group messages" and show a plain participant message arriving by webhook with a `group_id`, with no mention or reply condition. **Assume every message posted reaches our webhook.** | [4] |
| **Pricing** | Charged **per delivered recipient**: one post to a group of 6 is up to 6 charges, at the 1:1 rate for each person's country. **From 1 Oct 2026** utility templates are billable even inside the service window, and free-form replies are free only within a **1,000-message monthly free tier per number, shared with 1:1 replies**. | Meta, Groups API pricing [5] |
| Kenya rates | Reported: utility and service about **US$0.004 (KES 0.52)** per delivered message; marketing about **US$0.022–0.025 (KES 3–3.3)**. Not confirmed on Meta's own card; check before launch. | Kenyan press and Tech-ish, Aug–Oct 2026 [8] |
| **AI policy since 15 Jan 2026** | The Business Solution Terms bar general-purpose AI assistants where the AI is the main product. Task-specific business bots (support, bookings, notifications) are allowed. A plan runner that only handles one Plan fits, if it refuses or ignores off-topic asks. | TechCrunch, 9to5Mac, respond.io, Oct 2025 [9] |

**Plain verdict:** option (b), "add the agent to our group", **cannot be done** on Meta's official platform. Option (a), "Plansy creates a group for the Plan", **can be done, but only with the blue-tick badge**, only for 8 people, without buttons, and at a per-person cost on every message.

**A finding for the go-live file:** `services/whatsapp/GO-LIVE.md` assumes replies inside the 24-hour window are free. Since 1 Oct 2026 they are free only up to 1,000 a month per number [5][8]. The cost meter already re-prices from Meta's `pricing` block, but the budget in GO-LIVE section on costs should be updated (decision B-14).

### 3.2 Options considered

| Option | Works with Meta? | Effort for friends | Our cost per plan | Risk | Verdict |
| --- | --- | --- | --- | --- | --- |
| A. Plansy is added to the crew's existing group | **No** (not in the API) | None | n/a | n/a | Not possible |
| A2. Same, through an unofficial WhatsApp Web tool | Breaks WhatsApp terms | None | Low | Number banned; every booking message lost (R8); legal exposure for reading a private group | **Reject** |
| B. Plansy creates a Plan group (Groups API) | Yes, **with the OBA badge** | Join a new group by link once | About KES 30–40 | Badge may never come; 8-person cap; no buttons; "another group" fatigue | **Paid, V1, test first** |
| C. Tilly runs the whole plan in 1:1 chats: the organiser, plus each friend who taps "vote on WhatsApp" | Yes, today | One tap to open the chat, then buttons | About KES 10–30 | Low (people message first; buttons allowed 1:1) | **Free, build** |
| D. Link card only (organiser posts; `plan/10` section 8) | Yes | One tap | KES 0 | None | Keep as the base for friends who do not want a chat |

### 3.3 Recommended WhatsApp modes

Both modes run **the whole flow inside WhatsApp**: who's in, the time, suggestions, the vote, the winner, booking, reminders and square up. The app and the web page stay available but are not needed for the normal path. Section 3.4 lists the few places a link is still needed.

#### Free mode: "Plan it with Tilly" in 1:1 chats

No badge, no group membership. Uses the people number that already exists (B22).

| Moment | Organiser's chat with Tilly | Each friend's chat with Tilly |
| --- | --- | --- |
| Start | Organiser writes "Dinner Friday, 6 of us, Kilimani, not too pricey". Tilly asks only what is missing (time) with buttons: [7pm] [8pm] [Other]. | |
| Options | Tilly sends 3 places as a list (photo, price a head, travel, "takes 6"). Buttons: [Use these] [Let Tilly pick one] [Swap one]. The organiser can paste a link or name a place to add it. | |
| Invite | Tilly writes one message to forward to the crew's own group: "Dinner Fri 8pm, 3 options. Vote on WhatsApp: wa.me/…?text=JOIN K7Q2 or tap: [web link]". The organiser forwards it. | A friend taps the wa.me link. WhatsApp opens a chat with Plansy with "JOIN K7Q2" typed; they press send. Because they wrote first, the chat is open for 24 hours. |
| Who's in and time | | Tilly: "Wanjiru's dinner, Fri 8pm. In?" [I'm in] [Can't make it] [Other time]. One tap. |
| Suggest and vote | | Tilly: "Pick one" [Mama Rocks] [Cultiva] [About Thyme] [Suggest another]. One tap is both RSVP and vote (Simple mode). Private budget or "no alcohol tonight": they can just say so; only Tilly sees it. |
| Score | At most one update at the halfway point: "3 in. Cultiva leads 2–1. Closes 3pm." [Lock now] [Wait]. | Nothing, unless they ask "who's coming?" |
| Winner | At the cutoff: "Cultiva won, 4 in. Book a table for 5 at 8pm?" [Book] [Pick another] [We'll walk in]. | "It's on: Cultiva, Fri 8pm, 5 people." Map pin as a WhatsApp location message. |
| Booking | Organiser taps Book (`07` rule 1). The booking agent asks the venue on the venue number (GD-0a); Tilly reports "Confirmed by Cultiva". If the venue says no: [Runner-up] [Pick another]. | "Confirmed." |
| Reminders | Day before 18:00; leave-now 45 minutes before (decision 15). | Same, if they said yes to WhatsApp reminders (C-WAR). |
| Late joiner | | Taps the same wa.me link; "Cultiva, 8pm, 5 going. In?" One tap; Tilly tells the organiser "now 6" and drafts the venue change. |
| Square up | Organiser sends a photo of the bill or the total. Tilly: "KES 12,400 for 5: KES 2,480 each." [Send to the crew]. | "Your share: KES 2,480 to Wanjiru, 07XX…". Each pays with their own M-Pesa. Tilly never holds money. |

Friends who prefer not to chat with a business keep the one-tap web link (option D). Nothing breaks if only the organiser uses WhatsApp.

**Message cap:** a friend gets at most 4 Plansy messages per plan in the normal case (the ask, "It's on", one reminder, square up), in line with `plan/10` section 1.7.

#### Paid mode (Plus Group): "Tilly in the group"

The founder's ask is Tilly inside the crew's group. On WhatsApp the only legal version is **a group Plansy creates for the Plan**, which the crew joins by link (section 3.1). It needs the OBA badge.

| Moment | What Tilly does in the Plan group |
| --- | --- |
| Start | The organiser taps "Make a WhatsApp group" in the 1:1 chat or the app. Plansy creates "Dinner Fri – Plansy". The organiser forwards one link to the crew's own group. Each friend taps it, sends JOIN to Plansy 1:1, reads the notice, replies YES, and gets the group invite link (the consent step, section 4). |
| First post | "Hi, I'm Plansy's assistant (AI). I run this plan: who's in, where, booking, reminders, the bill. I only act on messages that start with Tilly, reply to me, or answer my question. Leave any time." Pinned. |
| Who's in and time | "Who's in for Fri 8pm? Reply IN or OUT. Can't do 8? Reply with a time." Tilly posts one combined update, not one per reply. |
| Suggestions | "Tilly, add Cultiva" or a pasted map link adds a place (max 6, `plan/10` 1.5). Tilly checks it against everyone's hard limits privately. |
| Vote | "Pick one: reply 1, 2 or 3." Numbered replies, because buttons and lists do not work in groups. Anyone who wants a private vote taps the 1:1 chat. |
| Winner and booking | "Cultiva won (4 of 5). Booking for 5 at 8pm." The organiser's Book tap comes in the 1:1 chat (buttons work there). Then: "Confirmed by Cultiva." |
| Reminders | Day before 18:00, leave-now 45 minutes before. |
| Square up | "Bill KES 12,400, 5 people: KES 2,480 each to Wanjiru." Each person pays themselves. |
| Close | "This group closes Sunday 6pm." Plansy deletes the group 48 hours after the night (it cannot just leave, section 3.1). |

**Limits:** 8 people (bigger plans use free mode); off-topic messages are ignored, not answered (task-specific bot, Meta's AI policy); at most 8 Plansy posts per plan; quiet hours and caps as decisions 11 and 13.

**Number:** a **third WhatsApp number used only for Plan groups**, separate from the people number and the venue (booking) number. Group posts reach people who may mute or report; that must never lower the booking number's quality rating (R8). The OBA badge is per display name, so the group number applies on its own. A blocked group number costs only group mode; free mode and booking keep working.

**If Meta never grants the badge:** paid mode becomes "Tilly runs it for you" on top of free mode (unlimited plans, Tilly chases friends 1:1, group perks), with no group. That is still sellable, but it is not what the founder pictured.

### 3.4 Where a link is still unavoidable

| Step | Why WhatsApp alone cannot do it | What we do |
| --- | --- | --- |
| First contact with a friend | A business may not message someone who has not opted in; the friend must write first | The wa.me link in the forwarded message (it opens WhatsApp, not the app) |
| Joining the Plan group (paid) | The API cannot add people; only an invite link works | WhatsApp's own group invite link, sent after the YES |
| Rich place details (photos, menu, reviews) | A list row holds a title and one line | Optional "see more" link to the place page; the plan works without it |
| Event tickets | The seller's own checkout | Link to the ticket page (`07`, tickets) |
| Deposits | M-Pesa payment is on the payer's phone (PIN); some venues take card links | M-Pesa prompt or the venue's own payment link; never through Plansy at MVP |
| Big plans (over 8) in paid mode | Group cap | Free mode and the web page |
| Contacts, location sharing, long-term taste profile | Need the app's consent screens (decision 31) | App only; not needed for a plan |

### 3.5 Worked example: "start our planning session"

The founder's example: someone types one plain message, "start our planning session for dinner Friday at 8, take everyone's suggestions", and Tilly runs the rest. No app, no setup screens. Below are both versions as sample chats. Names and places are made up. Marks in the right-hand column:

- **OK**: allowed as written.
- **CHANGED**: Meta's rules or consent change this step; the lawful way round is given.
- **BLOCKED**: not possible as imagined; the closest lawful step is given.

#### Group version (paid, Plan group)

| # | Chat | Mark |
| --- | --- | --- |
| 0 | *(The crew's own group "Friday Crew". Wanjiru wants to add Plansy to it.)* | **BLOCKED.** No member can add a business number to their own group; Meta's API only lets Plansy create its own group [1][2]. **Way round:** step 0a. |
| 0a | **Wanjiru → Plansy (1:1):** start our planning session for dinner Friday at 8, take everyone's suggestions | **OK.** She wrote first, so the 1:1 chat is open. |
| 0b | **Tilly → Wanjiru:** Dinner, Fri 8pm. I'll make a WhatsApp group for it and run it there. Forward this to your crew: "Join our dinner plan with Plansy: wa.me/…?text=JOIN K7Q2" [Make the group] [Just use 1:1 chats] | **CHANGED.** Needs the OBA badge for the group number. Without it, only the 1:1 version below works. |
| 0c | **Brian → Plansy (1:1, from the forwarded link):** JOIN K7Q2 | **OK.** Brian writes first. |
| 0d | **Tilly → Brian:** Wanjiru's dinner, Fri 8pm. In the group, I (an AI assistant) read only messages that start with "Tilly", reply to me, or answer my question. Your number will be visible to the group. Leave any time. Join? [Yes, join] [No, just vote here] | **CHANGED.** Consent from **each** member (Kenya DPA), not from Wanjiru. Must say it is an AI (`07` rule 3). |
| 0e | **Tilly → Brian:** Here's the group: chat.whatsapp.com/… | **OK.** The invite link is the only way in [2]. |
| 1 | *(Group "Dinner Fri – Plansy", 6 people.)* **Tilly:** Hi! I'm Plansy's assistant (AI). Plan: dinner, Friday 8pm. Send ideas starting with "Tilly add …" until 1pm Friday. Each of you can add 2. I'll add up to 2 of mine. | **OK.** Text message in a group; free-form, billed per member after the free tier [5]. |
| 2 | **Achieng:** Tilly add Cultiva | **OK.** Addressed to Tilly: kept. |
| 3 | **Tilly:** Added: Cultiva, Kilimani. ~KES 2,500 a head, takes 6. | **OK.** |
| 4 | **Otieno:** lol who's bringing the cake for Achieng's bday | **CHANGED.** Not addressed to Tilly: dropped unread, not stored, not sent to a model (section 4.2). Tilly says nothing. |
| 5 | **Brian:** Tilly add that place on Ngong Rd with the rooftop | **OK.** Tilly matches it; if unsure it asks "Mama Rocks or Lava Latte?" |
| 6 | **Achieng (to Tilly 1:1):** no pork for me pls | **CHANGED.** Private needs go 1:1, never in the group. Tilly filters quietly (`04` step 4). |
| 7 | **Tilly:** Ideas so far: 1) Cultiva 2) Mama Rocks 3) About Thyme (my pick: fits everyone's budget, 15 min for all) 4) Talisman (my pick). Vote: reply with one number by 1pm. | **CHANGED.** A tap-to-vote poll or buttons are **not available** in groups (interactive messages unsupported; no poll type in the official API) [1][7]. **Way round:** numbered replies, or a vote button in each person's 1:1 chat. |
| 8 | **Brian:** 2 · **Achieng:** 1 · **Kevin:** 2 · **Otieno:** 2 | **OK.** Bare numbers within the vote window are kept as votes. |
| 9 | **Tilly (1pm):** Mama Rocks won: 3 of 5. Wanjiru, shall I book a table for 6 at 8pm? I've sent you the button. | **CHANGED.** Booking needs the organiser's tap (`07` rule 1); buttons work only 1:1, so the Book button goes to Wanjiru's 1:1 chat. |
| 10 | **Wanjiru → Tilly (1:1):** [Book] | **OK.** |
| 11 | *(Tilly asks Mama Rocks on the venue number.)* | **CHANGED.** The venue must have opted in or be contacted after a recorded yes (GD-18). **Way round:** the desk calls first, or Wanjiru gets "Message the venue" pre-written. |
| 12 | **Tilly (group):** Confirmed by Mama Rocks: Fri 8pm, table for 6. *(map pin as a location message)* | **OK.** |
| 13 | **Tilly (Thu 18:00):** Tomorrow 8pm at Mama Rocks. Reply OUT if you can't make it. | **CHANGED.** Outside 24 hours of the last member message, only an approved **utility template** may be sent, billed per member [5]. **Way round:** a group reminder template submitted to Meta. |
| 14 | **Tilly (Fri 19:15):** Leave now for 8pm: about 40 min from CBD. | Same as 13. |
| 15 | **Kevin:** Tilly running late 20 min | **OK.** Tilly tells the group; tells the venue only after Wanjiru's tap if over 15 minutes (`07`). |
| 16 | **Wanjiru:** Tilly split KES 14,600 for 6 *(photo of bill)* | **OK.** Bill photo read by the model. |
| 17 | **Tilly:** KES 2,433 each to Wanjiru (07XX…). Reply PAID when done. | **CHANGED.** Tilly cannot collect or move money (`07` rule 1, no money held at MVP). Each person pays on M-Pesa themselves. |
| 18 | **Tilly (Sun 18:00):** Thanks all! This group closes now. Start the next one with "start our planning session" to Plansy. | **CHANGED.** Plansy cannot just leave; it deletes the group [2]. Members are warned 24 hours before. |

#### Free version (1:1 chats, no group)

| # | Chat | Mark |
| --- | --- | --- |
| 1 | **Wanjiru → Plansy:** start our planning session for dinner Friday at 8, take everyone's suggestions | **OK.** She writes first. |
| 2 | **Tilly:** Dinner, Fri 8pm. Forward this to your crew so they can add ideas and vote here with me: "Dinner Fri 8pm. Add your ideas and vote: wa.me/…?text=JOIN K7Q2 (or tap: plansy link)". Ideas close Fri 1pm. [Change time] [Let Tilly pick instead] | **CHANGED.** Tilly cannot message the crew first: no opt-in. **Way round:** the organiser forwards one message; each friend writes first via the wa.me link. |
| 3 | **Brian → Plansy:** JOIN K7Q2 | **OK.** |
| 4 | **Tilly → Brian:** Hi Brian, I'm Plansy's assistant (AI). Wanjiru's dinner, Fri 8pm. [I'm in] [Can't make it] [Other time]. Got a place in mind? Send it. | **OK.** Buttons work 1:1. Notice and consent shown on first contact. |
| 5 | **Brian:** [I'm in] · "that rooftop on Ngong Rd" | **OK.** |
| 6 | **Tilly → Brian:** Mama Rocks, Ngong Rd? [Yes] [No, another] | **OK.** |
| 7 | *(Achieng, Kevin, Otieno do the same. Two friends never tap; Wanjiru marks them "in" by name.)* | **OK.** Named guests count for the head count only (`plan/10` 1.4). |
| 8 | **Tilly → everyone who joined (Fri 1pm):** Ideas are in. Pick one: [Mama Rocks] [Cultiva] [About Thyme] *(+ list: Talisman, Tilly's pick)* | **CHANGED.** Free only if the friend wrote in the last 24 hours; otherwise an approved utility template, billed [5]. **Way round:** ask at the JOIN moment ("ideas close 1pm, I'll send the vote then") and use a "your plan's vote is open" utility template. |
| 9 | **Brian:** [Mama Rocks] | **OK.** |
| 10 | **Tilly → Wanjiru (2pm cutoff):** Mama Rocks won: 3 of 5. Book a table for 6 at 8pm? [Book] [Pick another] [We'll walk in] | **OK.** |
| 11 | **Wanjiru:** [Book] → **Tilly:** Asking Mama Rocks now… Confirmed! | **CHANGED** as group step 11 (venue opt-in, GD-18). |
| 12 | **Tilly → each friend:** It's on: Mama Rocks, Fri 8pm, 6 people. (map pin) Forward to the group? [Send me the card] | **CHANGED** as step 8 (template if outside 24 hours). The organiser gets a card to post in the crew's own group. |
| 13 | Reminders, running late, square up: as group steps 13–17, each in 1:1. | Same marks. |

**What the free version cannot do:** Tilly never sees or posts in the crew's own group. The crew group still gets one forwarded message at the start and one card at the end, posted by the organiser.

---

## 4. Privacy

### 4.1 The rule today and the exception

`07` rule 9, `16` and `17` say we never read private WhatsApp groups. The privacy notice says we do not collect "your private WhatsApp groups". That stays true for **every group Plansy did not create**. Proposed wording for the exception:

> We never read WhatsApp groups we were not invited into. The only exception is a **Plansy Plan group**: a group Plansy creates for one plan, which each person joins themselves after reading what Plansy does there. In it, Plansy acts only on messages meant for it, and the group closes 48 hours after the night.

### 4.2 Kenya Data Protection Act 2019

| Point | Design |
| --- | --- |
| **Consent from every member**, not just the organiser | Nobody is added. Each person says YES in their own 1:1 chat with Plansy (or ticks it on the plan link page) after reading the notice, before getting the WhatsApp invite link (new consent **C-WAG**, recorded like the others in `docs/legal/07`). A person who does not tick still joins the plan by link; they just are not in the group. Consent must be specific and freely given, and joining by their own act shows it. |
| Withdraw any time | Leave the group, or reply STOP: Plansy removes them and stops. Leaving the group does not remove them from the plan. |
| **What the agent reads** | Every message reaches our webhook (section 3.1). A rules filter, with no AI, keeps a message only if it starts with "Plansy" or "Tilly", replies to a Plansy message, or is a bare answer (1, 2, 3, IN, OUT, a time) within 30 minutes of a Plansy question. Everything else is dropped in memory: not stored, not logged (only a count), never sent to an AI model. |
| What is stored | The kept messages and their effect on the plan (who is in, votes). Message bodies 30 days, the plan record 12 months: the same as today's WhatsApp and plan rows (`docs/legal/01`, `08` P3). Phone numbers of members are stored as today (hashed for matching, vault for sending). |
| Other people's data | Members can name people who are not in Plansy ("Brian is coming"). Treated as a head-count note, not a profile. |
| AI model | Open-weight models (decision 33). Only the kept messages go to the model, with no phone numbers. |
| Group visibility | All members see each other's phone numbers in a WhatsApp group (Meta does not let an admin hide the list [1]). The notice must say so. Light guests who want to stay anonymous use the link only. |
| Age | Same 18+ rule as the plan (decision 6). |
| Close | Group deleted 48 hours after the night; webhook data then follows normal retention. |
| Records | New row in `docs/legal/08` (record of processing), a DPIA for WhatsApp Plan groups (`docs/legal/dpia/07`), new consent C-WAG v1, privacy notice section updated. |

### 4.3 Questions to add for the advocate (decision 21)

1. Is a tick on our page plus joining the group by the person's own link a valid consent under section 32 of the Act for processing their group messages?
2. We receive every group message from Meta but drop the ones not addressed to us without storing them. Is that "processing" that needs consent in itself, and is our notice enough?
3. Members see each other's phone numbers in the group (a WhatsApp feature). Does Plansy, as the group creator, become responsible for that disclosure?
4. Is a member's mention of a non-user ("Brian is in") a lawful basis issue?
5. Does running the group make Plansy a controller for the whole group conversation, or only for the messages it acts on?
6. Meta processes the messages as part of WhatsApp: what must the privacy notice and record of processing say about Meta's role and the transfer outside Kenya?
7. Is 30 days for message bodies and 48 hours for the group itself proportionate?
8. Any rule on deleting a group that members may want to keep (we cannot leave without deleting)?

---

## 5. Free or paid, cost, and is it worth it

### 5.1 Cost per Plan and per crew per month

Assumptions [A]: a crew of 6; a busy crew makes **3 plans a month**; Kenya rate about **US$0.004 per delivered utility or free-form message** once the 1,000 free replies a month per number are used up (they go fast at any scale, and they are shared with every 1:1 reply) [5][8]; open-weight models per decision 33 and `plan/03` section 7: a chat turn on tier S (3,000 tokens in, 400 out) costs **$0.00038**, on tier L **$0.00084**. KES 129 = $1.

| Mode | WhatsApp messages per plan | WhatsApp cost | Model calls per plan | Model cost | **Per plan** | **Per crew per month (3 plans)** |
| --- | --- | --- | --- | --- | --- | --- |
| Link card only | 0 | $0 | 2 | under $0.001 | **KES 0.1** | **KES 0.3** |
| Free mode, organiser only in WhatsApp, friends on the web link | about 15 to the organiser + reminders by push | about $0.06 | about 12 (S) | $0.005 | **about KES 8** | **about KES 25** |
| Free mode, organiser and all 5 friends in WhatsApp | about 15 + 5 × 4 = 35, plus 2 reminder templates × 5 = 10 | about $0.18 | about 30 (25 S, 5 L) | $0.014 | **about KES 25** | **about KES 75** |
| Paid mode, Plan group | 6 consent chats × 3 + 8 group posts × 6 people + 12 organiser 1:1 = about 78 | about $0.31 | about 20 (the rules filter drops most messages before any model) | $0.009 | **about KES 40** | **about KES 120** |

**WhatsApp fees, not AI, are the cost.** The model is 2–8% of each line. Open models keep it there; the old closed prices would still be under KES 3 a plan.

**What free mode costs Plansy at scale:** at 10,000 crews making 2 plans a month in full free mode, about 20,000 × KES 25 = **KES 500,000 (about $3,900) a month**. That is real money for a free app (decision 33). Hence the caps in 5.2: free mode stays full for the organiser; friends' 1:1 chats are capped at 4 messages a plan; reminders go by push first. The "Unit check" breaker in `plan/03` section 7 (cost per monthly user above KES 25 for two months) covers it.

### 5.2 Recommended split

| Free (everyone) | Plus Group (KES 799 a month) |
| --- | --- |
| Simple mode and the full Huddle | **Tilly in a WhatsApp group**: Plansy creates and runs a Plan group (8 people), up to 4 group plans a month |
| **Tilly runs the whole plan in 1:1 WhatsApp chats** with the organiser and friends who tap in, up to 4 plans a month per organiser, friends capped at 4 messages a plan | Unlimited 1:1 plans; Tilly may chase quiet friends 1:1 (one nudge each) |
| "Let Tilly pick" | Square up posted to the whole group |
| Link card and web page | Group perks from partner venues (already in `docs/business/06`) |
| Booking agent (GD-0a), reminders (push first; WhatsApp for those who opt in) | |

**Margin:** a busy Plus Group crew costs about KES 120 a month in group mode against KES 799: about 15%. Store fees (Apple and Google take 15–30% on in-app purchases) favour selling on the web with M-Pesa; check the store rules first. A **one-off Plan pass at KES 99** (a birthday, an office outing) costs about KES 40 to serve.

**Timing:** Plus Group starts in 2028 in the pricing doc and decision 33 wants the app free first. So: free mode in the beta; group mode tested by hand in the pilot (5.3); built in V1 only if the test passes and the badge is granted; free for beta crews (2 group plans a month) while we measure; price switched on with Plus Group.

### 5.3 Will it be useful? Research and verdict

**Evidence from similar products** (seen 30 Nov 2026; mostly press and vendor pages, no hard usage numbers):

| Product | What it does | What it tells us |
| --- | --- | --- |
| **Meta AI in WhatsApp groups** | Free. Anyone can @mention Meta AI in any group; it reads only the messages where it is tagged; WhatsApp markets it for "finding a restaurant everyone can agree on" [10] | The direct competitor is **free and already inside every Kenyan group**. Our edge must be what it lacks: real Nairobi places that take groups, booking, reminders and the bill. Its "only tagged messages" rule is the privacy bar crews will expect from us |
| **WhatsApp's own polls and events** | Polls with end times and hidden voters (Aug 2026), events with reminders (2024–25) [11][12] | The vote alone is not worth paying for. Crews can already poll for free |
| **Partiful** | Event links that work in any chat without an app; about 500,000 monthly users in early 2025, up 400% in a year; makes money from ticketing and group orders, not subscriptions [13] | **The link-in-the-chat pattern wins.** No bot, no install. Supports free mode plus the link card |
| **iMessage group AIs: Instinct, Sidekicks, Poke; Tab (iMessage and WhatsApp); Expedia's Romie** | AIs you add to a text group for plans, polls, tie-breakers and bookings; several launched in 2025–26 [14][15] | Investors believe in it (Tab reportedly at a $300M valuation). But iMessage lets any number join a group; WhatsApp's business platform does not. No public adoption numbers. Press asked plainly whether people want "a company's AI" in their group chat [15] |
| **Grouphug** | Startup building AI inside WhatsApp groups (2025) [16] | Others see the same gap; no results public |
| **Telegram and Discord bots** | Group bots are normal there. Telegram's "privacy mode" makes a bot see only commands and mentions | The model for our message filter (section 4.2) |

**Would crews add or join a bot? Reasons they would not:**

1. **"A company reading our chat."** The first reaction in every press piece on Romie and Meta AI in groups [15]. Strongest in Kenya, where crews also talk money, gossip and plans with partners.
2. **Another group.** Our version cannot join the crew's group; they must join a new one. Most crews will ask "why not just do it here?"
3. **One person decides anyway.** The Reaper review and the `plan/10` walks: votes decided 2 of 10 nights. A bot that runs a vote solves a smaller problem than it looks.
4. **Noise.** Any bot that posts more than a few times gets muted, and mutes and reports hurt the number (R8).
5. **It is already there for free.** Meta AI, polls and events.
6. **Phone numbers shown to a business,** and 8 people at most.

**Why it might still work:** the organiser's pain is real (chasing, counting, booking, collecting money). A Plan group that ends with **a confirmed table and a bill split** is something Meta AI and polls do not do. For birthdays and office outings, a separate group per event is already normal in Kenya.

**Verdict:**

| Part | Worth building? | Why |
| --- | --- | --- |
| Simple mode | **Yes** | Cuts the organiser from about 30 taps to 4–6 and friends to 1 |
| Free mode: Tilly runs the plan in 1:1 WhatsApp chats | **Yes** | Feasible today, under KES 25 a plan, meets people where they are, no badge; matches the founder's free plan |
| Paid mode: Tilly in a Plansy-made WhatsApp group | **Test first** | No usage evidence; free competition inside every group; badge may not come. Test by hand before building (below) |

**The test (in pilot stage A, no build, about 2 weekends):** a desk person runs a Plan group by hand for 6–10 crews, using a WhatsApp Business **app** number (a normal account that people can add to a group, not the API, and not automated, so within WhatsApp's terms). Half the crews are offered "add Plansy to your group", half "join a Plansy group for this plan". Every member is told first and can say no; the desk reads only what it needs and deletes the chat after the night (section 4 applies). Pass marks: **at least half of crews offered say yes**; **at least 6 of 10 plans in a group end booked**; **no more than 1 crew mutes or leaves**; **at least 3 of 10 organisers say they would pay KES 799 a month or KES 99 a plan**. Pass: build group mode in V1 (WG5). Fail: drop it and put Plus Group's value in free mode extras and group perks.

---

## 6. Proposed workstreams

For the orchestrator to place in `plan/04` and TRACKER (not edited here). Days are agent-days, build only; reviews add about a third.

| ID | Work | Owner folders | Model | Size | When | Depends on |
| --- | --- | --- | --- | --- | --- | --- |
| WG0 | Spec update: Simple mode in `04` and `11`; free and paid WhatsApp modes in `07`; rule 9 exception in `07`, `16`, `17` | `docs/product/` | Opus | 1 | Now | Founder's answers (section 7) |
| WG1 | Simple mode: preset on the plan, organiser's 4-step screen, one-tap friend page, "Let Tilly pick" | `apps/mobile/`, `apps/web/`, `apps/api/src/modules/plans/` | Opus | 3 | MVP, after `plan/10` G1–G3 | `plan/10` G1–G3, G5 |
| WG2 | Free mode: the whole plan in 1:1 WhatsApp chats on the people number. "Start our planning session" intent, JOIN codes for friends, In / time / suggest / vote buttons, cutoff and Book, "It's on" card, reminders, square up; message caps; new utility templates ("your plan's vote is open"); scope evals in English, Swahili and Sheng | `services/whatsapp/src/`, `services/whatsapp/evals/`, `services/whatsapp/meta/`, `apps/api/src/modules/whatsapp/` | Opus | 5 | MVP (beta) | WG1, B22 live, templates approved, `plan/10` G7 |
| WG3 | Legal: C-WAG consent, privacy notice exception, record of processing row, DPIA 07 WhatsApp groups and chats, advocate questions added to the pack | `docs/legal/` | Opus | 1 | Before the advocate meeting (mid-January) | WG0 |
| WG4 | Meta check: apply for the OBA badge on a third number ("Plansy by Jenga Labs"); ask Meta or the provider in writing whether a plan-running bot in groups fits the terms; submit group templates | Founder; text drafted in `services/whatsapp/GO-LIVE.md` | Sonnet (draft) | 0.5 | After business verification | Decision 22 |
| WG-T | Hand-run group test in pilot stage A (section 5.3): desk script, consent words, 6–10 crews, pass marks, write-up | `plan/` (test plan), `docs/product/audits/` (results) | Opus (script and write-up); desk person runs it | 1 + 2 weekends | Pilot stage A | WG3 consent words; advocate not required for a hand-run test with written notice, but ask |
| WG5 | Paid mode: Plan groups. Create, consent via 1:1, invite, numbered votes, suggestions, the filter that drops unaddressed messages, post caps, reminders by template, close and delete, third number wiring, fake-group tests | `services/whatsapp/src/groups/`, `apps/api/src/modules/whatsapp/` | Opus build, **Fable review** of the filter and consent rules | 5 | V1 | WG-T passes, WG3 cleared by the advocate, WG4 badge granted |
| WG6 | Plus Group entitlement and the Plan pass (web checkout first) | `apps/api/src/modules/billing/`, `apps/web/` | Opus | 1.5 | With Plus Group | Decision B-10 |
| WG7 | Update WhatsApp cost lines for Meta's 1 Oct 2026 pricing (free tier of 1,000 replies a month per number; per-recipient billing in groups) | `services/whatsapp/GO-LIVE.md`, `docs/business/02`, `plan/08` | Haiku | 0.5 | Now | none |

MVP adds about 11 days (WG0–WG4, WG7) plus the hand-run test; V1 adds about 6.5 (WG5, WG6).

---

## 7. Decisions for the founder

| # | Decision | Recommended answer |
| --- | --- | --- |
| B-1 | Make **Simple mode** the default for every new plan, with the full Huddle under "More options" | **Yes** |
| B-2 | Offer **"Let Tilly pick"**: Tilly proposes one place, the plan becomes RSVP only, the organiser's tap locks and books | **Yes** |
| B-3 | Adding Plansy to a crew's **existing** group is not possible on Meta's platform. Rule out unofficial WhatsApp Web tools that would do it | **Yes, rule them out** (ban risk to every number, R8) |
| B-4 | **Free mode:** Tilly runs the whole plan in 1:1 WhatsApp chats, started by one message like "start our planning session for dinner Friday at 8" | **Yes, build for the beta.** Worth building |
| B-5 | Free mode caps: 4 plans a month per organiser; friends get at most 4 messages a plan; reminders by push first | **Yes** (keeps free mode at about KES 25 a plan or less) |
| B-6 | **Paid mode:** Tilly in a WhatsApp group, as a Plansy-made Plan group (8 people max) | **Test first** by hand in pilot stage A (WG-T); build in V1 only if it passes, the badge is granted and the advocate agrees |
| B-7 | Apply for the **Official Business Account** badge as "Plansy by Jenga Labs" on a third number | **Yes, after business verification.** Expect a no until Plansy has press coverage; do not plan launch around it |
| B-8 | A **third WhatsApp number only for Plan groups**, apart from the people and venue numbers | **Yes** (about KES 100 for the SIM) |
| B-9 | Reverse `plan/10` section 8 **only** for Plansy-made Plan groups that each member joins after their own yes | **Yes** |
| B-10 | Plan groups are a **Plus Group** feature (4 a month included) plus a **KES 99 one-off Plan pass**; everything else stays free | **Yes** |
| B-11 | In a Plan group Tilly **acts only on messages addressed to it** and drops the rest unstored; group deleted 48 hours after the night | **Yes** |
| B-12 | If the badge never comes, Plus Group sells "Tilly chases and runs it for you" in 1:1 chats plus group perks, with no group | **Yes** |
| B-13 | Bring Plus Group forward from 2028 because of Plan groups | **Not yet.** Decide after the hand-run test and the pilot |
| B-14 | Update the WhatsApp budget for Meta's 1 Oct 2026 pricing (replies free only up to 1,000 a month per number) | **Yes** (WG7) |
| B-15 | Add the eight privacy questions in section 4.3 to the advocate pack | **Yes** |

---

## Sources (all seen 30 Nov 2026)

1. Meta, Groups API overview: https://developers.facebook.com/documentation/business-messaging/whatsapp/groups/ (OBA only; 8 participants; 10,000 groups per number; 1 business per group; interactive messages not supported; participant list cannot be hidden).
2. Meta, Group management reference: https://developers.facebook.com/documentation/business-messaging/whatsapp/groups/reference.md ("you cannot manually add participants"; creator is always admin; remove participants; delete group; join requests).
3. Meta, Get started with Groups API: https://developers.facebook.com/documentation/business-messaging/whatsapp/groups/get-started/ (OBA requirement; invite-link template; participants decide whether to join).
4. Meta, Groups messaging: https://developers.facebook.com/documentation/business-messaging/whatsapp/groups/groups-messaging (inbound participant messages carry `group_id`).
5. Meta, Groups API pricing: https://developers.facebook.com/documentation/business-messaging/whatsapp/groups/pricing (charged per delivered recipient; rules from 1 Oct 2026; 1,000-message free tier shared with 1:1). Also the Groups FAQ: https://developers.facebook.com/documentation/business-messaging/whatsapp/groups/faq/ (available in all Cloud API countries).
6. Meta, Official Business Accounts: https://developers.facebook.com/docs/whatsapp/official-business-accounts/ ; 360dialog OBA guide: https://docs.360dialog.com/docs/official-business-account (verification first; notability from press; Meta decides).
7. Meta, Send messages: https://developers.facebook.com/documentation/business-messaging/whatsapp/messages/send-messages (no poll type found). Third-party poll endpoints built on WhatsApp Web, for example https://github.com/Whapi-Cloud/whatsapp-api-send-poll-example (not the official API).
8. Kenya rates: Tech-ish, 29 Aug 2026, https://tech-ish.com/2026/08/29/kenyan-businesses-to-pay-sh0-52-per-whatsapp-reply-from-october/ and 1 Oct 2026, https://tech-ish.com/2026/10/01/whatsapp-business-platform-charges-start-today-but-the-first-1000-replies-are-free/ ; Kenyans.co.ke, https://kenyans.co.ke/news/127393-how-much-kenyan-businesses-will-pay-send-whatsapp-messages-october-1 ; Nation, https://nation.africa/kenya/business/kenyan-businesses-face-higher-online-costs-as-whatsapp-stops-free-messages-5573738 . Meta's own Kenya card was not opened; confirm at https://business.whatsapp.com/products/platform-pricing .
9. AI policy: TechCrunch, 18 Oct 2025, https://techcrunch.com/2025/10/18/whatssapp-changes-its-terms-to-bar-general-purpose-chatbots-from-its-platform/ ; 9to5Mac, 20 Oct 2025, https://9to5mac.com/2025/10/20/whatsapp-bans-ai-chatbots-from-using-its-business-api/ ; respond.io, https://respond.io/blog/whatsapp-general-purpose-chatbots-ban . Secondary reports; the exact terms text should be read before launch.

10. Meta AI in WhatsApp groups: WhatsApp, https://www.whatsapp.com/meta-ai/ ; Business Standard, https://business-standard.com/technology/tech-news/whatsapp-gets-meta-ai-in-india-how-to-use-it-in-individual-and-group-chats-124070300656_1.html (reads only messages where it is tagged).
11. WhatsApp blog, 4 Aug 2026, "Your group chats upgraded: better polls, @all and more": https://blog.whatsapp.com/your-group-chats-upgraded-introducing-better-polls-all-and-more ; TechRepublic, https://www.techrepublic.com/article/news-whatsapp-group-chat-collaboration-features-2026/
12. WhatsApp Events in groups and Communities (2024): reported in Sacra, https://sacra.com/research/partiful
13. Partiful: CNBC via NBC, https://www.nbcnewyork.com/news/business/money-report/meet-partiful-the-gen-z-party-planning-staple-thats-taking-on-apple/6231135/ (Sensor Tower estimate, about 500,000 monthly users in Q1 2025); Sacra, https://sacra.com/research/partiful
14. Group-chat AIs: Pally guide, https://pally.com/guides/best-ai-for-group-chats ; Tab, https://www.usecarly.com/blog/tab-ai/ ; Instinct, https://cellcog.ai/blog/what-is-instinct-ai/ (vendor and blog pages; treat as indicative).
15. Expedia Romie in group chats and the privacy question: Skift, 4 Jun 2024, https://skift.com/2024/06/04/what-it-means-to-add-expedias-travel-assistant-romie-to-your-group-chat ; TechCrunch, 14 May 2024, https://techcrunch.com/2024/05/14/expedia-starts-testing-ai-powered-features-for-search-and-travel-planning
16. Grouphug: TechCrunch, 29 Apr 2025, https://techcrunch.com/2025/04/29/grouphug-is-a-stealth-mode-startup-that-plans-to-use-ai-inside-whatsapp-groups

**Not verified:** whether the business counts in the 8; whether the webhook truly delivers every group message (assumed yes, the safe assumption for privacy); Meta's own Kenya rate card; whether Plansy can get the OBA badge at all; any real usage numbers for group-chat AIs (none are public).
