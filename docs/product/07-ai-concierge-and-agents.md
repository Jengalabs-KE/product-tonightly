# 07. AI concierge and agents

The AI layer is called **the concierge** in these docs; in the app its name is **Tilly** (`brand/BRAND.md`). Behind it are several agents with narrow jobs, shared tools and one set of rules. The language model provider is chosen in the build plan (`plan/`); nothing here depends on one provider.

## Rules for every agent

1. **Booking or paying always needs the user's tap.** No agent books a table, buys a ticket, pays a deposit, sends money or accepts a fee without a tap from the user who pays (or the organiser for a group booking). M-Pesa payments also need the user's own PIN on their phone.
2. **Messages to venues on the user's behalf need a tap too.** The first message to a venue for a plan is approved by the organiser ("Send request"). Follow-ups inside that same booking (confirming the name, answering "what time exactly?") may go without a new tap if they stay inside what the user approved (date, time window, party size, budget).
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
| Add up to 3 picks to a group plan | Yes (organiser can turn off) | |
| Post summaries and reminders in the plan | Yes | |
| Send reminders to members (push; WhatsApp to members who opted in) | Yes | |
| Send a booking request to a venue | | Organiser's tap |
| Follow-up messages within the approved request | Yes | |
| Change time, size or venue of a booking | | Organiser's tap |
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
- **Cost guardrails:** see the finder depth levels in `17`. Monthly allowance of concierge turns by tier (`docs/business/06`): Free 40 (soft cap), Plus 200, Crew 400 (paid tiers from 2028). Within that, at most 30 large-model turns a day; then a smaller model.
- **Tone:** short, warm, local. Understands English, Swahili and Sheng; answers in the user's language.

## 2. Group concierge (I2)

