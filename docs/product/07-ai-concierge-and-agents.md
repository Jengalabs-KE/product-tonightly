# 07. AI concierge and agents

The AI layer is called **the concierge** in these docs; in the app its name is **Tilly** (`brand/BRAND.md`). Behind it are several agents with narrow jobs, shared tools and one set of rules. The language model provider is chosen in the build plan (`plan/`); nothing here depends on one provider.

## Rules for every agent

1. **Booking or paying always needs the user's tap.** No agent books a table, buys a ticket, pays a deposit, sends money or accepts a fee without a tap from the user who pays (or the organiser for a group booking). M-Pesa payments also need the user's own PIN on their phone.
2. **Messages to venues on the user's behalf need a tap too.** The first message to a venue for a plan is approved by the organiser or co-organiser ("Send request", or "Ask them to hold a table"). Follow-ups inside that same booking (confirming the name, answering "what time exactly?") may go without a new tap if they stay inside what the user approved (date, time, head count). **Standing approval for a hold** (`plan/12` 2.4): the tap on the hold sheet also approves the later confirm, release and "may we confirm by X instead?" messages, each shown word for word on that sheet, within a fixed range (place and slot exact, head count within 1). A swap sheet's tap likewise approves cancelling the old table once the new place says yes. Nothing else is sent without a new tap.
3. **The agent says it is an AI** in every message or call to a venue or a person outside the app.
4. **No invented facts.** If the agent does not know (hours, allergens, price), it says so and shows where facts came from.
5. **Hard limits are hard.** Allergies, diet, faith and age limits are never traded away for a better score.
6. **Everything is logged** (M2): what the agent saw, did, sent and spent. Users can see their own agent history.
7. **Cost guardrails** per user, per plan, per venue and per day (below). When a limit hits, the agent degrades gracefully (cheaper model, fewer tool calls, or "tap here to do it yourself").
8. **Private data stays private.** Agents see only what the task needs. The suggestion agent sees group members' limits but never reveals whose they are.
9. **Never read private WhatsApp groups**, logged-in social pages or anything behind a login that is not the user's own Plansy data. **Exceptions (decision 36):** (a) a Plansy Plan group, which is a group Plansy itself creates for one plan and which each member joins by their own yes (consent C-WAG). There the agent acts only on messages meant for it and drops the rest unstored. The group is deleted 48 hours after the night. V1 at the earliest, only if the hand-run test passes, Meta grants the badge and the advocate agrees. (b) The hand-run test itself (WG-T, consent C-WAG-T): a person on Plansy's desk, never an agent, may be in a crew's own group after every member's yes, and leaves 48 hours after the night.

## Autonomy table

