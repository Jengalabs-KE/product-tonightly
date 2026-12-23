# 04. Group decision

The core of Plansy: a crew goes from "let's go out" to a decided, booked night. This builds on the Respia 2020 group spec (`App_Specs_` item 10 and section 2, `Changes_to_wireframe`, `Final_changes`, `Features`), the 2026 research ideas RS-1, 2, 3, 5, 11, 28 and 32, the group loop plan `plan/12-group-loop-build-out.md` and the founder's decisions 17, 36, 37 and 38 (`DECISIONS.md`).

## G0 spec changes, 2 Dec

This is the G0 (B49) spec update. It makes the docs say what `plan/12` and the founder's decisions say. Decisions applied: 17 (the open vote is **In / Maybe / Pass**; Maybe kept, dropping it is a provision to revisit with pilot data), 36 (**Simple mode is the default**), 37 (no venue payments), 38 (GD-0 to GD-18, with the GD-16 Maybe drop reversed), and 39 (`plan/13` N-1 to N-23 taken as recommended).

| File | What changed | Why |
| --- | --- | --- |
| `docs/product/04-group-decision.md` (this file) | Rewritten: Simple mode first, the open vote ("More options") second, with In / Maybe / Pass; the four plan shapes and time slots; light and named guests; Can't; the winner rule and "why this won"; re-pick; helper; crew link; the hold; the booking agent acting for the customer; no venue payments. Every time and limit now points to the one timer table, `plan/12` section 1.6 (K1 to K24). The old quorum, extension, automatic "everyone voted" lock and veto are gone. | G0 owns one rewrite of `04` (plan/12 7.2), which is also B48's WG0. The old text was the pre-plan/12 Huddle. |
| `docs/product/07-ai-concierge-and-agents.md` | Rules 1 and 2 cover the standing approval for a hold; the booking agent acts for a named customer, holds a table, messages only numbers the desk has confirmed by a call; desk hours K24; one head-count rule; the quick re-pick; the venue-side agent carries no venue fee. | GD-0a, GD-5, GD-18, K24, the head-count rule (plan/12 1.4), decision 37. |
| `docs/product/11-screens-and-flows.md` | Tabs per N-12; plan screens rewritten for Simple mode, the open vote, shapes, the hold sheet, "Did they say yes?", re-pick, helper, crew link; the guest page uses a first name and no phone code. | Every row of plan/12 section 4 needs a screen (G0 acceptance). |
| `docs/product/13-metrics.md` | Group metrics follow Simple mode and the open vote; the proof marks P1 to P5 added; paid-venue metrics removed. | N-2, decision 37. |
| `docs/product/16-discovery-and-freshness-agents.md`, `17-ask-anything-finder.md` | Rule 9 (never read private WhatsApp groups) names its two exceptions. | Decision 36; plan/12 7.2 G0 scope. |
| `plan/02-data-model.md` | Plans get mode, shape, slots, lock reason, co-organiser, head count, parent plan; guests, Can't, re-pick asks, change log, crew links; vote values stay `in`, `maybe`, `pass` with room for `love`; bookings get `handed_off`, `held`, `released`, the hold intent and standing approvals; venue contact notes. | G2 builds the schema from this. |
| `plan/03-ai-and-agents.md` | Section 8 (8.1, 8.2, 8.3, 8.6): the desk-confirmed number, the hold, the states `handed_off`, `held`, `released`, K6, K11 and K24, the head-count rule. Section 5's venue row matches. | plan/12 7.2 G0 scope. |
| `plan/12-group-loop-build-out.md` | Only a list of open items for GD-16 to GD-18 (section 11). | The brief: nothing else in plan/12 changes. Where plan/12's own body still says "In and Pass", this file and decision 17 win until plan/12 is rewritten. |

## Goals

1. From "let's go out" to a decided plan with one shared message, and a booked one with one more tap. The organiser: 4 steps and about 6 taps to share (Simple mode). A friend: 1 tap.
2. Fair: nobody is sent somewhere they can't go, every person counts the same, and the rule fits on one screen ("why this won").
3. Works for people without the app, and when friends answer only in the crew's own WhatsApp group.
4. A plan always has a current answer, the organiser can always book it, and every night out is counted, even when friends do not vote and the booking happens outside the app.

## The one source for numbers

Every time, wait and limit lives once, in the timer table of `plan/12` section 1.6, numbered K1 to K24. This file names the number (for example "the cutoff, K1") and never repeats a value that could drift. Every outcome is in the scenario table of `plan/12` section 4 (45 rows); every row maps to a rule here and a screen in `11`.

## Roles

