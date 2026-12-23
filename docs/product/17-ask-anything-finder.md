# 17. Ask-anything finder

The second core promise: **ask for anything, and the agent finds it** (`01`). A user types or sends a voice note ("Afrobeats party this Saturday under 1,500", "best biryani near Parklands", "venue for a 30th for 25 people with a DJ", "tech meetups this month", "staycation deals near Naivasha for two") and gets verified options with links and a Book or Get tickets button.

Input: `knowledge/research/2026-11-29-ask-anything-finder-research.md`.

## What we promise, and what we do not

- We promise: "Ask for what you want. We search everything we know, then the live web, and tell you how sure we are."
- We do not claim the agent "knows everything in Kenya". When we miss, we say so and keep looking (V1, O13).

## Where it lives

| Channel | What it does | Why |
| --- | --- | --- |
| App and web: the **Ask** bar | The open finder: any going-out, food, events, hospitality or business-events request, by text or voice. Same input on each tab, pre-scoped (Events, Places, Food). | Full product, no platform limits. |
| Plansy WhatsApp number | A **narrow business service**: start a plan, pick or vote (one tap in Simple mode; In / Maybe / Pass in the open vote), get reminders, check a booking, receive forwarded posters, and short "find" requests about going out that end in a plan or a link. Off-topic requests are politely refused. | Since 15 Jan 2026 Meta's WhatsApp Business terms bar general-purpose AI assistants. A task-specific service where AI supports plans and bookings is allowed. The open "ask me anything" bar stays in the app and web. |

WhatsApp rules we follow:
- Users message us first (click-to-WhatsApp from the app, share links, QR codes at venues). Replies are service messages; reminders on plans the user created use utility templates.
- A topic classifier and buttons keep the number on going-out tasks.
- We get written confirmation of the use case from Meta or our WhatsApp Business Solution Provider before launch.
- The app works fully if the number is ever suspended; a second compliant number is kept ready.
- We never read private WhatsApp groups, Communities or Status, and never read Channels without an official route. Posters people **forward to us** are fine, with a clear notice of how we use them. The only exceptions are for plans (decision 36, `07` rule 9): a Plansy-made Plan group that each member joins by their own yes, where Tilly acts only on messages meant for it (V1 at the earliest), and the hand-run desk test (WG-T), run by a person. The finder never reads either.

## Flow

1. **Understand.** A cheap model turns the request into a structured query: intent (event, venue, food, deal, getaway, business event), category from the taxonomy (`16`), area, date window, budget, party size, "open now", vibe, diet and allergies (from the profile), and whether it is for a group. Voice notes go through speech-to-text first (English, Swahili, Sheng).
2. **Clarify only if needed.** One short question when the request cannot be answered well ("Which day?"), with buttons. Otherwise go straight on.
3. **Search our database (level 1).** Structured filters plus semantic search over places, events and deals. If there are enough good, fresh, high-confidence results (default: 3 results with confidence ≥ 0.8 that meet all hard constraints), stop.
4. **Escalate only if needed** (levels 2 and 3, below), stopping as soon as there are enough good results.
5. **Rank and answer.** Rank by fit to the request, the user's taste, quality, freshness and travel. Answer as normal cards, not an essay, with a one-line intro.
6. **Label every result:** Verified (venue or organiser confirmed, or passed the queue), Found (extracted from a source, date shown), or Unconfirmed (new, not yet checked), plus "checked 2h ago" and the source.
7. **Act.** Each card has: Book (or Request table), Get tickets (link out), Directions, Save, Plan this (opens a group plan with the result as a suggestion).
8. **Write back.** Every new place or event found goes to the verification queue (`16`) with its source, fields and confidence. Requests we could not answer are logged as demand signals that steer discovery (`18`).

## Search order and sources