| Action | Agent may do alone | Needs the user's yes |
| --- | --- | --- |
| Search, compare, shortlist, explain | Yes | |
| Offer 3 options in Simple mode; "Let Tilly pick" one (the organiser's tap locks it) | Yes | |
| Add up to 2 picks to an open vote, giving way to people's picks (GD-15) | Yes (organiser can turn off) | |
| Post summaries and reminders in the plan | Yes | |
| Send reminders to members (push; WhatsApp to members who opted in) | Yes | |
| Send a booking request, or ask a venue to hold a table | | Organiser's or co-organiser's tap |
| Confirm or release a held table, inside the hold sheet's range | Yes (standing approval, `plan/12` 2.3, 2.4) | The tap on the hold sheet |
| Follow-up messages within the approved request | Yes | |
| Change time, size or venue of a booking | | Organiser's tap (a head-count change of 1 is never sent; `04` step 9) |
| Accept a venue's counter-offer (another time) | | Organiser's tap |
| Cancel a booking | | Organiser's tap |
| Place an AI voice call to a venue | | Organiser's tap ("Call for me") |
| Buy tickets, pay deposit, pay bill share, chip in | | Each payer's tap and PIN |
| Post a review | | Author's tap |
| Reply to a review for a venue | | Venue staff's tap |
| Publish a discovered place or event | Yes, above the confidence threshold (`16`) | Human check below it |
| Share live location | | User's tap, per night |

## 1. Concierge chat (personal) (I1)

- **Where:** the Ask bar and tab in the app and web app. On the Plansy WhatsApp number (O10) the concierge is limited to a narrow business service: plans, votes, reminders, bookings, forwarded posters and short going-out finds. Meta's WhatsApp Business terms have barred general-purpose AI assistants since 15 Jan 2026, so off-topic requests on WhatsApp are politely refused (see `17`). **Free planning in 1:1 chats (decision 36):** an organiser can run a whole plan with Tilly from one message ("dinner Friday at 8, take everyone's suggestions"), and friends who choose it get updates in their own 1:1 chat. Caps: 4 plans a month per organiser, and at most 4 messages a plan to a friend. Consent C-WAC applies (`docs/legal/07`).
- **Triggers:** user opens Ask, speaks, or sends a WhatsApp message; deep links from search ("ask about this place").
- **Tools:** place and event search (our database), the ask-anything finder (`17`), the user's profile and history, maps and travel times, booking routes, plan creation, calendar.
- **Does alone:** answers, suggests, starts a draft plan, drafts invites.
- **Needs yes:** booking, paying, sending to a venue.
- **Failure handling:** if it cannot find a good answer, it says so, offers the closest options and "I'll keep looking and message you" (O13, V1).
- **Cost guardrails:** see the finder depth levels in `17`. Monthly allowance of concierge turns by tier (`docs/business/06`): Free 40 (soft cap), Plus 200 [open], Crew 400 [open] (paid tiers from 2028; Plus and Plus Group limits are Open: Nilay decides). Within that, at most 30 large-model turns a day; then a smaller model.
- **Tone:** short, warm, local. Understands English, Swahili and Sheng; answers in the user's language.

## 2. Group concierge (I2)

- **Where:** inside a plan's chat. Called with "@Plansy" or the concierge button. **On WhatsApp the group concierge works beside the crew's own group, never in it** (Meta's business platform does not allow it; decision 36). It works in three places: the organiser's 1:1 chat, the plan link, and lines the organiser posts (`plan/12` 1.7). A Plansy-made Plan group is the only exception for the agent (rule 9). Design: `docs/product/audits/2026-11-30-whatsapp-agent-design.md`.
- **Triggers:** a member asks; the plan stalls before the cutoff (K1); the plan locks; a booking fails. Every time and limit is in `plan/12` section 1.6 (K1 to K24).
- **Tools:** the plan state, members' public answers, the suggestion agent, the booking agent.
- **Does alone:** summarise ("3 people are in, Friday 8pm looks best, Kilimani Rooftop leads"), answer questions about places, add picks.
- **Never:** reveals a member's private budget or limits, or who said Maybe, Pass or Can't (only In is shown by name, `04` step 5); votes itself; pushes the group toward a paid placement.
- **Failure:** if the group is split, it says so and points the organiser to "Just pick" or a quick re-pick (In / Maybe / Pass on at most 3 places, `04` step 10).

## 3. Suggestion agent (I3)

- **Triggers:** plan time set; a member asks for more ideas; re-plan when full; "Surprise me" (B8).
- **Inputs:** merged group taste (weighted average of members' taste vectors), all hard limits, budget caps, start areas, time, occasion, group size, past plans.
- **Method:** filter by hard limits and opening times, score candidates with the fit score in `04` (using taste and reach, since there are no votes yet), top 300 checked venues first, then pick 3 that are good **and different** from each other (for example different areas or styles), and write one-line reasons.
- **Does alone:** offers 3 options in Simple mode, or one for "Let Tilly pick"; in an open vote adds at most 2 picks (marked "Plansy pick").
- **Failure:** if fewer than 3 places pass, it explains in general terms which limit blocks ("nothing open after 11pm fits the budget"), without naming anyone.
- **Cost:** ranking runs on our own scoring code; the language model only writes the reasons. About one model call per plan.

## 4. Booking agent (I4)

The booking agent acts **for the customer** (GD-0a, decision 38): hold, request, confirm, chase, change, cancel, release, runner-up. It is user side; nothing on the venue's own side is built in the pilot, and Plansy takes no payment from venues (decision 37). It is in the beta in code (N-5), with **the desk** (people following the same states by hand) as the fallback until each venue is on the live number. In the paper pilot from 11 Dec the founder is the desk (N-9). The full rules are `plan/12` section 2 and `plan/03` section 8; times are the K numbers of `plan/12` 1.6.

Every first message or call says who it is (the booking assistant, an AI; or "Plansy's booking desk" when a person does it) and that it books **for a named customer**: "Hello, this is Plansy's booking assistant (an AI), booking for our customer Wanjiru."

**Hold a table** (GD-5): when the plan will lock too late for a table, the organiser can ask the agent to hold one. One hold per plan, one per crew per night. The venue is told the confirm-by time (K7) and hears "confirmed" or "released" by then. No venue claim or sign-up is needed. Life of a hold: `plan/12` 2.3.

Routes, tried in order of reliability for the venue (from the place's booking method, C17):

| Route | When | How | Timer and fallback |
| --- | --- | --- | --- |
| Partner system (V1) | Venue on a partner reservation system (Eat App first, if a deal is reached) | Check slots inside the window, book through the partner's API after the tap. | Instant. If no slot: offer the nearest times, then re-plan. |
| WhatsApp request or hold (MVP) | Venue has a WhatsApp number **the desk has confirmed by a call** (GD-18) | Sends a structured message from Plansy's venue number (approved template): "Hello, this is Plansy's booking assistant (an AI), booking for our customer Wanjiru. Could you hold a table for 6 on Fri 6 Dec at 8:00pm? We will confirm by 3:20pm today. Ref TNL-4F2K. Reply YES, NO or another time." (A request drops the hold line.) Reads the reply, confirms or asks once for missing details. Sends only inside K6. | One follow-up at K10. "No reply" at K11 (45 minutes from the first send); in desk hours the desk calls first. Then: "Message the venue" or "Call the venue" yourself, or the next place. A request is not sent inside 2 hours of the table (K6); a **hold** is not ended by that stop, only by K7. |
| Message the venue yourself (MVP) | Any venue with a WhatsApp number; the agent cannot reach it (outside K6 or K24, no confirmed number, a failed send, K11) | One tap opens the organiser's own WhatsApp with the request (or the hold wording, before the lock) written. Creates a `handed_off` booking with the code. | "Did they say yes?" at K12: Yes / No / Another time / Still waiting / Wrong number. |
| Call yourself (MVP) | Any venue with a phone | Shows the number and a script; the user answers "Did they say yes?" | As above (K12). |
| AI voice call (V1 pilot) | Phone-only venues, or WhatsApp did not reply | Places an outbound call; opens with "I'm an AI assistant calling for a guest"; asks for the table; handles "hold on", "what name?", "we only have 9pm". English and Swahili. Never records unless the law allows and the venue is told. | Max 2 attempts, 10 min apart. If unclear, a human ops person takes over (F5) in the first year. |
| Waitlist (V1) | Walk-in venues using our waitlist (K5) | Join the list for the party size; show quoted wait; message 5–10 min before ready. | If the wait goes past the window, offer other places. |
| Walk-in guidance (MVP) | No booking at all | "No booking needed; usually 10–20 min wait on Fridays." | n/a |
| Tickets (MVP) | Events | Link to the original ticket page (affiliate link where available). V1: group purchase. | If sold out: show the waitlist or resale on the official site, or similar events. |
| The desk (MVP; the pilot's booking route) | While a person stands in for the agent; groups over 15, corporate, stuck bookings | People on the desk use the same states, scripts and log, and call venues (calls may be made inside 2 hours). | **Desk hours K24** (pilot: Thursday to Sunday, 10:00 to 21:00; `plan/12` 1.6). The desk route is offered only when the table time is inside desk hours; otherwise the app offers the self routes and says why. The desk line is read at 10:00 on closed days. This replaces the year-one hours of `docs/business/01` section 9 for the pilot. |

- **WhatsApp rules (GD-18):** the agent messages **only numbers the desk has confirmed by a call**. The desk calls the top venues during the place-facts calls and asks; the yes, with the name and role of the person, goes in the venue's contact note (the call is not recorded). A venue that claims its page (N-21) and opts in to booking requests gives the same yes, and its number is still checked by the desk. For every other venue the organiser sends from their own WhatsApp ("Message the venue", a wa.me link with the request pre-written); no API, no cost, no policy risk. The first message uses an approved template; whether Meta accepts a request to a venue that is not our customer as a utility template is still being asked (WG4). We stop at once if a venue says stop.
- **Confirmation:** a booking counts as confirmed only on a clear "yes" from the venue (or partner API success). The agent reads the reply; when unsure (confidence below 0.9), it asks the venue to confirm in one word, or passes to a human.
- **Money asked:** the agent never agrees to a deposit, pre-payment, pre-order, card number or payment link. The organiser sees the venue's own words and "Pay the venue directly if you choose to. Card details never go through Plansy or our desk", and can tap "Deposit paid". With a deposit paid, a hold is never released by timer (`plan/12` 2.3). M-Pesa deposits through Plansy are V1 (`plan/03` section 9).
- **Honesty and goodwill:** one venue at a time per plan (the one exception: a replacement request beside a confirmed table during a swap); no inflated head count; "Booked" only on the venue's clear yes; goodwill limits on holds per venue and per organiser or crew (`plan/12` 2.6).
- **Cost guardrails:** max 6 WhatsApp messages and 2 calls per booking (a hold, its confirm and its release fit inside the 6); max 3 booking attempts per plan before human help; voice calls max 4 minutes.

## 5. Plan manager agent (I5)

- **Triggers:** plan locked; time-based (day before, 2 hours before, leave-now); member changes ("can't make it", "running late"); venue changes; end of night; next morning.
- **Tools:** notifications, WhatsApp to opted-in members, maps and traffic, ride deep links, bill split, payments (request only), calendar, review prompts.
- **Jobs:**
  - Reminders and calendar invites.
  - "Leave now" from live traffic (V1).
  - Head count (the one rule, `plan/12` 1.4): after a table is asked for, a change of 1 is never sent (the venue is told on arrival); a change of 2 or more goes to the venue after one tap from the organiser or co-organiser.
  - Still on (K14): for every confirmed table, one tap "Still on for 8pm, 6 people?" to the organiser, co-organiser and reachable people in. Any one "Still on" keeps the table.
  - Silent organiser (K9): asks one reachable member to help book.
  - Running late: tells the group; one tap, and the venue is told.
  - Bill split: reads a photo of the bill (V1), proposes a split (even, by item), sends payment requests; each person pays with their own tap and PIN.
  - Safe ride home: at the planned end time, offers a ride link and the "home safe?" check; tells the group when everyone is home. If someone does not confirm within 90 minutes of leaving, it asks once more and then notifies their trusted contact if they set one (L5).
  - Next morning: review nudge, photos into the group memory.
- **Failure:** if the venue cancels after its yes, the card stops saying "Booked" and the organiser and co-organiser are pushed at once, outside the message cap and quiet hours (GD-16), with the next place, a call script and walk-in places (`04` step 10).
- **Cost:** mostly rules and templates; the model is used for bill reading and free-text changes.

## 6. Review-writing helper (I6)

- **Triggers:** user starts a review; voice note recorded; the morning-after nudge.
- **Does:** turns a voice note into clean text in the same language mix; suggests criteria scores from what was said ("you said the service was slow: Service 2/5?"); suggests tags; checks for personal data (other people's phone numbers, names of staff with complaints about them) and asks to remove it.
- **Never:** changes the opinion, makes a review more positive or negative, adds facts not said, or posts without the tap.
- **Shows:** the original transcript next to the draft, so the user can see nothing was changed in meaning.
- **Cost:** speech-to-text plus one small model call per review.

## 7. Venue-side agent (I7, parked: later, if ever)

**Parked.** Decision 37: no venue payments for now, no venue fees or tiers, and nothing on the venue's own side in the pilot (GD-0). The notes below are kept for a later decision only.

- **Where:** connected to the venue's own WhatsApp Business number (with the venue's consent, through Meta's official platform).
- **Triggers:** a guest messages the venue to book or ask a question.
- **Tools:** the venue's hours, menu, allergens, deals, table capacity rules and bookings inbox (K4).
- **Does alone:** answers questions from the venue's own data ("Do you have vegetarian options?", "Are you open on Sunday?"); takes a booking request and puts it in the inbox as "pending".
- **Needs venue staff:** confirming bookings unless the venue sets auto-confirm rules (for example parties under 6 before 7pm); deposits; anything outside its data.
- **Failure:** hands over to staff with a summary; tells the guest "a team member will reply".
- **Cost:** not priced; no venue fee is planned (decision 37).

## 8. Discovery and data agents (I8)

Specs in `16-discovery-and-freshness-agents.md` (discovery of events and venues) and `08-places-data-plan.md` (place data). Summary:

| Agent | Job | Runs |
| --- | --- | --- |
| Discovery | Finds new venues and events from the sources in `16`. | Schedules in `16` |
| Extraction | Turns posters, posts and pages into fields. | On each new item |
| Enrichment | Fills missing fields (menu, price band, tags, booking method) from the venue's own site, menus and connected accounts. | New places; monthly |
| Freshness | Re-checks hours, closures, event status, sold-out. | Daily to monthly by type |
| De-duplication | Merges duplicates across sources. | On each new item; nightly sweep |
| Verifier | Scores confidence; publishes or queues for humans. | On each item |

They never publish below the confidence threshold without a human, and always keep the source link.

## 9. Ask-anything finder (O9, O10)

Spec in `17-ask-anything-finder.md`. It is the concierge's search engine: our database first, then the live web and social sources, with depth levels and cost limits per user.

## 10. Moderation helper (I9)

Flags spam, hate, threats, personal data and fake-review patterns for a human. May hide a review with a phone number in it until a human checks. Never deletes on its own.

## Cost guardrails (summary)

| Limit | Default |
| --- | --- |
| AI spend per monthly active user | Target under US$0.15 a month on average (see `08` and the business plan for totals) |
| Chat turns on the large model per user per day | 30, then a smaller model |
| Finder live and deep searches per user | See `17` (10 live searches a month on Free; deep search none at MVP, up to 2 a day from V1 inside the monthly allowance) |
| Concierge turns per user per month | Free 40 (soft cap), Plus 200 [open], Crew 400 [open] (`docs/business/06`) |
| WhatsApp messages per booking | 6 |
| Voice calls per booking | 2, max 4 minutes each |
| Booking attempts per plan before a human | 3 |
| Daily company-wide cap on paid APIs | Set in the cost dashboard (M4); alerts at 70%, automatic fallback at 100% |

## How we test agents

- A fixed test set of 200 real-style requests (Nairobi places, mixed languages) run before every release; booking agent tested against a sandbox of fake venues.
- Booking accuracy target: 99% of "confirmed" bookings are really confirmed (checked by a follow-up question to a sample of venues).
- Any agent can be paused by the ops team for one venue, one city or everyone (M2).