| Role | Who | Can do |
| --- | --- | --- |
| Organiser | Whoever starts the plan | Everything: what and when, options, share, "More options", lock ("Just pick"), book by any route, ask for a hold, cancel, move the day, remove people, reset the link, hand the role on. |
| Co-organiser (helper) | A reachable member who said yes to "Can you help book?" (K9), or whom the organiser asked ("Let Sam help") | Lock, book by any route, answer "Did they say yes?", send a head-count change, answer a re-pick ask, tap "We're here". **Cannot** cancel the plan, move the day, remove people or hand the role on. The organiser keeps the role. |
| Member | A signed-in user who is in | In or out, pick or vote, one Can't, one suggestion (open vote), one re-pick ask, "We're here". Reachable by push. |
| Light guest | Joined by the link with a first name only; a browser token, no phone code, no password (GD-3) | In or out, pick or vote, add 1 place (open vote), one re-pick ask. A guest's Can't does not remove a place. **Not reachable** until they tap "Get updates on WhatsApp". |
| Named guest | A name the organiser typed | Counts for the head count only. Shown as "+1 guest" until the organiser ticks "they know". |
| Concierge | Tilly (`07`) | Proposes options, at most 2 picks in an open vote that give way to people's picks (GD-15), "Let Tilly pick", runs the booking for the customer after a tap. Never votes. |

The organiser has **no extra vote weight**. Their own pick counts as their In until they vote otherwise.

## Two modes on one state machine

**Simple mode is the default for every new plan** (decision 36). The open vote runs only when the organiser taps **"More options"**, or for a quick re-pick (below). Simple mode is a preset of the same state machine (`plan/12` 1.2, 1.3), not a second engine.

### Simple mode (default)

| Person | What they do |
| --- | --- |
| Organiser | **4 steps:** (1) what and when; (2) options: "use these 3", pick 2 or 3, or **"Let Tilly pick"** one; (3) share one message; (4) Book. "Same as last time" fills step 1 and 2. |
| Friend | **1 tap:** "I'm in, B works". The only other button is "Can't make it". A small link, "None of these work for me", sends a private note to the organiser. On a first visit also a name chip or a typed first name. |
| Silent friend | Nothing. The organiser counts them in by name and sets the head count. |
| Late joiner | 1 tap: "I'm in" on the plan card. |

Simple mode leaves out, on purpose: the time slider and slots, private-needs screens (profile limits still apply, unseen), suggestions (a "Suggest another" link exists, off unless the organiser turns it on), **In / Maybe / Pass votes**, Can't on a place, swipe, and the deadline field (K1 sets it).

How Simple mode decides: at the cutoff (K1) the option with the most picks wins. A tie goes to the option the organiser picked; if they picked none, to the better fit score. Nobody picked: the first option stands and the organiser is asked; it locks at K2. "Let Tilly pick" makes an RSVP plan (shape D): Tilly proposes one place and the organiser's tap locks it ("Plansy's pick, confirmed by Wanjiru"). The organiser can "Just pick" at any time (GD-1). If every option breaks a profile limit, Tilly offers 2 new options; Simple mode never opens a vote by itself.

### The open vote ("More options")

The Huddle. Friends say "I'm in", then vote on up to 6 places. **Three votes, as `brand/BRAND.md` and decision 17 say: In, Maybe, Pass.**

| Vote | Means | Counts as |
| --- | --- | --- |
| **In** | "I'd go there." | Counts towards the win (step 2 of the winner rule). Shown by name. |
| **Maybe** | "Fine by me, not my first pick." | Not an In and not a Pass. Breaks a tie after Pass (step 4). Shown as a count. |
| **Pass** | "Rather not." A soft no. | Counts against (steps 3 and the guard). Shown as a count. |
| No tap | Nothing said. | Counts as nothing (GD-9: silence is not a vote). |
| **Can't** | "I can't go there" (separate from the vote; one per person per plan, with a private reason). | A member's Can't removes the place; a guest's does not (below). Shown as a count. |

The database keeps room for a fourth value, **Love**; the app and web never offer it, and a stored Love counts as In. Dropping Maybe is a **provision** to revisit with pilot data (decision 17, decision 38 on GD-16); until the founder decides that, the three buttons stay. "Maybe to all" is not offered.

| Person | Taps |
| --- | --- |
| Organiser | Simple mode's steps, plus 1 to open the vote, their own votes, 1 to lock and 1 to book: at most about 15. |
| Friend | "I'm in, Mama Rocks works" (an In on the leader) is the top button. Then In, Maybe or Pass on the rest if they wish: **2 to 7 taps**. Optional: one Can't (2 taps), one place added (3 taps). |

Also cut from the open vote to keep it short: the second suggestion per person (now 1), the private-needs screen, swipe on the guest page, and time slots unless the organiser chose a "when?" plan (shapes B and C). Swipe stays in the app as another way to vote: right In, left Pass, tap Maybe.

## Plan shapes and time slots

