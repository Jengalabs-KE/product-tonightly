# WhatsApp go-live: the founder's checklist

For Nilay. Everything in code is built and tested on made-up data (B22). What is left needs a Meta
account, phone numbers and a few clicks only you can make. Nothing below has been signed up for,
bought or sent to Meta. Steps marked **check** depend on Meta's pages, which change: read them on
the day.

Dates come from `plan/00-BUILD-PLAN.md`: start business verification the week of 30 Nov 2026,
numbers and templates by 4 Jan 2027, the first template approved by M4 (1 Feb 2027).

## 0. Before you start

| You need | Why | Cost |
| --- | --- | --- |
| The legal entity that owns Plansy's accounts (plan/00, account 1) | Meta verifies a business, not a person | — |
| The company's domain with a live page and an email on it (`brand/NAME.md`: not chosen yet) | Meta checks the website during verification | About $15–40 a year (check) |
| Certificate of incorporation, KRA PIN certificate, a document with the business address | Business verification | — |
| Three new SIM cards never used on WhatsApp: people number, venue number, Plan-group number | One each for people, venues and Plan groups (audit 30 Nov, B-8) | About KSh 100 each [A] |
| A card or account for WhatsApp billing | Business-initiated messages are billed | About KES 0.52 per utility or reply message after the free 1,000 a month per number; marketing about KES 3 (check) |