- **Where:** inside a plan's chat. Called with "@Plansy" or the concierge button. **On WhatsApp the group concierge works beside the crew's own group, never in it** (Meta's business platform does not allow it; decision 36). It works in three places: the organiser's 1:1 chat, the plan link, and lines the organiser posts (`plan/12` 1.7). A Plansy-made Plan group is the only exception for the agent (rule 9). Design: `docs/product/audits/2026-11-30-whatsapp-agent-design.md`.
- **Triggers:** a member asks; the plan stalls (no new votes for 2 hours before the deadline); the plan locks; a booking fails.
- **Tools:** the plan state, members' public answers, the suggestion agent, the booking agent.
- **Does alone:** summarise ("3 people are in, Friday 8pm looks best, Kilimani Rooftop leads"), answer questions about places, add picks.
- **Never:** reveals a member's private budget, limits, or vote; votes itself; pushes the group toward a paid placement.
- **Failure:** if the group is split, it says so and suggests a tie-break or quick re-vote.

## 3. Suggestion agent (I3)

- **Triggers:** plan time set; a member asks for more ideas; re-plan when full; "Surprise me" (B8).
- **Inputs:** merged group taste (weighted average of members' taste vectors), all hard limits, budget caps, start areas, time, occasion, group size, past plans.
- **Method:** filter by hard limits and opening times, score candidates with the member score in `04` (using taste and reach, since there are no votes yet), then pick 3 that are good **and different** from each other (for example different areas or styles), and write one-line reasons.
- **Does alone:** adds up to 3 picks (marked "Plansy pick").
- **Failure:** if fewer than 3 places pass, it explains in general terms which limit blocks ("nothing open after 11pm fits the budget"), without naming anyone.
- **Cost:** ranking runs on our own scoring code; the language model only writes the reasons. About one model call per plan.

## 4. Booking agent (I4)

Routes, tried in order of reliability for the venue (from the place's booking method, C17):

| Route | When | How | Timer and fallback |
| --- | --- | --- | --- |
| Partner system (V1) | Venue on a partner reservation system (Eat App first, if a deal is reached) | Check slots inside the window, book through the partner's API after the tap. | Instant. If no slot: offer the nearest times, then re-plan. |
| WhatsApp request (MVP) | Venue has a WhatsApp Business number (most of Nairobi) | Sends a structured message from Plansy's WhatsApp Business account (approved template): "Hello, this is Plansy's booking assistant (AI) for a guest. Table for 6, Friday 6 Dec, 8:00pm (7:30–9:00 works). Name: Wanjiru. Reply YES, NO, or another time." Reads the reply, confirms or asks once for missing details. | If no reply in 20 min (30 min outside peak), one follow-up. At 45 min: offer "Call for me" (V1), "Call them yourself" (F3), or re-plan. Hard stop 2 hours before the booking time. |
| Call yourself (MVP) | Any venue with a phone | Shows the number and a script; the user taps "They said yes / no / other time". | Instant. |
| AI voice call (V1 pilot) | Phone-only venues, or WhatsApp did not reply | Places an outbound call; opens with "I'm an AI assistant calling for a guest"; asks for the table; handles "hold on", "what name?", "we only have 9pm". English and Swahili. Never records unless the law allows and the venue is told. | Max 2 attempts, 10 min apart. If unclear, a human ops person takes over (F5) in the first year. |
| Waitlist (V1) | Walk-in venues using our waitlist (K5) | Join the list for the party size; show quoted wait; message 5–10 min before ready. | If the wait goes past the window, offer other places. |
| Walk-in guidance (MVP) | No booking at all | "No booking needed; usually 10–20 min wait on Fridays." | n/a |
| Tickets (MVP) | Events | Link to the original ticket page (affiliate link where available). V1: group purchase. | If sold out: show the waitlist or resale on the official site, or similar events. |
| Human concierge (MVP) | Groups over 15, corporate, stuck bookings | Ops team handles it with the same tools. | Target reply 15 min during desk hours (Thu–Sat 5pm–midnight in year one, `docs/business/01`, section 9); outside them, the next shift, and the user is told when to expect a reply. Wider cover: open decision OD-3. |

- **WhatsApp rules:** the booking agent messages only venues that have **opted in** (through the claim flow on the light venue page, or a recorded yes by phone or email). For venues that have not opted in, the user gets a "Message the venue" deep link (wa.me) that opens their own WhatsApp with the request pre-written; no API, no cost, no policy risk. The first message to an opted-in venue uses an approved template. We stop at once if a venue says stop.
- **Confirmation:** a booking counts as confirmed only on a clear "yes" from the venue (or partner API success). The agent reads the reply; when unsure (confidence below 0.9), it asks the venue to confirm in one word, or passes to a human.
- **Deposits:** if the venue asks for a deposit, the agent shows the amount, refund rule and the payee (the venue's own till) to the organiser; each payer confirms on their own phone.
- **Cost guardrails:** max 6 WhatsApp messages and 2 calls per booking; max 3 booking attempts per plan before human help; voice calls max 4 minutes.

## 5. Plan manager agent (I5)

- **Triggers:** plan locked; time-based (day before, 2 hours before, leave-now); member changes ("can't make it", "running late"); venue changes; end of night; next morning.
- **Tools:** notifications, WhatsApp to opted-in members, maps and traffic, ride deep links, bill split, payments (request only), calendar, review prompts.
- **Jobs:**
  - Reminders and calendar invites.
  - "Leave now" from live traffic (V1).
  - Updates the venue when the party size changes (draft for the organiser's tap if the change is more than 2 people).
  - Running late: tells the group; tells the venue if the delay is over 15 minutes (organiser's tap).
  - Bill split: reads a photo of the bill (V1), proposes a split (even, by item), sends payment requests; each person pays with their own tap and PIN.
  - Safe ride home: at the planned end time, offers a ride link and the "home safe?" check; tells the group when everyone is home. If someone does not confirm within 90 minutes of leaving, it asks once more and then notifies their trusted contact if they set one (L5).
  - Next morning: review nudge, photos into the group memory.
- **Failure:** if the venue cancels on the day, it starts re-plan (`04`, step 10) at once and tells the organiser.
- **Cost:** mostly rules and templates; the model is used for bill reading and free-text changes.

## 6. Review-writing helper (I6)

- **Triggers:** user starts a review; voice note recorded; the morning-after nudge.
- **Does:** turns a voice note into clean text in the same language mix; suggests criteria scores from what was said ("you said the service was slow: Service 2/5?"); suggests tags; checks for personal data (other people's phone numbers, names of staff with complaints about them) and asks to remove it.
- **Never:** changes the opinion, makes a review more positive or negative, adds facts not said, or posts without the tap.
- **Shows:** the original transcript next to the draft, so the user can see nothing was changed in meaning.
- **Cost:** speech-to-text plus one small model call per review.

## 7. Venue-side agent (I7, V2, part of the paid venue plan)

- **Where:** connected to the venue's own WhatsApp Business number (with the venue's consent, through Meta's official platform).
- **Triggers:** a guest messages the venue to book or ask a question.
- **Tools:** the venue's hours, menu, allergens, deals, table capacity rules and bookings inbox (K4).
- **Does alone:** answers questions from the venue's own data ("Do you have vegetarian options?", "Are you open on Sunday?"); takes a booking request and puts it in the inbox as "pending".
- **Needs venue staff:** confirming bookings unless the venue sets auto-confirm rules (for example parties under 6 before 7pm); deposits; anything outside its data.
- **Failure:** hands over to staff with a summary; tells the guest "a team member will reply".
- **Cost:** included in the paid tier up to a monthly message cap, then billed per conversation.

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
| Concierge turns per user per month | Free 40 (soft cap), Plus 200, Crew 400 (`docs/business/06`) |
| WhatsApp messages per booking | 6 |
| Voice calls per booking | 2, max 4 minutes each |
| Booking attempts per plan before a human | 3 |
| Daily company-wide cap on paid APIs | Set in the cost dashboard (M4); alerts at 70%, automatic fallback at 100% |

## How we test agents

- A fixed test set of 200 real-style requests (Nairobi places, mixed languages) run before every release; booking agent tested against a sandbox of fake venues.
- Booking accuracy target: 99% of "confirmed" bookings are really confirmed (checked by a follow-up question to a sample of venues).
- Any agent can be paused by the ops team for one venue, one city or everyone (M2).