| Shape | Fixed | Open | Friends do | State at share |
| --- | --- | --- | --- | --- |
| A `pick_place` (default) | time | place | Simple mode: pick one of 2 or 3 options. Open vote: In / Maybe / Pass on up to 6. | open |
| B `pick_time` | place | time: up to 3 slots, same day at MVP | In or out; tap the slots that work. Under "More options" only. | open |
| C `pick_both` | nothing | slots and places, one round | Under "More options" only. | open |
| D `rsvp` | time and place | nothing | In or out. No votes, no Can't, no re-pick asks. Also what "Let Tilly pick" makes. | **locked**, reason `organiser_pick` or `concierge_pick` |

Slots: up to 3, set by the organiser. Most people in wins; a tie goes to the earlier slot. On shape A, "In, but later" is a note to the organiser, who can move the time. Shape D's "RSVP by" (K4) is a prompt to give the venue the final number, not a cutoff. Area and a shared budget line are optional on any shape.

## Flow, step by step

### Step 1. Create
- **New plan**, or one message to Tilly ("dinner Friday at 8 with the crew"; in the app, or in a 1:1 WhatsApp chat, decision 36).
- Choose the crew or new people, the occasion (Breakfast, Brunch, Lunch, Dinner, Munchies, Drinks, Coffee, Night out, Event, Party, Date, Birthday, Team outing), the day and the time. "Same as last time" fills it.
- Three presets and five occasions are one tap each. The shape is A unless the organiser picks another under "More options".

### Step 2. Options
- Tilly offers 3 options that fit the crew: profile limits of everyone known (allergy, diet, faith, age), opening hours, the head count, and the top 300 checked venues first (place facts with a checked date, `plan/12` 5.1).
- The organiser keeps them ("use these 3"), picks 2 or 3, adds one by search or by pasting a Google Maps or Instagram link, or taps **"Let Tilly pick"**.
- Places that break a profile limit are never offered and cannot win. Unknown allergen data: the place is allowed, flagged "not confirmed for X", and loses 0.1 in the fit score, even with a severe allergy (decision 10). The flag stays visible on the pick and on "It's on".

### Step 3. Share
- One message, posted by the organiser in the crew's own WhatsApp group (or any chat): "Wanjiru started a plan: Dinner, Fri 8pm. A, B or C? Tap to say you're in: [link]". The share message holds the top 3 "in no order".
- **Plansy never joins, reads or posts in the crew's own WhatsApp group.** Meta's business platform does not allow it, and decision 36 rules out unofficial tools. Anything the group should see is a line or card the organiser posts (`plan/12` 1.7 and 8). Two exceptions, both from decision 36: a Plansy-made Plan group, which each member joins by their own yes (V1 at the earliest); and the hand-run desk test (WG-T, consent C-WAG-T) in the March beta weekends (N-23), run by a person, never in code. Design: `docs/product/audits/2026-11-30-whatsapp-agent-design.md`.
- Other invite sources: recents, a crew, a 6-letter keycode. Phone-contact matching comes **at launch, hashed, at first use** (decision 31, N-22), not in the beta.
- The organiser can add friends by name (named guests) and tap "The group said 2" when the chat decided (T5).
- Maximum 40 people per plan (bigger is an event, `09`).

### Step 4. Friends answer
- The link opens a light web page (under 300 KB first load). Before "I'm in" it shows the place or options, the time and a **count** ("Wanjiru + 3"), no friends' names. After joining: first names of who is in.
- One tap, "I'm in, B works", is both the RSVP and the pick. A first-time visitor gives a first name or taps a name chip ("Are you Brian?", shown only for named guests the organiser ticked "they know"). A chip claim puts the visitor **in** as Brian and can never mark Brian out; the organiser sees "Brian joined from the link" and can undo it.
- Right after "I'm in": **"Get updates on WhatsApp"**. It opens the guest's own WhatsApp with a ready message to the Plansy number; the guest starts the chat, which is the opt-in (WG2). From then on they are reachable. Before the live number exists, guests are reached only by lines the organiser posts.
- The light-guest limit of one per browser is weak (a private window is a new guest): the organiser sees every guest by name, sees "2 guests called Brian", and can remove a guest with their votes.
- In the open vote, friends also vote In / Maybe / Pass, may tap one Can't, and may add one place (step 5).

### Step 5. The open vote: suggestions, Can't and what people see
Only when the organiser opened the vote. In Simple mode none of this is shown.