**Decided 30 Nov 2026 (founder decision #2):** Jenga Labs is the legal entity. It owns the Meta,
Apple, Google Play and M-Pesa accounts, so every document, domain email and portfolio name below is
Jenga Labs'.

## 1. Meta business portfolio and verification (start now: Meta's clock)

1. Go to business.facebook.com and create a business portfolio in Jenga Labs' legal name (founder decision #2). Free.
2. Security Centre > Start verification. Upload the documents above. Use the company domain's email.
3. Wait. It can take days to a few weeks. Nothing else in this list blocks on it except the live numbers and higher message limits.
4. Add a second admin you trust (Meta locks portfolios with one admin out more easily).

Done when: the portfolio shows "Verified".

## 2. The developer app and the free test number (lets us test before verification)

1. At developers.facebook.com create an app, type Business, linked to the portfolio. Add the WhatsApp product.
2. Meta gives a **test number** and a temporary token. Add up to five of your own phones as test recipients (WhatsApp > API setup > To).
3. Note these values for the staging server's secret store (never in git, never in chat):
   - Phone number ID of the test number → `WA_PHONE_NUMBER_ID`
   - WhatsApp Business Account ID → `WA_BUSINESS_ACCOUNT_ID`
   - App secret (App settings > Basic) → `WA_APP_SECRET`
   - The test number itself, digits only (for example `15551234567`) → `WA_DISPLAY_NUMBER`
   - `WA_ENABLED=1` (WhatsApp is off in staging until this is set)
   - `PLAN_LINK_BASE` and `APP_LINK_BASE`: the real https addresses of the plan page and the app (for example `https://<domain>/p` and `https://<domain>/app`). Every join reply and template carries these links; staging and production refuse the example ones.
4. Make a permanent token: Business settings > System users > add one (admin), assign the app and the WhatsApp account, generate a token with `whatsapp_business_messaging` and `whatsapp_business_management`. → `WA_ACCESS_TOKEN`.
5. Generate our own keys on the server: `openssl rand -hex 32` twice → `WA_PHONE_HASH_PEPPER`, `WA_CONTACT_VAULT_KEY`. A long random string → `WA_VERIFY_TOKEN`. Keep a sealed copy of the vault key: losing it loses every stored number.
6. Tell the build team the values are in the staging secret store. They start the API with `TONIGHTLY_ENV=staging` (with the WhatsApp routes: `apps/api/src/modules/whatsapp/server-main.ts` until `app.ts` mounts them) and the WhatsApp worker (`apps/api/src/modules/whatsapp/worker-main.ts`). Both refuse to start with any made-up value. Wait until they say the API is up on its public address.
7. Then the webhook (Meta checks the address when you save it, so the API must already run): App > WhatsApp > Configuration. Callback URL `https://<staging host>/webhooks/whatsapp`, verify token as above. Subscribe to the `messages` field.

## 3. The two real numbers (after verification)

1. WhatsApp Manager > Phone numbers > Add. Use the **people** SIM first. Verify by SMS or call.
2. Display name "Plansy" (Meta reviews it; it must match the website and brand).
3. Repeat for the **venue** SIM. Display name "Plansy Bookings" or similar (check the display name rules).
4. Keep the spare SIM unused and topped up.
5. Business profile for both: short description ("Plans, votes and bookings for nights out" / "Booking requests from Plansy"), website, privacy notice link (`docs/legal/`).
6. Put the production values in the production secret store: `WA_PHONE_NUMBER_ID`, `WA_DISPLAY_NUMBER` (people), `WA_VENUE_PHONE_NUMBER_ID`, `WA_VENUE_DISPLAY_NUMBER` (venue), new keys from step 2.5, and the real `PLAN_LINK_BASE` and `APP_LINK_BASE`. Production refuses to start without the venue number or with example links.
7. Add the payment method in WhatsApp Manager.

Meta starts new numbers on a low daily limit of business-started conversations and raises it while
the quality rating stays good (check the current tiers). Our volume at beta is small.

## 4. Templates (submit as soon as the test number works; approval is usually minutes to a day)

The full pack, with wording, samples and why each is its category: `services/whatsapp/meta/TEMPLATES.md`.
The bodies for Meta's API: `services/whatsapp/meta/templates.json`.

1. WhatsApp Manager > Message templates > Create, once per template, in English, or send each body to `POST /{WABA_ID}/message_templates`.
2. 13 templates: 11 utility, 2 marketing. `take_prompt` is not used in the closed beta; you may skip it.
   `weekend_ideas` is the Thursday weekend ideas for people who opted in (founder decision #14); see
   "Thursday ideas on WhatsApp" below before you submit it.
   Before you submit, replace `tonightly.example` in the sample links with the real domain: Meta's
   reviewers may open them.
3. When Meta approves one, mark it in the staff tools: `PUT /staff/whatsapp/templates/<name>` with `{"status": "approved"}` (founder only). Staging and production send **only** templates marked approved.
4. If Meta rejects or re-classifies one (utility judged marketing), mark it `rejected`, send the reason to the team; they change the wording and it comes back as a new version in draft.

### Thursday ideas on WhatsApp (founder decision #14, 30 Nov 2026)

Thursday weekend ideas also go on WhatsApp to people who said yes to marketing messages (C-MKT) and
to WhatsApp, instead of a push. They use the marketing template `weekend_ideas`.

- **Risk to the booking number (accepted by the founder).** Marketing messages are the ones people
  block or report most. Blocks and reports lower the number's quality rating, and a low rating or a
  restriction hits every message from that number, including "It's on", reminders and booking
  answers. If Meta allows it, send `weekend_ideas` from a **separate number** (the spare SIM, its own
  display name) or keep it in its own marketing category, so a problem stays away from bookings.
  Ask Meta (or the provider) when you send the use-case question in step 6.
- **It is off until Meta approves the template.** The switch is app_config
  `notify.thursday_whatsapp` (global), `false` by default. After `weekend_ideas` is approved and marked
  approved in the staff tools, set it to `true` in the admin console (founder only). Set it back to
  `false` at once if the quality rating drops.
- It stays inside the ideas limits: at most one a week, and no more than 1 idea a day and 5 a week
  across push and WhatsApp. STOP on WhatsApp ends it, as it ends every message.

## 5. The live test the build still owes (B22 done criterion)

After step 2 (the test number) and step 4 (templates approved and marked approved in the staff
tools), the team plays a whole Plan on real phones, as the automated test does on made-up data
(`apps/api/src/modules/whatsapp/test/plan-flow.test.ts`). Staging sends **only** templates marked
approved, so these must be approved first: `its_on`, `venue_booking_request`, `booking_confirmed`,
`plan_reminder` (and `venue_booking_followup`, `venue_booking_closed`, `booking_declined`,
`booking_counter_offer` to try the other booking answers).

- [ ] Your phone sends `JOIN <code>` from a Plan's share link; you are in the Plan in the app.
- [ ] You vote with the buttons; the vote shows in the app's totals.
- [ ] The Plan locks; "It's on" arrives.
- [ ] A team phone plays the venue. It must be one of the five test recipients, and its number must be the WhatsApp number on a test place's listing (the team sets that place up). It claims the venue page with `CLAIM <code>`, gets a booking request after the organiser taps Send request, taps Yes; everyone gets "You're booked".
- [ ] `STOP` from one phone: nothing more reaches it; the app shows WhatsApp updates off.
- [ ] A forwarded poster: after "Yes, use it" it is in the curator's queue.
- [ ] Meta's delivery ticks reach the database (`whatsapp_messages`, status `delivered` and `read`); `/staff/whatsapp/status` shows the day's spend against the cap.

## 6. Written confirmation of the use case (before public launch; plan/03 section 5, decision 3)

Since 15 Jan 2026 Meta's WhatsApp Business terms bar general-purpose AI assistants. Ours is a narrow
business service. Get it in writing, from Meta (Business support) or from a Business Solution
Provider if we use one.

Send them this, in your words:

> Plansy is a group-planning app in Kenya. Our WhatsApp numbers do seven things only: (1) join a
> plan from a friend's invite link, (2) vote on the places in that plan with buttons, (3) reminders
> and results for plans the person is in, and short replies such as "can't make it" or "running
> late" for those plans, (4) booking requests to restaurants and bars that opted in,
> with their Yes / No / Another time answers, (5) posters people forward to us to list events, after
> they agree, (6) a code a venue sends from its own WhatsApp to prove it owns its listing, (7) STOP
> and START. Every reply is fixed text or an approved template. Free-text questions outside these
> get one line pointing to our app (a request to find a place gets a link to our app, not an answer). No model writes free answers on WhatsApp. We message only people
> who opted in: by writing to us first, or by turning on WhatsApp updates in our app for plans they
> are in. Venues opt in on their venue page, from their own WhatsApp, or by a recorded phone call or
> email. Messages to venues say they come from an AI booking assistant. Is this use case allowed
> under the WhatsApp Business Solution Terms and the Business Messaging Policy?

Add one more line to that message (founder decision #14, Thursday ideas on WhatsApp): "Once a week we
also send weekend ideas, with a marketing template, only to people who said yes to marketing
messages from us. May these go from a separate number, so they never affect the booking number?"

Checklist for the reply:

- [ ] The reply names the use case and says it is allowed (not just a policy link).
- [ ] It covers AI writing to venues on a user's behalf (booking requests).
- [ ] It covers forwarded posters.
- [ ] It covers the weekly weekend ideas (marketing), and says whether they may go from a separate number.
- [ ] It is from Meta or a named Business Solution Provider, dated, and saved in the company's records (not in git).
- [ ] Any condition they set is sent to the team as a change request.

How the code keeps to the rule (for your answer if they ask):

| Rule | Where it is enforced |
| --- | --- |
| No general answers | `services/whatsapp/src/flows/scope-guard.ts`: fixed rules, no model. The scope suite (`evals/scope-cases.ts`, 188 messages and 18 venue replies after three review rounds): every one routed as expected, no off-topic message in it reaches a flow that acts, every STOP in it is caught. Rules will still miss some real messages: anything unclear gets the app pointer, which also says "Reply STOP to stop messages", never an answer. |
| Opt-in first; templates only to opted-in people, for plans they are in | `src/send/sender.ts`: the 24-hour window and consent check before every send; the API sends plan invites only to plan members |
| Venues opt in first, with proof | `venue_messaging_optins`, filled only by the venue's own WhatsApp code, the venue page, or a recorded call or email with evidence |
| STOP at once | Gateway STOP rules in English, Swahili and Sheng; the database opt-out list; checked again just before each send |
| Only approved templates | Staging and production refuse a template not marked approved |
| A tap before any booking request | The approval gate (`apps/api/src/modules/approvals/gate.ts`) with the exact details the organiser saw |

## 7. Launch day and after

- [ ] Venue opt-ins: aim for 20 before the beta (plan/00). Each venue claims its page and sends `CLAIM <code>` from its WhatsApp.
- [ ] Set the daily cap for the beta: `WA_DAILY_BUDGET_USD=15` (plan/03 section 7).
- [ ] Watch `/staff/whatsapp/status` daily the first week: inbox waiting, failed jobs, stale send claims, spend against the cap.
- [ ] Watch the quality rating in WhatsApp Manager. If a number is restricted, the app keeps working (push, the "message the venue yourself" link); move to the spare.
- [ ] Never use these numbers, the Meta app or its keys on the discovery server or for collection (plan/01 section 1).

## What costs money here

| Item | Cost | When |
| --- | --- | --- |
| Meta portfolio, verification, test number | Free | Now |
| SIM cards | About KSh 100 each [A] | By 4 Jan |
| Utility templates (reminders, booking messages), business-initiated | About KES 0.52 each (check Meta's Kenya rate card) | From the beta |
| Replies inside the 24-hour window | Free for the first 1,000 a month per number (Meta, from 1 Oct 2026); about KES 0.52 each after that (check) | — |
| Plan group messages (paid mode) | Billed once per member who receives each message, so a group of 6 costs up to 6 charges per post (check) | V1, only if the pilot passes |
| Free 1:1 Tilly plans | About KES 8–25 a plan; KES 25–75 a crew a month. Caps: 4 plans a month per organiser, at most 4 messages per friend per plan | From the beta |
| Paid Plan group | About KES 40 a plan; KES 120 a crew a month | V1, only if the pilot passes |
| Marketing templates | About KES 3 each (check) | Not planned at MVP |
| A Business Solution Provider, if you choose one instead of the direct Cloud API | Monthly fee varies | Your call (plan/07, decision 3) |