| Level | Sources | When used | Latency target |
| --- | --- | --- | --- |
| 1. Our database | Places, events, deals, menus, reviews, the pre-collected social cache (S3, S8 in `16`) | Always first | Under 3 seconds |
| 2. Live web | Search API (Brave as the licensed default; Serper behind a switch), then read the best 2–4 pages (Firecrawl or Jina Reader), extract into fields | Fewer than 3 good results at level 1 | Under 15 seconds; show level 1 results at once and stream the rest |
| 3. Deep search (V1) | Live pull of specific social accounts through a vendor, reading 5–10 posters, a headless browser for one page that needs it | Still not enough, the user is signed in and has deep searches left | 20–60 seconds, run as a background job: "Checking Instagram and the web, I'll message you"; answer arrives by push (or WhatsApp if the user started there) |

MVP finder = level 1 + level 2 (own database, Brave or Serper search, Firecrawl extraction) + the poster-to-event pipeline. Level 3 (live social deep search) comes in V1.

### Poster-to-event
Users can upload or forward a poster (app or WhatsApp). A vision model reads it into the event schema in `16`, using the post date to resolve "this Friday", validates the date, venue and price, and either matches an existing event or creates an "Unconfirmed" one in the queue. The user who sent it sees it at once, labelled.

## Depth levels and cost limits per user

| Limit | Free user | Notes |
| --- | --- | --- |
| Requests per day | 20 | Then "come back tomorrow, or browse the feeds" |
| Live searches (levels 2 and 3) | Free: 5 a day at beta (founder decision #18, 30 Nov 2026; app_config `caps.user_day.live_asks`; cost reviewed after 4 weeks). Plus 60 [open] and Plus Group 120 [open] a month, from 2028 ([open]: Nilay decides) (`docs/business/06`) | At most 5 a day. When the allowance is used, the finder answers from our database and says so. Most requests stay at level 1 once the hub is full |
| Deep search (level 3) per day | 0 at MVP; up to 2 in V1 (signed in, phone verified), inside the monthly allowance | |
| Pages fetched per request | 4 | |
| Wall-clock limit per request | 15 s (level 2), 90 s (level 3) | |

Target mix: 70% level 1, 25% level 2, 5% level 3. Research estimate: about **$15–25 per 1,000 requests** at that mix with caching (about 2 US cents each). Level 1 alone is under KES 1 a request; level 3 is KES 12–25, so it must stay rare.

**Budget breaker:** a daily spend cap per level for the whole company (in the cost dashboard, M4). Alerts at 70%. At 100%, the finder answers from the database and cache only, and says so honestly.

**Caching:** answer cache keyed on intent, area, date and budget band (events expire in hours, venue facts in days); page cache 6–24 hours; search cache 1 hour; negative cache ("no salsa in Karen on Thursday") for a few hours; pre-warm common weekend queries on Thursday and Friday afternoons.

## How results are verified and shown

- Results from our database carry their existing confidence and freshness.
- Live finds are shown as "Found" or "Unconfirmed" with the source link, never as "Verified".
- A live find is promoted to Verified after: a second independent source, venue or organiser confirmation, a match to an existing verified record, or a human check.
- Hard limits apply to every result: allergies, diet, faith, age, budget cap (if given).
- Never more than 8 results; prefer 3 good ones.
- Every answer has "Wrong or missing? Tell us", which goes to the queue.

## Failure answers

| Situation | Answer |
| --- | --- |
| Nothing found | "I couldn't find a salsa night on Thursday in Karen. Closest: Friday at [place], or Thursday in Westlands. Want me to tell you if one shows up?" (alert in V1) |
| Only unconfirmed results | "I found this on Instagram, but haven't confirmed it yet. Check the link before you go." |
| Request too vague | One clarifying question with buttons. |
| Off-topic | "I help with going out: food, drinks, events, nights out, getaways. Try 'brunch this Sunday'." |
| Unsafe or illegal request | Polite refusal. |
| Budget breaker on | "Live search is busy right now; here is what we already know." |
| Source down or slow | Show what we have, say the rest is still loading. |

## Safety and abuse

- Fetched page text is untrusted data; the extraction step has no tools and cannot send messages or book; output must match the schema.
- Rate limits by account and device.
- No personal data is collected from pages (no people's names, faces or numbers).

## Metrics

Answer rate (at least one good result) target 60% at 3 months; share answered at level 1 (target 70%); median latency per level; share of live finds later verified; wrong-answer reports per 1,000 requests; "Plan this" and "Book" taps per answer; cost per answered request.