**Picks when the vote opens (keeps people's choice).** If friends already picked in Simple mode, opening the vote ("More options", also after sharing) turns each pick into an **In of kind `vote` on the same place**. Each friend holds **at most one In per place**, and nobody is counted twice: a friend who votes on a place they picked changes that one answer, it does not add a second. Picks are never dropped. Example: 3 friends pick B, the organiser opens the vote, 2 friends vote In on C. B has 3 In and C has 2, so B leads; C wins only if more friends vote In on it. If one of the 3 B pickers also votes In on C, they hold one In on B and one on C (two places, one In each), so B still has 3. If a B picker votes Pass on B, that replaces their In. Friends who have not voted again keep their pick as their In.

| Rule | Detail |
| --- | --- |
| Who can suggest | Members and light guests 1 place each; the organiser fills the rest; named guests none; Tilly 2 at most, giving way to people's picks. |
| List size | 6. When full, a person's place replaces the lowest Tilly pick with no In; else their own oldest; else the organiser is asked. |
| Suggestions close | K3. The organiser can still add one. |
| A member's Can't | Removes the place. The organiser sees a **count** of Can'ts per place, never who or why. |
| A light guest's Can't | Does not remove. The organiser sees "A guest can't do this one" with Keep and Remove. |
| Override | The organiser may keep a place despite a tapped Can't, never one that breaks a profile limit. The decided card then says: "Wanjiru kept this place although 1 person said they can't." |
| Floor | Can'ts never take the list below 2 places. Past that, a Can't becomes a note to the organiser. |
| What people see | **In by name** (after they have joined). **Maybe, Pass and Can't as counts.** Totals only **after your own vote**. A different list order per person. (GD-10, accepted in decision 38. This changes decision 4's "live totals" to "totals after your vote"; decision 4's other half stands: the vote screens and the privacy notice say plainly that a small plan is not anonymous, since in a plan of two or three the counts can show how each person voted.) |
| What that does not hide | The leading place is public: it is on the top button, in the link preview and in the nudge text. The shuffle and late totals only stop the rest of the list being read top-down. |
| New places while voting | Join the list; earlier votes stay; one grouped notice to reachable voters. |
| A limit that hides most of the list | When one person's budget cap removes more than half the places, they are asked privately to loosen it; the organiser sees "One limit is hiding 5 places". Allergy, diet and faith are never questioned. |
| An 18+ place and a missing age answer | The place stays blocked until everyone going has said they are 18 or older; no answer counts as not confirmed. Each person is asked privately, on WhatsApp before the vote too. The organiser sees that an age answer is missing, never whose, how many, or whether it was a no. Someone only invited is not counted in that line. |
| Late joiner with a profile limit | Before the lock: the list is re-checked. After: they are told privately and get a re-pick ask outside the two per plan. |

Private settings: each member's profile holds allergies, diet, faith and taste. In the open vote a member may also set a private budget cap and "not tonight" items; Simple mode applies profile limits unseen. Nobody sees anyone else's private settings. The group sees only the effect: "Some places were hidden to fit everyone's budget and needs."

### Step 6. Cutoff and lock
- **No quorum and no extension** (GD-2). The leading place exists from the first minute and wins at the cutoff.
- **The cutoff is K1.** At K1 the organiser sees "Lock on X? Yes / Pick another"; at **K2** it locks on the leader. Reason `deadline`, or `default_pick` when nobody but the organiser replied.
- **Early agreement:** when K5 is met, or everyone who is in has voted on everything and the number in equals the head count, the organiser gets "Lock on X now?" (T3). **There is no automatic "everyone voted" lock**; it is a prompt.
- **"Just pick"** (GD-1): the organiser or co-organiser can lock on any place that breaks no profile limit, at any time. Against the vote it asks first ("The group is leaning to X, 3 In. Pick Y anyway?") and the decided card always shows the vote (GD-14).
- **"We decided in the chat"** (T5): lock with that place; votes kept, not counted.
- Locking never sends a new request to a venue.
- Shape D is locked from the start.

### Step 7. The winner rule and "why this won"
Simple mode: most picks; a tie to the organiser's pick, then the fit score. Lines: "Cultiva won. 3 of 5 picked it." / "A tie, 2 each. Wanjiru's pick, Cultiva, stands." / "Plansy's pick, confirmed by Wanjiru."

The open vote (GD-8):

| Step | Rule |
| --- | --- |
| 1 | Remove every place that breaks a profile limit, hours or the head count, and every place removed by a Can't. |
| 2 | Most **In** wins. |
| 3 | Tie: fewest **Pass**. |
| 4 | Tie: most **Maybe**. |
| 5 | Tie: the shorter trip for the person travelling furthest (start areas members gave; skipped with fewer than 2 known). |
| 6 | Tie: the higher fit score (below, no stand-in votes). |
| 7 | Tie: the organiser picks; at K2 a seeded coin flip. |
| Guard | A place cannot win if more than half the people who voted **on that place** passed on it, while another place is still in. A Maybe is not a pass. |
| No votes | The fit score chooses; the organiser is asked (T4). |

The engine returns a `why` object; the decided card shows one line: "Mama Rocks won. 4 of 5 said In, nobody passed." / "3 In each. Mama Rocks won because fewer people passed." / "3 In each, nobody passed. Mama Rocks won with more Maybes." / "A tie. Mama Rocks is the shorter trip for whoever travels furthest." / "Nyama Mama had the most In, but more than half of those who voted on it passed. Mama Rocks won." / "Wanjiru picked this. The vote had Nyama Mama ahead, 3 to 2." / "Decided in the group chat." / "Quick re-pick: Mama Rocks 4, Nyama Mama 2."

Step 4 (most Maybe) is how this file applies decision 17 to the winner rule of `plan/12` 1.9, which still reads In and Pass only (see `plan/12` section 11, open items).

### Step 8. Decided: "It's on"
- A short "deciding..." moment (under 2 seconds; the 2020 decision splash), then the decided card: the winner, the "why" line, the time, who is in, the runners-up (collapsed), the booking status, and "what happens next". No vote buttons (2020 final notes).
- Reachable friends get "It's on"; for the rest, the organiser gets the card as an image and a line to post.
- Members can still tap "Can't make it". A late joiner lands on the card: one tap in; the vote stays closed.
- Messages follow the cap in `plan/12` 1.7: a friend gets "It's on", one reminder, and one more only if the place or time changes.

### Step 9. Book
The booking agent acts **for the customer** (GD-0a). Nothing is sent to a venue without the organiser's (or co-organiser's) tap on a sheet showing the exact message. One active booking attempt per plan. Full rules: `plan/12` section 2 and `plan/03` section 8.

