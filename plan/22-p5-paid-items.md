# 22. P5: every paid item, priced

Written 8 Dec 2026 for Nilay. Stage P5 of `plan/19`, due Sat 12 Dec. **Priced only. Nothing was bought, signed up for, requested or sent** (DECISIONS #40). Where a provider's page had a bot check, I did not get round it.

Readable copy: see the hand-over for whether one was published.

## How to read the figures

- Prices are in KES, with the original currency beside them. **KES 129 = $1**, the rate in `docs/business/06-tiers-and-pricing.md` [assumed]. A real card payment will use the day's rate.
- Every figure carries one mark. **[confirmed]**: the provider's or regulator's own page, read by me on 8 Dec 2026, linked in "Sources". **[secondary]**: another published source, named, or a provider page that a research helper read and I did not. **[assumed]**: our own guess. A worked-out figure takes the weakest mark of its inputs.
- "Quote only" means the price is not published. I give a marked range or none.
- Two volumes, both **[assumed]**: **launch month** = 100 bookings, 100 sign-ins and 100 monthly users. **Busier month** = 2,000 of each.
- Other assumptions, all **[assumed]**: 3 chargeable WhatsApp messages per booking; 30% of bookings need a call; a call bills 3 minutes (a 2-minute call plus a missed or held try); 1.5 sign-in codes per sign-in (same as `plan/08`); 20 Tilly model calls per user a month, at 3,000 tokens in and 500 out per call; 20% of bookings carry a deposit of KES 1,000.
- Annual fees are counted in the "one-off" column for year one and listed again under "Yearly after year one".

## 1. Summary

**What Nilay must decide before launch (2 Apr 2027):** a real SMS sender (T11), real WhatsApp booking messages after Meta verification (F14), the ODPC registration (T52), legal advice on AI messages and calls (T46), app store accounts, and the production database from 8 Feb (already approved, DECISIONS #23). Everything else can stay free or wait.

**Safe default for every item: do not buy.** Plansy keeps working on staging with dummy codes, demo venues and free tools. It cannot launch to the public without the first five above.

### Total of the recommended choices

| | One-off, year one (KES) | Monthly, launch month (KES) | Monthly, busier month (KES) |
| --- | --- | --- | --- |
| The seven P5 items (rows 1 to 8 below) | 67,328 to 262,328 | 216 | 4,314 |
| Other paid items found in `plan/19` (rows 10 to 13) | 17,736 | 4,128 to 5,160 | 4,128 to 5,160 |
| **All recommended choices** | **85,064 to 280,064** | **4,344 to 5,376** | **8,442 to 9,474** |

Each number is the weakest mark of its parts, so every total is **[assumed]**. The wide one-off range is the lawyer (T46): KES 45,000 to 240,000 **[assumed]**, quote only. The working is in section 4.

**Held for later, not in the totals** (bought only if a trigger happens): booking calls, AI calls beyond the free tiers, the deposit build, the paid Android build. If all of them were switched on at the busier volume, with deposits on an aggregator (the row 9 recommendation, Paystack to IntaSend), monthly cost would rise by about KES 38,885 to 44,885, to a ceiling of about KES 47,327 to 54,359 **[assumed]**. At launch volume the rise is about KES 4,273 to 4,573, to a ceiling of about KES 8,617 to 9,949. IntaSend refund payouts (KES 100 each) are extra and have no assumed volume, so they are not in the ceiling.

**Yearly after year one** (KES): Apple KES 12,771, domains KES 2,941, ODPC KES 2,000 every two years. That is KES 15,712 a year, or about KES 16,712 with the ODPC renewal spread over two years **[assumed]** (working in section 4).

## 2. The table

Sources are numbered S1 to S36 and listed in section 6 with the date read (all 8 Dec 2026). "Lawyer" means a Kenyan advocate (DECISIONS #21).

| Item and code | What it unlocks | Options | One-off KES | Monthly KES: launch / busier | What blocks it | Recommendation | If not bought | Sources | Mark |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| **1. Real WhatsApp booking messages** (F14) | Tilly messages a venue on WhatsApp and reads the reply, for real | **A. Do not buy:** demo venues only; organiser sends the request from their own WhatsApp (DECISIONS #38, GD-18). **B. Meta Cloud API direct** (cheapest, recommended): per message, no monthly fee found. **C. A provider on top** (Twilio adds US$0.005 = KES 0.65 a message; 360dialog EUR 49 a month a number): not worth it | A: 0. B: 0 [assumed] (verification already started; SIM cost is in `plan/08`). C: 0 | A: 0 / 0. **B: 155 / 3,096** (utility message US$0.004 = KES 0.52 each, 300 and 6,000 messages) [secondary]. C: 348 / 6,966 [secondary] | Meta business verification (Nilay started it). Meta's AI-provider clause: needs a lawyer's read of the exact words (`knowledge/research/2026-11-30-whatsapp-group-agent.md`, section 2.5). T46 advice before any real message | **B, after verification and T46 advice.** Venue replies in the 24-hour window are free up to 1,000 a month per number (S1) | Stays demo only. No real booking leaves the app | S1, S2, S3, S4 | [confirmed] Kenya is in "Rest of Africa", 1,000 free service messages a month, prices change only each quarter. [secondary] US$0.004 and KES 0.52. [assumed] volumes |
| **2. Real booking phone calls** (F14) | Tilly rings a venue that does not use WhatsApp | **A. Do not buy:** the desk phone or the organiser calls (DECISIONS #38, GD-18). **B. Africa's Talking line + a voice-AI service (Vapi or Retell)**, about US$0.10 a minute = KES 13.05 a minute. **C. Twilio line + the same voice-AI service**, about US$0.475 a minute = KES 61.29 a minute | A: 0. B: 0 [assumed] (Vapi gives US$5 = KES 645 of free credit). C: 0 | A: 0 / 0. B: 1,175 / 23,494 (30 and 600 calls of 3 minutes) [secondary]. C: 5,516 / 110,318 plus a Kenyan number at US$16 = KES 2,064 a month [secondary] | T46 legal advice first (calls must say they are AI, a recording line, a per-venue "no AI requests" flag). Africa's Talking price is from a search excerpt of its own help page, which sits behind a bot check | **Do not buy before launch.** Revisit after WhatsApp has run a month and T46 is answered. If wanted, B | Venues without WhatsApp are booked by a human. No legal risk from an AI voice | S5, S6, S7, S8 | [confirmed] Twilio Kenya US$0.3933 a minute (mobile); Vapi US$0.05 a minute hosting. [secondary] Africa's Talking KES 2.50 a minute; voice add-ons. [assumed] minutes and share of calls. Africa's Talking number price: quote only |
| **3. Real SMS sign-in codes** (T11) | Anyone can sign in with a real code. Staging takes any number with no code (DECISIONS #44) and must never do that in production | **A. Do not buy:** dummy codes (staging only; cannot launch). **B. Kenyan bulk SMS, Mobitech** (cheapest published): KES 0.35 a code + 16% VAT = KES 0.41; a sender ID per network. **C. WhatsApp sign-in code** (item 1): KES 0.52 a code, no sender ID, needs item 1. **D. Firebase** US$0.14 = KES 18.06 a code, first 10 a day free. **E. Twilio Verify** about US$0.36 = KES 46.88 a code | A: 0. **B: 18,328** (Safaricom KES 7,800 + Airtel KES 8,000, + 16% VAT) [confirmed]. C: 0. D: 0. E: 0 | A: 0 / 0. **B: 61 / 1,218** (150 and 3,000 codes). C: 77 / 1,548. D: 0 / 48,762 (300 codes a month free) [secondary]. E: 7,032 / 140,636 [secondary] | A sender ID takes days (Celcom says 5 to 7 business days). I found no page saying a sender ID is legally required for codes. Check that Mobitech has an API we can call from our own API (DECISIONS #5) | **B** (independent of Meta). Switch to C later if item 1 is live: it saves the sender ID fee | Nobody can sign in with a real code. Public launch is blocked | S9, S10, S11, S12, S3 | [confirmed] Mobitech KES 0.35 and sender IDs (VAT exclusive), Twilio Kenya SMS US$0.3134. [secondary] Firebase, Twilio Verify, WhatsApp. [assumed] 1.5 codes a sign-in. Africa's Talking: its page is blocked; a secondary source says KES 0.40 to 0.60 [secondary] |
| **4. A fixed test link** (T17) | The staging address stays the same after a restart | **A. Free:** a stable free address. Static site on `*.pages.dev` or `*.netlify.app`; or `<server-ip>.nip.io` if the server has a fixed public IP. **B. Cloudflare named tunnel:** stable, needs a domain. **C. Buy `.co.ke`:** KES 299 first year, KES 1,500 renewal. **D. `.com` at Cloudflare:** US$11.17 = KES 1,441 a year | A: 0. B: needs C or D. **C: 299** [confirmed]. D: 1,441 [secondary] | 0 / 0 for all | Free option: check that the server has a fixed public IP; domain availability is not checked | **A, then buy no domain for the test link.** The public-launch domains are in row 11 | Quick tunnels change their address on every start ("The hostname changes each time you create a Quick Tunnel", S13). Testers get a new link each restart | S13, S14, S15, S16 | [confirmed] Truehost `.co.ke`; quick tunnels change. [secondary] Cloudflare `.com` price (a rival registrar's table), free-host claims. Vercel's free plan is non-commercial only, so avoid it |
| **5. Android test build** (checklist decision 5) | A phone-installable Android test app | **A. Free local build** (an APK file made on our own machine, or Expo's free plan: 15 Android builds a month, low-priority queue). **B. Expo Starter** US$19 = KES 2,451 a month. **C. Google Play test track** needs the US$25 account (row 12) | A: 0. B: 0. C: see row 12 | A: 0 / 0. B: 2,451 / 2,451 | None for A | **A.** Testers install the APK directly | Android testers wait in a slower build queue, or no Android test happens | S17, S18 | [confirmed] Expo's free plan and US$19 plan. [secondary] local-build steps |
| **6. AI model calls beyond the free tiers** (N16) | Tilly keeps answering if the free tiers (FA1 to FA5) run out or refuse our traffic | **A. Do not buy:** Groq, Cerebras and Gemini free keys, rules first, cached answers, daily limit per person. **B. Pay-as-you-go on Groq**, `gpt-oss-120b`: US$0.33 in and US$0.71 out per million tokens = KES 0.17 a call. `gpt-oss-20b` is cheaper: KES 0.09 a call. **C. Other hosts:** Cerebras, DeepInfra, Together, Cloudflare Workers AI: all under US$0.0025 (KES 0.32) a call | A: 0. B: 0. C: 0 | A: 0 / 0. **B: 347 / 6,940** if every call were paid (2,000 and 40,000 calls), so a ceiling [assumed]. C: about the same | A card and Nilay's yes (DECISIONS #3). Free tiers may keep prompts, so FA5 (no personal data in a prompt) still applies. FA4 must show the model passes the booking-reply rules | **A until FA4 and a week of staging use show the free tiers fall short.** Then B with a hard cap of KES 1,290 (US$10) a month | Tilly slows or stops when a free limit is hit (Groq free: about 57 calls a day on the 8,000 tokens-a-minute limit; Cerebras free: about 285 a day) | S19, S20, S21 | [confirmed] Groq prices. [secondary] free limits, other hosts. [assumed] 20 calls a user |
| **7. ODPC registration** (T52) | Lawful processing of Kenyan users' data; needed before launch | **A. Do not buy:** cannot launch lawfully if we are required to register. **B. Register as a data controller:** KES 4,000 once, valid two years, renewal KES 2,000 (micro and small tier). **C. Controller and processor:** two registrations, KES 8,000 if both are needed (we process for venues?) | A: 0. **B: 4,000** [confirmed]. C: 8,000 [assumed] | 0 / 0 (renewal KES 2,000 every two years) | Lawyer confirms the tier, whether we also register as processor, and whether a Data Protection Officer (DPO) is mandatory. A named DPO has no registry fee; a hired DPO service is quote only. The impact assessment draft is in `docs/legal/dpia` | **B now; lawyer decides on C.** Hospitality and direct marketing are on the ODPC's list of sectors that must register whatever their size | Operating without registration is an offence risk. The ODPC has published expired-certificate lists (`docs/legal/17`) | S22, S23 | [confirmed] KES 4,000, 2,000, two-year validity, tier, sector list. The FAQ page itself had a bot check, so I read the ODPC's own guidance note and Regulations instead. C is [assumed] |
| **8. Legal advice on AI messages and calls** (T46) | Disclosure script, recording line, per-venue "no AI requests" flag checked by a Kenyan lawyer before any real message or call | **A. Do not buy:** no real AI message or call goes out. **B. Add it to the January advocate engagement** (DECISIONS #21, already planned at KES 50,000 to 150,000 for the legal pack [assumed in `plan/08`]). **C. A separate fixed-fee opinion** | A: 0. **B: 45,000 to 240,000 extra** (3 to 6 extra hours at KES 15,000 to 40,000 an hour) [assumed]. C: same range | 0 / 0 | Nilay books the advocate. Ask for a fixed fee in writing; the hourly range is only indicative | **B.** Needed before item 1 or 2 goes live. Ask the lawyer to read the ODPC's AI guidance too (I could not open the file the helper named; it returned "not found") | Items 1 and 2 stay demo only | S24, S25 | [secondary] KES 15,000 to 40,000 an hour. [assumed] the hours. Quote only |
| **9. Deposits through M-Pesa** (T47) | A venue can ask for a deposit; the person approves an M-Pesa prompt | **A. Do not build** (design only, payments rule). **B. Our own Till and Daraja:** fee 0.55% of the amount, capped at KES 200, nothing below KES 500 (KES 5.50 on KES 1,000). **C. An aggregator:** Paystack Kenya 1.5% (KES 15 on KES 1,000), IntaSend 3% (KES 30), Flutterwave 2.9%. Pesapal and DPO: quote only | A: 0. B: 0 found (go-live fee not published; company papers and KRA PIN needed). C: 0 (IntaSend: no setup fee) | A: 0 / 0. B: 110 / 2,200 (20 and 400 deposits). C: Paystack 300 / 6,000; IntaSend 600 / 12,000. Refund payouts extra (IntaSend KES 100 each) | **Build waits for Nilay (payments rule).** Needs a registered company, KRA PIN and a live Till or Paybill. A lawyer should say whether holding venue money needs a licence. Safaricom's pages are behind a bot check | **A now.** If Nilay approves later: an aggregator first (faster go-live, no Safaricom papers). Build effort: **8 to 10 agent-days** on Daraja directly; **6 to 8** on an aggregator [assumed], plus a Fable review | No deposits. Venues take deposits by hand | S26, S27 | [confirmed] IntaSend 3%, no setup fee. [secondary] Till fee, Paystack, Flutterwave. [assumed] build days, 20% share, KES 1,000. Pesapal, DPO, Daraja go-live: quote only |
| **10. Hosting, database and disk** (production; `plan/19` 2.12) | The live app, from 8 Feb (DECISIONS #23, approved) | **A. Staging only, free:** Supabase free plan (500 MB, paused after a week idle) and the `jenga-cloud` server. **B. Supabase Pro** US$25 = KES 3,225 a month, plus one small API container US$7 to 15 = KES 903 to 1,935. **C. Self-host the database on `jenga-cloud`** | A: 0. B: 0. C: 0 | A: 0 / 0. **B: 4,128 to 5,160** both volumes. C: 0 | Nilay buys it (DECISIONS #23). The server may not be free: Oracle's free allowance is now 2 OCPUs and 12 GB, 200 GB disk, and an idle server can be reclaimed. Check the Oracle bill | **B from 8 Feb.** The free plan pauses when idle, so it cannot serve the public | Staging stays up. The public launch has no database | S28, S29 | [confirmed] Supabase and Oracle limits. [assumed] container price (`plan/08`) |
| **11. Public-launch domains** (T17, DECISIONS #25) | The public address, email and the WhatsApp business profile | **A. Free address only.** **B. `.com` at Cloudflare and `.co.ke` at Truehost:** KES 1,441 + KES 299 | A: 0. **B: 1,740** | 0 / 0 | Name and trademark check on "Plansy" first (DECISIONS #25). Availability not checked | **B before any public page.** Renewal KES 2,941 a year | A public launch on a `.pages.dev` link looks unfinished | S13, S14 | [confirmed] `.co.ke`. [secondary] `.com` |
| **12. App store accounts** | iPhone and Android store builds | **A. None:** APK for Android, no iPhone test. **B. Google Play** US$25 once = KES 3,225. **C. Apple** US$99 a year = KES 12,771 | A: 0. **B+C: 15,996** | 0 / 0 | The company papers (Jenga Labs, DECISIONS #2). A new personal Play account needs 12 testers for 14 days before production [secondary]; check whether the company account avoids that | **B and C by mid-Feb**, before the 1 Mar beta. Apple renews each year | No iPhone test and no store listing | S30, S31 | [confirmed] US$25 and US$99 |
| **13. Maps** (`plan/19` 3.2) | The premium map in Explore | **A. Self-host open map tiles (Protomaps file):** free software, our own storage. **B. MapTiler** free plan is for non-commercial use only; paid US$30 = KES 3,870 a month. **C. OpenStreetMap's public tile server:** not allowed for production use at our scale | A: 0. B: 0 | A: 0 / 0. B: 3,870 / 3,870 | Build time to host the tiles | **A.** Credit OpenStreetMap | A map built on the public OSM server can be blocked without notice | S32, S33 | [secondary] all (read by a research helper) |

## 3. Notes where the table cannot hold the reason

**Row 1, WhatsApp.** Meta lists Kenya under "Rest of Africa" (S1, [confirmed]). In Meta's rate-card file, a research helper read US$0.004 for utility, authentication and service messages and US$0.0225 for marketing in that region (S2, [secondary]; the file link is signed and expires). Kenyans.co.ke reports KES 0.52 and about KES 3.2 to 3.3 (S3, [secondary]). The two agree: 0.004 × 129 = KES 0.516. Marketing at US$0.0225 is KES 2.90. The 1,000 free service messages a month apply per number from 1 Oct 2026 (S1, [confirmed]). Meta's January 2027 card leaves Rest of Africa unchanged (helper, [secondary]). Business verification itself: no fee on Meta's pricing page. Vendor blogs call it free, but I did not read them, so KES 0 is **[assumed]**. The blue tick is a separate matter and Meta Verified is a paid subscription we do not need.

**Row 2, calls.** Working for option B per minute: Vapi hosting US$0.05 [confirmed] + speech-to-text 0.0095 + model 0.0077 + voice 0.0146 [secondary] = US$0.0818 = KES 10.55; plus Africa's Talking KES 2.50 [secondary] = KES 13.05 a minute. A 3-minute booking = KES 39.16. Launch: 30 calls = KES 1,175. Busier: 600 calls = KES 23,494. Twilio carries Kenyan calls at US$0.3933 a minute [confirmed], about five times dearer. I found no Kenyan rule that names call recording. The Data Protection Act asks us to tell a person why we collect data (s.29, per the helper), so a spoken "this call is by an automated assistant and is recorded" line is the safe reading. That is for the lawyer.

**Row 3, SMS.** Mobitech's price list says all prices are 16% VAT exclusive [confirmed]. KES 0.35 × 1.16 = KES 0.406. Sender IDs: Safaricom KES 7,800 and Airtel KES 8,000; with VAT that is KES 9,048 and KES 9,280, total KES 18,328. If Nilay wants only Safaricom first, the one-off falls to KES 9,048. Celcom publishes KES 0.60 a code under 5,000 and a sender ID of KES 6,500 per network [secondary]. Advanta, TextSMS and Onfon do not publish SMS prices: quote only. Firebase's first 10 messages a day are free, so launch-month volume (about 5 a day) could cost nothing there [secondary]; busier volume is KES 48,762, which is why it is not the choice.

**Row 4, test link.** The problem in T17 is that a quick tunnel's address changes on every start [confirmed]. A named tunnel is stable but needs a domain on Cloudflare [secondary]. So the free fix is a fixed address that does not depend on a tunnel: a free static host for the web app, or an address built from a fixed server IP. I did not check whether `jenga-cloud` has a fixed public IP. Whoever runs the server should check that first.

**Row 6, AI calls.** Per call: 0.003 × 0.33 + 0.0005 × 0.71 = US$0.001345 = KES 0.1735. Launch: 2,000 calls = KES 347. Busier: 40,000 calls = KES 6,940. These are ceilings: free tiers absorb part of the calls, but their limits are small and uncertain. The Groq free-tier limits shown on its page may belong to the paid "Developer" plan, so check the console before relying on them. Gemini's free tier uses prompts to improve Google's products ("Used to improve our products: Yes", helper-read, [secondary]), another reason to keep personal data out of every prompt (FA5). `plan/08` plans US$0.04 a user (KES 5.16); my figure at 20 calls is US$0.027 (KES 3.47), lower because it uses Groq's price.

**Row 7, ODPC.** Source: the ODPC's own guidance note and the 2021 Regulations, Second Schedule. Micro and small tier (up to 50 staff, turnover up to KES 5 million): registration KES 4,000 once, renewal KES 2,000 "after every 2 years"; medium KES 16,000 and KES 9,000; large KES 40,000 and KES 25,000 [confirmed]. The certificate is valid two years [confirmed]. Hospitality and direct marketing are on the list of sectors that must register whatever their size [confirmed]. The brief's KES 4,000 is right, but it is the registration fee. The renewal is KES 2,000. If a fee is charged per registration and we need both controller and processor, that is KES 8,000 **[assumed]**. The portal and payment method were not checked.

**Row 8, lawyer.** No published price. The only figure found is an indicative partner rate of KES 15,000 to 40,000 an hour from a commercial guide that I did not open, from a search summary (S25, [secondary]). Hours are my guess (3 to 6). `plan/08` already budgets KES 50,000 to 150,000 for the legal pack; if the lawyer takes T46 inside that fee, the extra cost is nil.

**Row 9, deposits.** A research helper read the Standard report (2 Aug 2026) that Safaricom's Till fee is free up to KES 500 and then 0.55%, capped at KES 200 [secondary]. Paystack's page was behind a bot check, so 1.5% is from a search snippet [secondary]. IntaSend's page lists 3% and no setup fee [confirmed]. Customers pay no M-Pesa fee on a Till payment, per a Safaricom PDF snippet [secondary]. Who pays the fee, the venue or Plansy, is for Nilay (DECISIONS #37 says no venue fees). The 6 to 10 build days cover: STK push, callback checks, the payment state machine (pending, paid, failed, unknown, settled by status query), one ID per payment, deposit and refund rules, admin view, sandbox tests, and a Fable review. Agent days sit inside the subscription (`plan/08`), so the cash cost is KES 0.

**Rows 10 to 13.** Supabase Free: 500 MB, 50,000 users, paused after a week idle; Pro US$25 [confirmed]. Oracle: 1,500 OCPU hours and 9,000 GB hours a month free, which the page says is 2 OCPUs and 12 GB; 200 GB disk [confirmed]. Whether `jenga-cloud` fits inside that is unknown: check the billing console. Map tiles: the OpenStreetMap tile policy says access can be withdrawn at any point for commercial services (helper-read, [secondary]).

## 4. The working for the totals

Rate: KES 129 = $1. All rounded to the whole shilling.

**One-off, recommended choices (year one):**

| Row | Item | KES |
| --- | --- | --- |
| 3 | Sender IDs, Safaricom and Airtel (7,800 + 8,000) × 1.16 | 18,328 |
| 7 | ODPC, controller | 4,000 |
| 8 | Lawyer, T46 | 45,000 to 240,000 |
| | **P5 subtotal (rows 1 to 8)** | **67,328 to 262,328** |
| 11 | Domains, 1,441 + 299 | 1,740 |
| 12 | Google Play 3,225 + Apple 12,771 | 15,996 |
| | **Other items subtotal** | **17,736** |
| | **All recommended** | **85,064 to 280,064** |

Check: 18,328 + 4,000 + 45,000 = 67,328; 18,328 + 4,000 + 240,000 = 262,328; 67,328 + 17,736 = 85,064; 262,328 + 17,736 = 280,064.

**Monthly, recommended choices:**

| Row | Item | Launch month | Busier month |
| --- | --- | --- | --- |
| 1 | WhatsApp, 300 and 6,000 messages × 0.516 | 155 | 3,096 |
| 3 | SMS, 150 and 3,000 codes × 0.406 | 61 | 1,218 |
| | **P5 subtotal** | **216** | **4,314** |
| 10 | Hosting: Supabase 3,225 + container 903 to 1,935 | 4,128 to 5,160 | 4,128 to 5,160 |
| | **All recommended** | **4,344 to 5,376** | **8,442 to 9,474** |

Check: 155 + 61 = 216; 3,096 + 1,218 = 4,314; 216 + 4,128 = 4,344; 216 + 5,160 = 5,376; 4,314 + 4,128 = 8,442; 4,314 + 5,160 = 9,474.

**Held items, monthly, if all were bought:**

| Item | Launch | Busier |
| --- | --- | --- |
| Calls (row 2B) | 1,175 | 23,494 |
| AI calls (row 6B, ceiling) | 347 | 6,940 |
| Paid Android build, Expo Starter (row 5B) | 2,451 | 2,451 |
| Deposit fees, aggregator (row 9C: Paystack to IntaSend; Flutterwave 2.9% falls inside this range) | 300 to 600 | 6,000 to 12,000 |
| **Added** | **4,273 to 4,573** | **38,885 to 44,885** |
| Ceiling with the recommended | 8,617 to 9,949 | 47,327 to 54,359 |

Deposits are priced on an aggregator because row 9 recommends one first. For comparison only, and outside the sum: on our own Till (row 9B) deposit fees would be 110 at launch and 2,200 busier. IntaSend refund payouts (KES 100 each) are extra, have no assumed volume, and are not in the ceiling.

Check: 1,175 + 347 + 2,451 + 300 = 4,273; 1,175 + 347 + 2,451 + 600 = 4,573; 23,494 + 6,940 + 2,451 + 6,000 = 38,885; 23,494 + 6,940 + 2,451 + 12,000 = 44,885; 4,344 + 4,273 = 8,617; 5,376 + 4,573 = 9,949; 8,442 + 38,885 = 47,327; 9,474 + 44,885 = 54,359.

**Yearly after year one:** Apple 12,771 + domains (1,441 + 1,500) 2,941 = 15,712. ODPC renewal KES 2,000 every two years is KES 1,000 a year spread out. Total about KES 16,712 a year on that basis [assumed].

## 5. Checked, free (with the limit)

| Item | Why it is free for us | Limit to watch | Mark |
| --- | --- | --- | --- |
| Overture, OpenStreetMap, Foursquare open places, our scrapers, Instaloader (DECISIONS #46) | Open data and our own jobs on our server | Server disk under 80% (2.12). No paid place or review vendor: the 29 Nov paid-vendor fill (about US$75 once, US$15 a month, DECISIONS #24) stays off | [confirmed] decision text |
| Google Places allowance | Free caps per month: Autocomplete 10,000; Place Details Essentials 10,000, Pro 5,000, Enterprise (ratings) 1,000. After that about US$20 per 1,000 (KES 2,580). Id-only calls are free | A billing card is needed to turn it on. Its terms limit storing results (plan/18 decides). At 2,000 rating lookups the extra would be KES 2,580 | [confirmed] 10,000 line; [secondary] the rest (S34) |
| Push messages (T12) | Firebase Cloud Messaging and Expo push cost nothing | Expo: 600 a second; Apple push needs the Apple account (row 12) | [secondary] (S35) |
| Error reporting (T16) | Sentry free plan: 1 user, 5,000 errors | Team plan US$29 = KES 3,741 a month | [confirmed] US$29; [secondary] free limit (S36) |
| Meta business verification, D-U-N-S | Nilay started both; no fee found | Not confirmed on Meta's pages | [assumed] |
| Instagram hashtag search, TikTok Creative Center | Free public routes (`plan/19` 2.8, 2.14) | After Meta verification; public pages only | [assumed] |
| Free AI hosts (FA1 to FA3) | Free keys; open model on our server | Small daily limits (row 6) | [secondary] |
| Staging sign-in code | Dummy, staging only (DECISIONS #44) | Must never run in production | [confirmed] decision text |

**Not priced here** (no source read; carried from `plan/08`, all [assumed]): web search and page-reading for Tilly, about US$0 to 50 a month; trademark search and filing, KES 10,000 to 30,000; curator, KES 45,000 a month from Feb; ticket partner feeds (Ticketsasa, Mookh, Quicket), which `plan/18` reads before any price exists; Plansy Plus by M-Pesa (B3, design only, same rails as row 9).

## 6. Decisions for Nilay

The safe default for every line is **do not buy**.

| # | Item | Decision | Safe default | My recommendation |
| --- | --- | --- | --- | --- |
| 1 | WhatsApp booking messages (F14) | Buy the direct Cloud API after Meta verification? About KES 155 to 3,096 a month | Do not buy | Yes, after verification and T46 advice |
| 2 | Booking phone calls (F14) | Buy a call line and voice AI? About KES 1,175 to 23,494 a month | Do not buy | Not before launch |
| 3 | SMS sign-in codes (T11) | Buy Mobitech SMS and two sender IDs? KES 18,328 once, then about KES 61 to 1,218 a month | Do not buy | Yes, before launch |
| 4 | A fixed test link (T17) | Buy a domain for it? | Do not buy | Do not buy. Use a free address; buy domains with row 11 |
| 5 | Android test build | Pay for a build service? | Do not buy | Do not buy. Free APK |
| 6 | AI calls beyond the free tiers (N16) | Add a paid host with a KES 1,290 monthly cap? | Do not buy | Only if free tiers fall short |
| 7 | ODPC registration (T52) | Pay KES 4,000 (KES 8,000 if processor too)? | Do not buy | Yes, after the lawyer confirms the tier |
| 8 | Lawyer on AI messages and calls (T46) | Add to the January advocate; KES 45,000 to 240,000 extra? | Do not buy | Yes, before items 1 and 2 |
| 9 | Deposits through M-Pesa (T47) | Build it? 6 to 10 agent-days; fees KES 5.50 to 30 per KES 1,000 | Do not build | Design only now |
| 10 | Production hosting from 8 Feb | KES 4,128 to 5,160 a month? | Do not buy | Yes (already approved, DECISIONS #23) |
| 11 | Public-launch domains | KES 1,740 first year? | Do not buy | Yes, before any public page |
| 12 | Google Play and Apple accounts | KES 15,996 in year one? | Do not buy | Yes, by mid-Feb |
| 13 | Maps | Pay MapTiler? | Do not buy | Do not buy. Host our own tiles |

## 7. Sources

All read on 8 Dec 2026. "Me" means read by me. "Helper" means read by a research helper whose report I used; I did not re-read it.

| # | Page | Read by |
| --- | --- | --- |
| S1 | Meta, WhatsApp Business Platform pricing: https://developers.facebook.com/documentation/business-messaging/whatsapp/pricing | Me |
| S2 | Meta rate card, "USD list rates" file linked from S1 (signed link, expires) | Helper |
| S3 | Kenyans.co.ke, WhatsApp prices from 1 Oct: https://kenyans.co.ke/news/127393-how-much-kenyan-businesses-will-pay-send-whatsapp-messages-october-1 | Me |
| S4 | Twilio WhatsApp pricing https://www.twilio.com/en-us/whatsapp/pricing ; 360dialog https://360dialog.com/pricing | Helper |
| S5 | Twilio voice, Kenya: https://www.twilio.com/en-us/voice/pricing/ke | Me |
| S6 | Vapi pricing: https://vapi.ai/pricing (hosting and free credit: me; add-on ranges: helper) | Me, helper |
| S7 | Africa's Talking voice, Kenya: https://help.africastalking.com/en/articles/6049200-voice-pricing-kenya (bot check; search excerpt only) | Helper |
| S8 | Retell pricing https://www.retellai.com/pricing | Helper |
| S9 | Mobitech pricing: https://www.mobitechtechnologies.com/pricing | Me |
| S10 | Twilio SMS Kenya: https://www.twilio.com/en-us/sms/pricing/ke (me); Twilio Verify https://www.twilio.com/en-us/verify/pricing (helper) | Me, helper |
| S11 | Firebase and Identity Platform pricing: https://cloud.google.com/identity-platform/pricing | Helper |
| S12 | Celcom Africa bulk SMS: https://www.celcomafrica.com/bulk-sms-kenya ; Techweez on Africa's Talking: https://techweez.com/2025/03/18/cheapest-bulk-sms-service-provider-in-kenya/ | Helper |
| S13 | Cloudflare quick tunnels: https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/do-more-with-tunnels/trycloudflare/ | Me |
| S14 | Truehost `.co.ke`: https://truehost.co.ke/domain-registration/ (me). `.com` at Cloudflare, from Porkbun's comparison: https://porkbun.com/about/domain-cost-calculator/com.txt (me; a rival's table) | Me |
| S15 | Free static hosts, named tunnels, Vercel terms: https://developers.cloudflare.com/pages/platform/limits/ , https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/get-started/create-remote-tunnel/ , https://vercel.com/legal/terms , https://nip.io/ | Helper |
| S16 | KENIC price change: https://techweez.com/2025/01/27/kenyan-domains-price-increase/ (not used for any figure) | Helper |
| S17 | Expo pricing: https://expo.dev/pricing | Me |
| S18 | Expo local builds: https://docs.expo.dev/build-reference/local-builds/ | Helper |
| S19 | Groq `gpt-oss-120b`: https://console.groq.com/docs/model/openai/gpt-oss-120b ; `gpt-oss-20b`: https://console.groq.com/docs/model/openai/gpt-oss-20b | Me |
| S20 | Cerebras https://inference-docs.cerebras.ai/models/openai-oss ; Gemini https://aistudio.google.com/docs/pricing ; OpenRouter https://openrouter.ai/docs/api-reference/limits ; Cloudflare Workers AI https://developers.cloudflare.com/workers-ai/platform/pricing/ | Helper |
| S21 | DeepInfra https://deepinfra.com/pricing ; Together https://www.together.ai/pricing | Helper |
| S22 | ODPC guidance note on registration: https://www.odpc.go.ke/wp-content/uploads/2024/02/ODPC-Guidance-Note-on-Registration-of-Data-Controllers-and-Data-Processors.pdf | Me |
| S23 | Registration of Data Controllers and Data Processors Regulations 2021, Second Schedule: https://www.odpc.go.ke/wp-content/uploads/2024/03/THE-DATA-PROTECTION-REGISTRATION-OF-DATA-CONTROLLERS-AND-DATA-PROCESSORS-REGULATIONS-2021.pdf | Me |
| S24 | Plan 08 and `docs/legal/17` in this repository (legal pack KES 50,000 to 150,000 and the ODPC checklist) | Me |
| S25 | Kenyan lawyer hourly rates, indicative: https://globallawexperts.com/commercial-lawyer-fees-kenya/ (search summary only; not opened) | Search summary |
| S26 | IntaSend pricing: https://intasend.com/pricing | Me |
| S27 | Safaricom Till fee, Standard Media, 2 Aug 2026: https://www.standardmedia.co.ke/business/article/2001554316/safaricom-halves-m-pesa-merchant-fees-in-cbk-led-move ; Paystack Kenya https://paystack.com/ke/pricing (bot check; snippet) ; Flutterwave https://flutterwave.com/ke/pricing | Helper |
| S28 | Supabase pricing: https://supabase.com/pricing | Me |
| S29 | Oracle Always Free resources: https://docs.oracle.com/en-us/iaas/Content/FreeTier/freetier_topic-Always_Free_Resources.htm | Me |
| S30 | Google Play Console fee: https://support.google.com/googleplay/android-developer/answer/6112435 | Me |
| S31 | Apple Developer Program fee: https://developer.apple.com/support/enrollment/ | Me |
| S32 | MapTiler pricing https://www.maptiler.com/cloud/pricing/ ; OSM tile policy https://operations.osmfoundation.org/policies/tiles/ ; Protomaps https://docs.protomaps.com/pmtiles/ | Helper |
| S33 | Mapbox pricing https://www.mapbox.com/pricing (not used for any figure) | Helper |
| S34 | Google Maps Platform pricing: https://developers.google.com/maps/billing-and-pricing/pricing (Autocomplete line: me; other lines: helper) | Me, helper |
| S35 | Firebase plans https://firebase.google.com/docs/projects/billing/firebase-pricing-plans.md.txt ; Expo push FAQ https://docs.expo.dev/push-notifications/faq/ | Helper |
| S36 | Sentry pricing: https://sentry.io/pricing/ (US$29 plan: me; free-plan limit: helper) | Me, helper |

## 8. Known limits

- Many provider pages sit behind bot checks (Safaricom, Africa's Talking, Paystack, KENIC, Namecheap, the ODPC's FAQ). I did not get round them. Africa's Talking, Safaricom Daraja, Pesapal and DPO prices are therefore secondary or quote only.
- The Meta US$0.004 and US$0.0225 rates come from a rate-card file a helper read; its link expires. Open Meta's rate card in a browser before buying.
- Sender IDs, lawyer hours, build days, call share and message counts are guesses and marked so.
- Nothing was tested with a real number, message or call.
- Domain availability for "Plansy" was not checked.
