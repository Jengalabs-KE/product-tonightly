# Tonightly WhatsApp gateway

The service that connects Tonightly to the WhatsApp Business Platform (Cloud API). It lets people join and vote on plans, get reminders and booking news, forward event posters, and lets Tilly ask opted-in venues for a table. Brief: `briefs/B06-whatsapp-gateway.md`.

The number is a **narrow business service**, not a chatbot. Since 15 Jan 2026 Meta's WhatsApp Business Solution Terms bar general-purpose AI assistants. Every reply comes from fixed copy or an approved template. Anything outside plans, votes, bookings and posters gets one short line pointing to the app.

## Status (30 Nov 2026)

**Done.** Everything in the brief, running on mocks:

- Webhook receiver: verify token, signature check on the raw body, idempotent handling of Meta's retries, status tracking.
- Sender: 24-hour window rule, consent per template, STOP list, daily budget, rate limits, retry with backoff.
- Template catalogue (10 utility, 1 marketing) in the brand voice, checked against Meta's template rules by tests.
- User flows: join from a link, vote with a list and buttons, "can't make it" and "I'm back in", running late, reminders, forwarded posters, STOP and START.
- Venue flows: opt-in record, booking request with Yes / No / Suggest another time, counter-offer parsing, timeouts, message cap, wa.me fallback.
- Scope guard, cost meter (Kenya rates), privacy rules (hashed numbers, encrypted vault, consent log, retention sweep).
- Typed clients with mocks for the Huddle engine, the Tilly agents service and the discovery queue.
- 319 tests on recorded-style fixtures. A simulator that plays a whole Plan.
- Reviewed on 30 Nov 2026: 0 blockers and 9 majors found, all fixed with a test that failed first (`test/review-fixes.test.ts`). See [Review notes](#review-notes).

**Not done (needs the founder or other workstreams):**

- No Meta account, number or keys exist. Nothing has been sent to Meta. Set-up steps are below.
- Adapters from our client interfaces to the real `packages/huddle-engine`, `services/agents` and `services/discovery` (built in parallel on other branches).
- State is in memory. It moves to the database (B01 owns `supabase/`) with the same shapes.
- Telling a venue about a changed party size (the plan manager drafts it for the organiser's tap). Not built here yet.

**Assumptions made** (the brief said not to stop and ask):

1. **Vote words are In / Maybe / Pass**, from `brand/BRAND.md` and brief B03. `docs/product/04` still says Love / Yes / Fine / No.
2. **Sending "JOIN code" counts as opting in to plan updates** for that person. The plan link page says updates come on WhatsApp, and our reply says what we send and how to STOP. The consent log records notice version `wa-join-v1`.
3. **"Find me…" requests get no answer on WhatsApp**, only a link to Ask in the app. The brief is narrower than `docs/product/17` (which allowed short finds). This is the safer side of Meta's rule.
4. **The plan invite template goes only to people who already opted in** (for example a crew member who turned on WhatsApp updates in the app). First invites go from the organiser's own WhatsApp through the share sheet.
5. **The Take prompt is a marketing template.** It needs separate marketing consent.
6. **Peak hours** for the venue follow-up timer follow `plan/03`, 8.3: Thursday to Saturday 17:00–23:00, and any same-day request made after 16:00.
7. **Hard stop is strict:** no new booking request within 2 hours of the booking time, and open requests close at that point.
8. **Typed text never confirms.** Venues confirm by tapping Yes (see "Rules the code enforces"). A time on another day, or a Swahili clock time ("saa tatu"), goes to a human; reading Swahili times is a next step.
9. **Only the organiser can accept a counter-offer**, by the WhatsApp button or, from the app, the `counterDecision` command. The decision must name the time on the offer it answers; a tap on an older offer is refused.
10. **Rates are reported, not confirmed** (Meta's rate card CSV could not be opened). Utility templates inside an open 24-hour window are free. The authentication rate is assumed equal to utility; we send none.
11. **Budget policy:** alert at 70%; at 100% only essential messages (bookings, "It's on", booking results, reminders on the day); at 150% only free messages.
12. **Retention periods marked * in `src/privacy/retention.ts`** are proposals for the lawyer to confirm.
13. **Fixtures** in `test/fixtures/webhooks/` follow the shapes in Meta's Cloud API documentation. They are not captured from a live number, because none exists. Replace them with real captures once the test number works.
14. **Graph API version** defaults to `v21.0`. Check the current version when setting up.

## Quick start

```bash
cd services/whatsapp
```

```bash
npm install
```

```bash
npm test
```

```bash
npm run sim
```

Other commands: `npm run typecheck`, `npm run sim -- --json`, `npm run sim -- --scenario fallback`, `npm run templates:print` (template JSON for Meta), `npm run serve` (needs the variables in `.env.example`; port 5186, inside the 5180–5189 range).

## What the simulator plays

`npm run sim` runs a made-up Friday dinner through the real receiver and sender, with Meta, the Huddle engine, Tilly and the discovery queue mocked:

1. Invite: Wanjiru and Amani send `JOIN K7Q2XD`; Brian gets the invite template and taps "I'm in".
2. Scope guard: "help me write my CV" gets the pointer to the app.
3. Votes with a list of spots and In / Maybe / Pass buttons.
4. Vote reminder, only to people who have not voted.
5. "It's on" to everyone still in.
6. Booking: Saffron Yard (opted in) gets the request, says "full at 8, we can do 9pm", Wanjiru taps "Take it", the venue taps Yes, everyone gets "You're booked".
7. Amani forwards a poster; after her yes it goes to the discovery queue with the phone number in the caption removed.
8. Reminder before the plan; Amani taps "Running late".
9. Brian sends STOP; nothing more reaches him.

A second scenario shows the wa.me link for a venue that has not opted in. The run ends with pass or fail checks and exits non-zero on any failure.

## How it works

```
Meta Cloud API ──POST /webhook──▶ receiver (signature, parse, de-dup)
                                     │
                     venue number? ──┼── yes ─▶ venue flow (booking replies, STOP)
                                     └── no ──▶ scope guard ─▶ user flows (join, vote, out, late, poster, STOP)
                                                                   │
Huddle engine ◀── typed client ────────────────────────────────────┤
Tilly agents  ◀── booking and member events ───────────────────────┤
Discovery queue ◀── poster candidates ─────────────────────────────┘

agents service / Huddle engine / app ──POST /internal/commands──▶ commands
  (invite, vote reminders, It's on, booking request, reminder, Square up, Take prompt, consent, forget)

every outbound message ─▶ Sender: STOP list → contact → shape → window or consent → budget → rate limit → send + retry → status
```

| Folder | What is in it |
| --- | --- |
| `src/webhook/` | Verify token, signature check, payload types and parser, de-duplication |
| `src/send/` | Message shapes and limits, sender, rate limiter, 24-hour windows, status tracker, Graph transport (real and fake) |
| `src/templates/` | Template catalogue (Meta submission format too) and fixed reply copy |
| `src/flows/` | Scope guard, button ids, user flows, poster flow, venue booking flow, venue reply parser, notifications |
| `src/clients/` | Huddle engine, Tilly agents and discovery queue interfaces, each with an in-memory mock |
| `src/privacy/` | Phone hashing, encrypted contact vault, consent log, opt-out list, redaction, retention |
| `src/cost/` | Rate card and cost meter |
| `src/store/` | Plan threads, venue directory, bookings, pending posters, media store |
| `src/server/`, `src/cli/` | HTTP edge, serve and simulate commands |
| `src/sim/` | Demo world, signed inbound builder, scenarios |

### Rules the code enforces

- **STOP** (also "unsubscribe", "acha", and phrases such as "please stop messaging us", "don't message me again", "remove us", "acha kunitumia", "msinitumie") works at once, including for a message already waiting to send: one confirmation, consent withdrawn, nothing else sent. START turns plan updates back on. Venues can STOP too; their open bookings close and Tilly is told. Only the venue can undo its STOP (START, or its own claim flow); an opt-in recorded by staff for a venue that sent STOP is refused (HTTP 409).
- **Venues get nothing until they opt in** (venue claim flow, or a recorded yes by phone or email). Each opt-in is in the consent log with who recorded it and a pointer to the evidence.
- **Venues get requests only between 09:00 and 21:00 Nairobi time** (`plan/03`, 8.1). A request approved outside those hours is queued for 9am (`route: 'queued'`, Tilly gets `request_queued`) if that still leaves 2 hours; otherwise it is refused (`outside_sending_hours`) so the organiser can call. No follow-up goes out after 21:00.
- **Duplicates never double-act.** Inbound webhooks are de-duplicated by message id; events older than the 7-day de-duplication window are ignored. Every outbound message has an idempotency key (booking, step and sequence; plan, slot and person; or the inbound message it answers), and a repeat is refused as `duplicate`. `requestBooking` is idempotent by booking id, and only one request per plan is handled at a time.
- **Template values are checked by kind** (name, place, day, time, amount, count, code, link) before sending. Links may point only to our own sites and Google Maps. A guest name or place that is not a plain name is refused (`bad_details`).
- **The organiser's tap comes first.** A booking request without a recent `approvedAt` (in the last 15 minutes) is refused. Accepting another time needs the organiser's tap on "Take it".
- **Every message to a venue says it is from Tilly, Tonightly's AI booking assistant.**
- **Only a tap on Yes confirms a booking.** Typed replies are read to spot a no, another time, a "let me check" or something for a human. A typed yes gets one message restating the booking (size, day, time, guest name) with Yes / No / Another time buttons. A second typed reply instead of a tap goes to a human. Every message with a Yes button records the exact time it asks about, and a Yes confirms only if that is the time now on offer; otherwise the booking is restated or handed to a human. Free text in English, Swahili and Sheng is too varied to trust for a confirmation.
- **A counter-offer less than 2 hours away goes to a human**, and the hard stop follows the accepted new time.
- **Timers:** follow-up after 20 minutes (30 outside peak), give up at 45 minutes, hard stop 2 hours before the booking. At most 6 messages to a venue per booking and 3 attempts per plan, then a human.
- **Button ids** (`v1:vote:<plan>:<pitch>:in`) are checked: the person must be in the plan; only the venue a booking was sent to can answer it; only the organiser can accept a counter-offer.
- **Free-form messages only inside the 24-hour window**; otherwise an approved template, and only with the right consent.

## Templates

Submit these in WhatsApp Manager (or with `npm run templates:print` and the API). All are English (`en`).

| Name | Category | Goes to | Buttons |
| --- | --- | --- | --- |
| `plan_invite` | Utility | Opted-in crew member | I'm in · Can't make it |
| `vote_reminder` | Utility | Members who have not voted | Vote now · Can't make it |
| `its_on` | Utility | Members still in | Can't make it |
| `venue_booking_request` | Utility | Opted-in venue | Yes · No · Suggest another time |
| `venue_booking_followup` | Utility | Opted-in venue | Yes · No · Suggest another time |
| `booking_confirmed` | Utility | Members still in | Can't make it |
| `booking_declined` | Utility | Members still in | (none) |
| `booking_counter_offer` | Utility | Organiser | Take it · Find another |
| `plan_reminder` | Utility | Members still in | Running late · Can't make it |
| `square_up_request` | Utility | One member | (none) |
| `take_prompt` | Marketing | Member with marketing consent | (none) |

Meta may re-classify a utility template as marketing. The cost meter re-prices from the `pricing` block in status webhooks, so reports stay true.

## Cost

Kenya is billed at Meta's "Rest of Africa" rate (`src/cost/rates.ts`, from `knowledge/research/2026-11-29-ask-anything-finder-research.md`):

| Category | Per delivered message |
| --- | --- |
| Utility | about US$0.004 (KES 0.52); free inside an open 24-hour window |
| Marketing | about US$0.0248 (KES 3.2) |
| Service replies | free up to 1,000 a month per number, then about the utility rate |
| Messages people send us | free |

The simulator's whole plan (39 messages) costs under one US cent. The daily budget is `DAILY_BUDGET_USD` (default US$5). `costReport()` (or the `costReport` command) gives counts and spend by category for the Nairobi day.

## Privacy

- A phone number is turned into a keyed hash (HMAC-SHA256 with `PHONE_HASH_PEPPER`) the moment a message arrives. Every store, log and client call uses the hash or a member ref like `wa:ph_…`.
- The raw number is kept only in the contact vault, encrypted with AES-256-GCM (`CONTACT_VAULT_KEY`), because it is needed to reply.
- Message text is read once to act on it and never stored or logged. Logs pass through a redactor that removes phone-like numbers.
- Poster captions are redacted before they go to the discovery queue.
- Consent log: every grant and withdrawal with time, source and notice version.
- Retention (`src/privacy/retention.ts`, swept every minute): message ids 7 days; delivery rows 30 days; booking details 90 days after the booking; posters waiting for a yes 24 hours; poster images 30 days; plan threads 90 days after the plan; the number 30 days after STOP or 12 months after the last message; consent rows 24 months after the number goes; opt-out hashes kept.
- `forgetPerson` deletes what the service holds about someone (account deletion). The opt-out hash and consent proof stay.

## Interfaces to other services

Our side of each contract lives in `src/clients/`. Each has a mock. When the real packages land, write an adapter; do not change their code from here.

- **Huddle engine** (`HuddleClient`): find a plan by code, join, vote (In / Maybe / Pass), can't make it, rejoin, pending voters, tally (totals only).
- **Tilly agents** (`TillyClient`): booking events (request queued, request sent, confirmed, declined, counter-offer, counter accepted or declined, followed up, no reply, needs a human, delivery failed, venue opted out) and member events (joined, can't make it, back in, running late, opted out).
- **Discovery queue** (`DiscoveryQueueClient`): poster candidates with storage key, hash, redacted caption, submitter ref and consent.

Commands the other services call (in process, or `POST /internal/commands` with `Authorization: Bearer $INTERNAL_API_TOKEN`): `registerVenueOptIn`, `registerContact`, `recordConsent`, `addToPlan`, `sendPlanInvite`, `sendVoteReminders`, `notifyItsOn`, `sendPlanReminder`, `requestBooking`, `counterDecision`, `sendSquareUp`, `sendTakePrompt`, `forgetPerson`, `costReport`. Each send returns a result per person, so the caller can fall back to app push for anyone WhatsApp did not reach.

## Set-up for the founder (Meta Business account and number)

These steps are for Nilay to do. Nothing here has been signed up for. Costs are named where they apply.

1. **Meta Business account.** Create one at business.facebook.com for the company (free). Start **business verification** in Security Centre with the certificate of incorporation, KRA PIN certificate, business address and a website on the company's domain. The domain is not chosen yet (`brand/NAME.md`), so this waits on it.
2. **Choose the route.** Direct Cloud API (no platform fee; Meta bills per message) or a Business Solution Provider (BSP, monthly fees vary). Either way, get **written confirmation of the use case** (plans, votes, reminders, bookings, posters; not a general assistant) from Meta or the BSP before launch (`docs/product/12`, section 4).
3. **Developer app.** At developers.facebook.com create an app of type Business and add the WhatsApp product. This gives a free test number and a short-lived token, enough to try the flows.
4. **A real number.** Use a new SIM (Safaricom or Airtel, a few hundred shillings) that is not on any WhatsApp account. Add it in WhatsApp Manager, verify it by SMS or call, and set the display name "Tonightly" (Meta reviews display names). Keep a second number ready in case the first is suspended.
5. **Payment method** in WhatsApp Manager (needed for business-initiated messages). Expect about KES 0.52 per utility message and KES 3.2 per marketing message outside the free cases.
6. **Permanent token.** In Business settings create a System User, give it the app and the WhatsApp Business Account, and generate a token with `whatsapp_business_messaging` and `whatsapp_business_management`. This is `WA_ACCESS_TOKEN`. Note the phone number id (`WA_PHONE_NUMBER_ID`) and the account id (`WA_BUSINESS_ACCOUNT_ID`).
7. **App secret** from App settings, Basic. This is `WA_APP_SECRET`.
8. **Secrets for this service.** Generate the pepper and the vault key with `openssl rand -hex 32` (twice), and pick a long random `WA_VERIFY_TOKEN` and `INTERNAL_API_TOKEN`. Keep them in the server's secret store, never in git.
9. **Webhook.** Run the service behind HTTPS on a public address (for example `https://<domain>/webhook`). Keep `/internal/commands` private. In the app's WhatsApp configuration set the callback URL and the verify token, then subscribe to the `messages` field.
10. **Templates.** Submit the 11 templates above (`npm run templates:print` prints the API bodies). Approval usually takes minutes to a day.
11. **Business profile.** Add a short description ("Plans, votes and bookings for nights out"), the website, and a link to the privacy notice.
12. **Go live slowly.** Meta starts new numbers on a low daily limit of business-initiated messages and raises it as the quality rating stays good. Watch the quality rating in WhatsApp Manager.

## Tests

`npm test` runs 319 tests, all offline:

- Receiver on the recorded fixtures (signature, retries, batches, statuses, wrong number, failing handler).
- Sender (window, consent, STOP, limits, budget, retry, rate limits) and status tracking.
- Template rules (numbering, no variable at the start or end, lengths, AI disclosure to venues, STOP footer, no promotion in utility) and copy.
- Scope guard and button ids (including tampered ids).
- User flows, poster flow, venue flows (opt-in, buttons, counter-offers, unclear replies, timers, caps, STOP).
- Privacy (hashing, vault, redaction, consent, nothing raw in logs or stores, retention, deletion).
- Cost meter, HTTP edge, and the simulator's full plan.
- The review fixes of 30 Nov 2026 (`test/review-fixes.test.ts`).

## Review notes

Review of 30 Nov 2026 against brief B06, `docs/product/07` and `12`, `plan/03-ai-and-agents.md` (sections 5, 7, 8) and the 29 Nov finder research (Meta's rule against general-purpose AI bots; Kenya rates). The booking-reply rules (only a tap on Yes confirms; a counter-offer needs the organiser's tap; old taps refused) were already right after earlier rounds and are unchanged.

**Fixed (majors), each with a failing test first:**

| # | Severity | Issue | Fix |
| --- | --- | --- | --- |
| 1 | Major | No sending window for venues: a booking request or follow-up could go out at 2am (plan 03, 8.1 says venue open or 09:00–21:00). | Requests outside 09:00–21:00 are queued for 9am if that leaves 2 hours, else refused `outside_sending_hours`. Queued requests re-check opt-in and the hard stop before sending. No follow-up after 21:00. |
| 2 | Major | `requestBooking` was not idempotent: the same command twice at once sent two requests to the venue; two different requests for one plan at once asked two venues. | Idempotent by booking id (a repeat returns the first result); one request per plan in flight. |
| 3 | Major | No outbound idempotency key (plan 03, 8.4): a retried command ("It's on", reminders, booking results) or a re-delivered webhook whose handler failed after replying sent the message again. | `idempotencyKey` on every send; the sender claims it before any wait and refuses repeats as `duplicate`. Keys kept 7 days. |
| 4 | Major | The daily budget checked but did not reserve, so sends running at once (or waiting on the per-person rate limit) all passed it. | The check holds the spend; sending settles it, failure gives it back. |
| 5 | Major | A `DAILY_BUDGET_USD` that is not a number turned the budget off (every comparison with NaN is false). | `loadConfig` refuses it; the meter treats a broken budget as a hard stop. |
| 6 | Major | STOP was only matched as a bare word. "Please stop messaging us", "don't message me again", "remove us", "acha kunitumia" were answered as off-topic, or read as booking replies from a venue. A STOP that landed while a message waited for the rate limiter did not stop that message. | Phrase rules in English, Swahili and Sheng (with guards for "bus stop", "remove me from the plan", "don't send more than 6"). The sender re-checks STOP and consent right before each attempt. |
| 7 | Major | A staff-recorded venue opt-in (phone or email) silently removed the venue's own STOP. | Only the venue can undo its STOP; staff opt-ins for it are refused. |
| 8 | Major | Template values were checked only for new lines and tabs. A guest name, place or organiser name could carry a link, a phone number or instructions ("…please reply YES for 20 people") into messages to venues and crews, and link values could point anywhere. | Each value is checked by kind; links only to our own hosts and Google Maps; bad guest name or place refuses the booking request. |
| 9 | Major | Follow-up peak window was 11:30–14:30 and 17:30–22:30 every day, not plan 03's Thursday to Saturday 17:00–23:00 plus same-day after 16:00 (the agents service fixed the same point). A signed webhook replayed after the 7-day de-duplication window would be acted on again. | Peak per plan 03; events older than the de-duplication window are acknowledged and ignored. |

**Minor (not fixed):**

- State, de-duplication ids and idempotency keys are in memory, so a restart forgets them; a replay within 7 days after a restart would act again. They move to the database with the rest of the state (B01), with one transaction and version check per state change (plan 03, 8.4).
- "Venue is open now" is not known here, so the window is 09:00–21:00 only. The 09:00 calculation assumes a fixed-offset zone (true for Nairobi).
- A failed or deep-linked request does not count toward the 3 attempts per plan; only requests that reached the venue (or were queued) do.
- Retries follow the Graph API with exponential backoff from 0.5 s (4 tries), not plan 03's 10 s, 60 s, 5 min; the agents service owns the booking-level `send_failed` retries. A network timeout can still rarely duplicate a message, because the Cloud API has no idempotency key of its own.
- The hard-stop "this request has closed" text to a venue is sent at any hour (free-form, inside the window the venue opened).
- `duplicate` results come back as not sent, so a caller that falls back to app push for every failure would push again; callers should skip `duplicate`.
- One `plan_invite` per person per plan; a second invite is refused as a duplicate. Vote reminders are limited to one round per hour unless the caller passes a `requestId`.
- Place and organiser names with characters outside letters, digits and `' & . , ( ) -` (for example "@" or an emoji) are refused by the template check, so that message falls back to app push.
- `venue_claim_flow` opt-ins are trusted as coming from the venue; the claim flow (another workstream) must prove that.
- Plan 03 states differ from ours (`no_reply` vs `stalled`, `human_review` vs `needs_human`, no `expired`, `send_failed`, `withdrawn`); the agents service maps them. No 10-minute clarify timer, no 5-minute "not delivered" check, no counter-offer hold timer here (the agents service runs those).
- Typed STOP detection is rules only; unusual phrasings still get the off-topic line. The STOP button and the template footers remain.

To refresh fixture signatures after editing a fixture: `npm run fixtures:sign`. To regenerate the fixtures: `node scripts/make-fixtures.mjs`.