| Route | What happens |
| --- | --- |
| Tilly books (agent or, in the pilot, the desk) | The organiser taps Book. Tilly or the desk asks the venue: "Hello, this is Plansy's booking assistant (an AI), booking for our customer Wanjiru…". Only to a venue number the desk has confirmed by a call (GD-18). Inside the agent's sending window (K6) and, while a person stands in for the agent, inside desk hours (K24). Chase at K10, "no reply" at K11. |
| Message the venue | One tap opens the organiser's own WhatsApp with the request written. |
| Call the venue | One tap; the script stays on screen. |
| Walk in | "We're going anyway." Walk-in places that fit the head count appear at K13. |

- **"Did they say yes?"** after a self route (K12): Yes / No / Another time / Still waiting / Wrong number. Yes marks the plan booked, "Confirmed by you". Wrong number flags the place and hides its one-tap buttons until checked.
- **Hold a table** (GD-5): when the lock would come too late for a table, the organiser can tap "Ask them to hold a table" while the plan is still open (or at once on shape D). One hold per plan, one per crew per night. The hold sheet shows the confirm-by time (K7) and, word for word, the confirm, release and "may we confirm by X instead?" messages. The same tap gives a **standing approval** for those later messages (`plan/12` 2.4). When the plan locks on the held place and the guards pass, Tilly confirms with no new tap; if it locks elsewhere, is cancelled or moved, or K7 passes, Tilly releases it (K15). No venue claim or sign-up is needed. Life of a hold: `plan/12` 2.3, the only place it is defined.
- **The head-count rule** (the only one): the head count defaults to everyone who is in and can be set by hand. After a table is asked for, a change of 1 is never sent (the venue is told on arrival); a change of 2 or more goes to the venue after one tap. A hold confirms with no new tap only within 1 of the count on the hold sheet.
- **Still on** (K14): for a confirmed table, one tap "Still on for 8pm, 6 people?" Any one "Still on" keeps the table.
- **Money**: Plansy takes no payment from venues and builds no venue fee (decision 37, GD-6). If a venue asks for a deposit, pre-payment or card number, the organiser sees the venue's own words and "Pay the venue directly if you choose to. Card details never go through Plansy or our desk", then can tap "Deposit paid". Deposits through M-Pesa are V1 (`plan/03` section 9).
- Labels on the card: "Booked with Plansy" (the venue said yes to the agent or desk), "Confirmed by you", "Walk-in", "Not confirmed yet", "Held until 3:20pm", "Table lost".

### Step 10. When things change

| Case | What happens |
| --- | --- |
| **The venue says no, or no reply** | The next place that passes step 1 of the winner rule, whatever its score, one tap. Another time at the same place first if the venue offered one. |
| **The venue says yes, then cancels; or "Problem at the door"** | The card stops saying "Booked". The organiser and co-organiser are pushed at once, outside the message cap and quiet hours (GD-16). Offered together: the next place, a call script, walk-in places. |
| **"Ask for another place" (re-pick, GD-12)** | Someone who is in and whose pick did not win (or who passed on the winner, or whose suggestions all lost, or whose In was overridden, or who joined late with a limit the winner breaks) can ask once. Two asks per plan. From the lock until K16. Only the organiser and co-organiser see it. They choose: **Keep**, **Swap** (runner-up or the asker's place), **Quick re-pick** or **Pick another**. No answer: the ask lapses at K17. Not on shape D. The organiser can turn asks off. |
| **Quick re-pick** | At most 3 places; **In / Maybe / Pass**, as in the open vote; ends at K18. Most In wins; a tie keeps the current place. Once per plan. Offered only when at least one other reachable person is in; otherwise the organiser gets a line to post. In a re-pick a confirmed table is kept until the new place confirms (GD-13). |
| **The organiser goes silent** | After an unanswered prompt, at K9, one reachable member is asked "Can you help book?"; the next one 30 minutes later. The helper becomes co-organiser (GD-7). |
| **Cancel or move the day** | Cancel: the sheet shows the exact venue message and the tap sends it (agent route) or gives the text (self route). Move: always a change request to the venue first, never a silent cancel. Members are asked In or Out again. Rules per route: `plan/12` 2.5. |
| **Someone drops after booking** | The head-count rule. Under 2 left: keep or cancel? |
| **The organiser leaves or deletes their account** | The role passes to the co-organiser, else to the first member who joined; the table stays. Deletion releases holds first; a confirmed table is cancelled by the delete tap unless a co-organiser accepts it within 24 hours. |
| **Start my own plan** | Any member can fork a plan; joining the new one asks "Leave Wanjiru's plan?" A crew holds one table per night across its plans. A free-text "then:" line covers a second stop. |
| **Same crew every week** | "Repeat this plan", or the weekly prompt (K23): same crew and shape, fresh picks; last winner is not the leader. |
| **Re-open the vote** | Rare. A hold is released first; a confirmed table is cancelled first, on its own sheet. |
| **The night happens outside the app** | "We're here" at the table time; "Did you go?" next morning (K20). Every night is counted. A customer's own "No, we didn't go" never counts against them. |
| **Nothing passes the limits** | Tilly says which shared setting to loosen ("budget and halal together leave nothing open at 11pm") without naming anyone. |
| **Everyone passes on everything** | Tilly offers 2 new places; "Just pick". |
| **Too few people** | Fewer than 2 in at K1: go anyway, move, or cancel? |

### The plan link and the crew link
- Before "I'm in" the link shows the place, the time and a count, no names. After joining, first names. Named guests show as "+1 guest" until "they know" is ticked.
- **Crew link:** one stable link per crew. It shows only "Join Otieno's crew" until the visitor has joined that crew once. With more than one live plan it shows a chooser.
- The organiser can reset a plan link or a crew link; the old one stops working.
- A forwarded link opened by a stranger shows place, time and a count, no names. If they join, the organiser sees a new name and can remove them or reset the link.

## The fit score

The fit score no longer decides the winner: **the count decides** (the winner rule). The score orders Tilly's options, breaks ties (Simple mode, step 6 of the open vote), and chooses when nobody voted. There is no veto and no stand-in vote.

All scores are between 0 and 1.

### Hard filters (applied first)
A place can win only if:
- It is open for the time (or the booking slot), as far as we know.
- It meets every "in" member's allergy, diet and faith limits, and "not tonight" items, based on the best data we have. If the data is unknown, the place is allowed but flagged "not confirmed for X", and loses 0.1 (decision 10, above).
- Its price per head is at or below the lowest private budget cap, with a 10% margin.
- It can take the head count (if known).
- Age rules fit everyone (18+ venues only if all members declared 18+; the venue's limit wins for events, decision 7).

### Member score for a place
For each member *i* who is "in", and each place *p*:

```
u(i,p) = 0.50 × V(i,p) + 0.20 × T(i,p) + 0.15 × R(i,p) + 0.15 × B(i,p)
```

| Part | Meaning | How it is calculated |
| --- | --- | --- |
| V | Vote | In 0.8, Maybe 0.55, Pass 0.0 (a stored Love counts as In). Simple mode: a pick is In on that option. **No vote: no stand-in.** V is left out for that member and place; G1 sets how the other three parts are scaled. |
| T | Taste match | From the member's taste profile and the place's features (cuisine, vibe, tags, music, venue type). Starts with the onboarding picks; learns from history (A9). |
| R | Reach | 1 − min(1, travel_minutes(i,p) / 60). Travel time from the member's start area at the chosen time. If unknown, use the group median. |
| B | Budget comfort | 1 if price per head is at or below the member's usual spend; falls linearly to 0.5 at their private cap. |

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
| min u | How happy the least happy member is. |
| Fairness_travel | 1 − (0.5 × average travel + 0.5 × longest travel) / 60 minutes, floored at 0. |
| Q | Quality: our trust-weighted rating, shrunk towards the city average when there are few reviews (Bayesian average with 10 "virtual" average reviews). Friends' ratings count double. Outside ratings only where the data plan allows (`08`). |
| A | Bookability: 1.0 instant booking, 0.85 venue usually replies on WhatsApp within 30 min, 0.7 call only, 0.6 walk-in with known queue, 0.4 unknown. Uses the place facts (`plan/12` P1). |
| Penalties | 0.15 for each Pass beyond the first; 0.1 for "not confirmed" diet data; 0.05 if the place won this crew's last plan (variety). |

### Fairness memory (V1, D18)
Each member carries a fairness credit *f* between 0 and 0.2. When a plan locks on a place that member said Maybe or Pass to (or that scored in their bottom third), *f* rises by 0.05. When a plan locks on a place they said In to, *f* resets to 0. It weights their u(i,p) by (1 + f) in the mean. Per crew, never shown as a number ("Plansy keeps it fair over time").

### Weights are settings
All weights are configuration per city and per occasion. They are tuned by A/B tests (`13`), not changed by hand in code. The card shows the "why" line in plain words, never the numbers.

## Edge cases not covered above

| Case | What happens |
| --- | --- |
| Member changes budget after the lock | Ignored for this plan; noted for next time. |
| Event plans | Places are events; A uses ticket availability; R uses travel to the venue; price per head is the ticket price plus a typical spend. |
| Multi-stop nights (V1) | Each stop is scored separately; travel between stops counts in R. Until then, the "then:" line. |
| Big groups (over 12) | Tilly picks on. Over 40 people is an event (`09`). |

## What the group sees, in words

On the decided card: "Kilimani Rooftop won. 5 of 6 said In, nobody passed." Below: "How we decide: everyone counts the same, nobody is sent where they can't go, and the place most people are happy with wins."

## Decision rules and simulation (ps34, 9 Dec)

Today's rules for the group flow behind the plan screens (plan/19 3b.3; F13, F20, F21), written so a test can check each one. Code: `packages/huddle-engine/src/v2/flow.ts`; the simulation: `packages/huddle-engine/src/simulate-v2.ts`. No new screens: these sit behind the ones Nilay approves.

| Rule | What it says |
| --- | --- |
| R1 Join and pitch | Open vote only. When the organiser sets a "join and pitch until" time, people join and add places until then, and nobody votes or taps Can't. The vote opens at that time; after it only the organiser (or co-organiser) adds a place. The time must be in the future and before the cutoff (K1). Without one, the plan works as before (suggestions close at K3). |
| R2 When the vote decides | Only when everyone who is in has voted (one pick each in Simple mode, a vote on every place in the open vote), or the time ends (K1). Before that the leader shows but there is no result. The result goes to the organiser to confirm; K2 still locks on the leader if nobody acts. |
| R3 Simply decide | The organiser gets the options in order (Simple mode's rule). Anyone who is in may turn down the one on top ("Not this one"); the second best then comes up, with the line "Place B was turned down, so Place A, the next best, comes up." A named guest's or an out person's reject does not count. Nothing left: Plansy offers 2 new options, or the organiser opens the vote or just picks. |
| R4 Every result | A winner, one reason line, and the runner-up whenever another place could win. |
| R5 Who decides | Only the organiser, or the co-organiser they made, confirms, overrides ("Just pick", to any place that breaks no limit) or books. A member or guest never can. |
| R6 No dead ends | Every result maps to one next action: wait for votes, wait for pitches, organiser confirms, organiser picks (tie or no votes), offer new options (nothing can win), or book. |

**The simulation.** Many made-up groups of 1 to 12 people (every size equally often), with light and named guests, people who dropped out, late joiners, Simple mode and the open vote, 1 to 6 options with some breaking a profile limit, fit scores with ties, nobody / some / everyone answering, Can'ts, rejects, and clocks before and after the cutoff. Each result is checked against nine hard limits: the winner never breaks a limit (H1); is an option that was not removed or turned down (H2); a decided result has a reason line, names its winner and a runner-up when another place could win (H3); every result has a next action, and "offer new options" only when nothing can win (H4); Simple mode's winner has the most picks (H5); the open vote's winner has the most In unless the guard stopped it (H6); no count is above the number of people who can vote (H7); "ready" only when all voted or the time ended (H8); late joiners who are in count and people who dropped out do not (H9).

**Bad pick found and fixed.** The first run broke H3 in 101 of 6,000 groups: in the open vote, when the guard stopped every other place, the result named no runner-up. The runner-up is now the best of the guarded places. Re-run:

- Seed `ps34`, 6000 made-up groups.
- Group sizes: 1 500, 2 500, 3 500, 4 500, 5 500, 6 500, 7 500, 8 500, 9 500, 10 500, 11 500, 12 500.
- Modes: open 3019, simple 2981.
- Cases: with guests 3932, with late joiners 3160, nobody answered 1727, a tie on the top count 2513, an option breaking a limit 1915; Simply decide brought up a second best 358.
- Results: decided 4061, needs_organiser 1805, nothing_passes 134, simply:decided 1812, simply:needs_organiser 951, simply:no_second_best 218.
- Why lines: coin_flip 37, everyone_passed 38, fewest_pass 221, fit_score 255, guard 4, most_in 1434, most_maybe 62, most_picks 1616, no_picks_default 941, no_votes 917, organiser_tiebreak 43, shorter_trip 8, simply:most_picks 1537, simply:no_picks_default 951, simply:tie_fit 68, simply:tie_organiser_pick 207, tie_fit 84, tie_organiser_pick 340.
- Next actions: offer_new_options 134, organiser_confirm 3381, organiser_pick 1805, simply:offer_new_options 218, simply:organiser_confirm 1812, simply:organiser_pick 951, wait_for_votes 680.
- Hard limits broken: 0.

The test `packages/huddle-engine/test/v2/simulate.test.ts` runs the same seed on every test run, so a rule change that breaks a hard limit fails there.

## After the decision: messages, booking and the bill (ps34, 9 Dec)

The rules below are code, each with tests. The numbers live in one place per package (`FLOW_TIMES` in
`packages/huddle-engine/src/v2/ktable.ts`, `BOOKING_TRUST` in `packages/huddle-engine/src/booking-trust.ts`,
`LIMITS` in `services/agents/src/booking/state-machine.ts`).

### Reminders, headcount and alerts (T34, T35, T37; `huddle-engine/src/v2/night.ts`)

- **N1 Reminders** go only to people who owe an answer: in, able to vote, reachable, and silent. The organiser
  never gets one. Two at most: halfway to the cutoff and an hour before it, at least 20 minutes apart. A slot
  that is past or too close is left out (so a plan made late in the day may get one). Each person gets each
  slot once. Locking the plan stops them.
- **N2 "Nudge N people"** is the organiser's button: the same people, each at most once an hour.
- **N3 "Still coming?"** goes to members who are Going, 2 hours 30 before the table (never inside the last hour),
  once. "No" sets them out and changes the headcount; if a table is held, the organiser gets a resize offer
  (a change of one is told on arrival, more needs one tap). "Late" tells the organiser.
- **N4 The pinned note and change alerts** (time, place, booking confirmed or given up) reach Going and Maybe
  only, not the person who made the change, and not named guests (they have no app).

### Venue request and the time-out ladder (T43; `services/agents/src/booking/ladder.ts`)

- **L1** The request is one line: "Table for 6, Fri 8pm, Amani. Reply 1 = yes, 2 = other time, 3 = full".
  "1" and "3" are read by rules; "2" with a time is a counter-offer; "2" alone goes to the reader, which asks
  which time.
- **L2** WhatsApp the venue, wait (20 minutes at peak, 30 otherwise), nudge once, call at 45 minutes, then the
  next best place. A "no" or "full" goes straight to the next best. The hard stop is 2 hours before the table.
- **L3** A venue that is not bookable skips the WhatsApp rungs: call, then the next best.
- **L4** Nothing is "booked" without the venue's reply, or the organiser's own word on the self route
  ("Confirmed by you").
- **Wrong booking, undo**: the organiser takes back a self booking within 30 minutes of recording it. Nothing
  goes to the venue, it is not a cancel, and it never counts as an open table or a no-show. After 30 minutes it
  is a cancel.

### Who may book, and the bookable line (T45; enforced by the server)

- **B1** An organiser holds at most 2 tables at once on their other plans (a request on the go, or a confirmed
  table still ahead). A third is refused, also when two are recorded at the same moment.
- **B2** No-shows count for 90 days: at 2, walk-in only; at 3, bookings are paused.
- **B3** A venue's record is counted from the requests sent to it in the last 180 days: answered out of asked,
  and the median time to the first answer. Under 3 requests it is new, and bookable.
- **B4** Bookable when it answers at least 60% of requests with a median inside 45 minutes. The line under the
  place says so ("Plansy can ask for a table here. Answers 3 of 4 requests, usually in 20 min.") or says
  "Call them yourself".

### The bill split (T40; `apps/api/src/modules/squareup`)

- Equal, or pick your items, from a typed bill. Service charge and VAT are typed as extra lines and shared in
  proportion to what each person had (or equally, if the collector picks that). Shares add up to the bill to the
  shilling.
- Guests who came by the plan link are in the split by name. They see the list and the collector's M-Pesa
  number on the link, and mark their own share paid (M-Pesa or cash).
- Who has paid: only the person who owes a share marks it paid; only the collector (who paid the bill)
  confirms, says not received, lets someone off, or reminds (members only). "Paid in cash" from the payer waits
  for the collector; from the collector it is confirmed at once.
- Plansy never holds money: people send M-Pesa to the collector's own number. The number is shown only while
  the split is open.
