# Integration workarounds until the approvals land: research report

Written 30 Nov 2026 for Nilay. **Research, not a build request.** Nothing here is built, signed up for or bought until Nilay answers the decision table in section 5.

His words, after hearing that the data engine's social and data integrations wait on accounts and approvals only he can set up: "also reserach workarounds for the intergation till then".

**The short answer.** Almost everything the friends alpha (18 Jan) and the closed beta (1 Mar) need can run without a single approval. The trick is to let **people** do the steps an API will later do, and to **link out** instead of reading data in. Five moves cover most of it:

1. **WhatsApp:** Meta's free test number for 5 team phones now. Then probably a real number on the Cloud API **before** business verification finishes (new portfolios get 2 numbers and 250 people a day; verification only raises those caps). Plus one cheap desk phone on the WhatsApp Business app, used by hand, for venues and promoters.
2. **Social (Instagram, Facebook, TikTok):** "Share to Plansy". People forward a post link or poster to our WhatsApp, paste it in the app, or use the web form. We keep the link and our own one-line summary. A curator reads public posts by hand and types the facts in. No tool reads Instagram or Facebook for us until App Review passes.
3. **Maps and ratings:** Overture and OpenStreetMap for places, a free key-less map (OpenFreeMap), and "Open in Google Maps" links that need no key. Ratings are our own Takes plus a "See on Google" and "See on TripAdvisor" link.
4. **Phones:** the web app is the alpha for iPhone users. Android friends get a test build file (APK). Store builds wait for the Apple and Google accounts.
5. **Money:** the "pay the organiser" calculator already planned for MVP. No STK Push until V1.

The keys that need only a card and ten minutes (model host, Brave, Google, TripAdvisor) are not really "waiting on approval". For those the cheapest workaround is to create the key on the planned date with a hard cap. Section 3 says what runs if he does not.

**The hard line, unchanged** (repo `CLAUDE.md` rule 1, decision #36, `plan/10` "Not built, even at the founder's risk"). Nothing here gets around bot protection, logins, CAPTCHAs or rate limits. No unofficial WhatsApp tools (no WhatsApp Web automation, no "poll APIs"). No unofficial Instagram or TikTok tools. No fake or burner accounts. No reading Meta or TikTok pages with a program, logged in or out. A **person** may read public posts in a normal app and type facts in; a **program** may not.

How to read the marks: **[V]** read on the provider's own page on 30 Nov 2026. **[P]** the provider's page as quoted in a search result or summary on 30 Nov 2026; open it in full before relying on it. **[3P]** third-party page (forums, blogs). **[U]** not verified. **[A]** our assumption. **[C]** calculated here.

Builds on (and does not repeat): `knowledge/research/2026-11-30-free-sustainable-place-data.md` (free place, rating and popularity sources), `plan/10-cheap-discovery-plan.md` sections 4, 11 and 13, `services/whatsapp/GO-LIVE.md`, the B48 audit `docs/product/audits/2026-11-30-group-flow-and-whatsapp-group-mode.md`, `plan/00-BUILD-PLAN.md` (founder accounts), and B26 on `origin/oracle/tonightly-discovery-live` (`services/discovery/README.md`, last commit dbe2a00).

---

## 1. When each approval realistically lands

| Integration | What it unlocks | What it waits on | When it realistically lands | Source |
| --- | --- | --- | --- | --- |
| **Meta business verification** | Higher WhatsApp caps (2,000 people a day, up to 20 numbers), Advanced Access for App Review, the blue-tick (OBA) application | Company documents, a live domain with email (`GO-LIVE.md` section 0) | Meta's Security Centre says about 2 business days [3P]. 2026 forum reports: 2 weeks, 20 business days, 32 business days, one over 3 months [3P]. **Plan for mid-January; have a beta plan that works if it slips past 1 March** | [Meta forum: 32 business days](https://communityforums.atmeta.com/questions-and-discussions-26/business-verification-in-review-for-32-business-days-the-bug-tool-sent-me-here-180620), [stuck since Nov 3 2026](https://communityforums.atmeta.com/questions-and-discussions-26/business-verification-stuck-in-review-since-nov-3-2026-portfolio-2583791165020835-182337) |
| **WhatsApp live numbers** | Real Plansy numbers for people, venues and Plan groups | A Meta app and a SIM; verification only raises caps | **Possibly week 2 of December, before verification.** Meta: "New business portfolios are initially capped at two registered business phone numbers", raised to 20 on verification [V]. Messaging limit for new portfolios: **250 unique people per 24 hours** outside the service window; verification is one route to 2,000 [V]. The page does not say verification is required to register a number [V]; test it | [Phone numbers](https://developers.facebook.com/documentation/business-messaging/whatsapp/business-phone-numbers/phone-numbers.md), [Messaging limits](https://developers.facebook.com/docs/whatsapp/messaging-limits) |
| **WhatsApp templates** | Reminders, "It's on", booking messages outside the 24-hour window | A WhatsApp account; Meta's template review | Minutes to a day once submitted (`GO-LIVE.md` section 4) [A] | — |
| **Meta App Review** (Instagram Business Discovery, venue Instagram/Facebook connect, hashtags, oEmbed Read, Page Public Content Access) | The official Instagram feed for ~1,000 named business accounts; venue-connected accounts; embeds | **Business verification first** for Advanced Access (developer report) [3P]; a screencast; a privacy URL | Dashboard reportedly says "most requests are reviewed within 10 days"; a July 2026 blog reports 20 days [3P]. After verification. **Realistic: February. A first rejection is common [A], so it may land after 1 March** | [Meta: in-progress limit and roles rule](https://developers.facebook.com/docs/app-review), [bundle.social, Jul 2026](https://bundle.social/blog/meta-app-review-20-days) |
| **Meta oEmbed Read** | Embedded Instagram and Facebook posts in our cards | "Requires App Review" and business verification, maybe extra contracts [V] | With App Review above | [Meta oEmbed Read](https://developers.facebook.com/docs/features-reference/meta-oembed-read) |
| **TikTok developer app** | Venues or creators connect TikTok (Display API) | TikTok app review | No stated review time [P]. **Sandbox works at once** for up to 10 accounts we own [P] | [TikTok sandbox](https://developers.tiktok.com/doc/add-a-sandbox) |
| **Google Maps key** | Free place IDs; capped live rating on tap | A Google Cloud billing account (card) [A] | Same day. Held by choice until the 10 Jan coverage test (decisions #24, #35) | `plan/10` section 7 |
| **TripAdvisor Content API** | Second labelled rating, 5,000 calls a month free | Sign-up with a card [P] | Same day [U] | [FAQ](https://tripadvisor-content-api.readme.io/reference/faq) |
| **Brave Search API** | Ask level 2 (finding things not in our hub) | Sign-up; a card appears to be needed ("Brave uses prepaid credits") [V] | Same day. $5 free credit a month, then $5 per 1,000; storing results only on a custom plan [V] | [Brave Search API](https://brave.com/search/api/) |
| **Open-model host keys** | Tilly, poster reading, page extraction (decision #33) | Sign-up, usually a card for paid use | Same day | `plan/03` section 1a |
| **Apple Developer Program (organisation)** | TestFlight, App Store; **now also Expo Go on iPhone** | A D-U-N-S number, then Apple's check | D-U-N-S: "up to 5 business days", then "up to 2 more business days" for Apple to receive it; free [V]. Apple's own enrolment review after that [U]. **Realistic: 2–3 weeks from the D-U-N-S request** | [Apple D-U-N-S](https://developer.apple.com/help/account/membership/D-U-N-S/) |
| **Google Play Console (organisation)** | Play internal, closed and production tracks | Organisation verification [U] | Days to a few weeks [U]. The "12 testers for 14 days" rule is written for **personal** accounts made after 13 Nov 2023 [V]; the page does not cover organisation accounts | [Play testing rule](https://support.google.com/googleplay/android-developer/answer/14151465) |
| **Safaricom Daraja** | STK Push, payment confirmations | Sandbox: a portal login. Production: a paybill or till and Safaricom's go-live [U] | Sandbox at once. Production is **V1 behind a licensed partner** (`plan/00`, decision 5); not needed for MVP | [Daraja portal](https://developer.safaricom.co.ke/) |

**What this means.** Only three things truly wait on someone else's clock: **Meta verification, Meta App Review, and the store accounts**. Everything else is a founder sign-up on a planned date.

---

## 2. Workarounds per integration

Each table is ranked by value for the alpha and beta, highest first. "Who" means: **agent** (an AI build or research session), **desk** (the curator or booking-desk person; the founder until the curator starts on 1 Feb), **founder** (Nilay). "Switch-off" is how it ends cleanly when the real integration arrives.

### 2a. WhatsApp (people number, venue number, Plan-group number)

Unlocks: join a plan, vote, "It's on", reminders, venue booking requests, forwarded posters, venue claims (`GO-LIVE.md`).

| # | Workaround | Value | Effort | Terms | Cost | Who | Switch-off |
| --- | --- | --- | --- | --- | --- | --- | --- |
| W1 | **Meta's test number** on staging, with up to **5 team phones** as recipients (`GO-LIVE.md` step 2) | High for testing the whole flow on real phones (B22's owed live test) | Low (founder: 30 min) | Allowed; test use only. No real users beyond the 5 | Free | Founder sets up; agents run the test | Replace the phone number ID in the secret store; nothing else changes |
| W2 | **Real people number before verification**: register the people SIM on the Cloud API as soon as the Meta app exists. Cap: 2 numbers and 250 people a day per portfolio [V] | **Very high.** 250 people a day is more than the friends alpha (about 20) and close to the beta's 300 testers, most of whom write first (free service window) | Low (founder: 1 hour) | Allowed; this is Meta's normal starting tier. Display name may show only after Meta approves it [U]. Test whether registration works unverified [U] | Free to register; messages billed as `GO-LIVE.md` (about KES 0.52 per utility template; replies free up to 1,000 a month per number) | Founder registers; agents switch staging over | None needed: verification lifts the caps on the same number |
| W3 | **wa.me links to the venue's own WhatsApp** with a pre-written booking request. The organiser taps "Message the venue", WhatsApp opens on **their** phone with the text ready, they press send | High: booking works with zero approvals and no venue opt-in. Already the fallback in `GO-LIVE.md` section 7 | Low (agent: a link builder; already in the plan as "message the venue yourself") | Allowed. The user sends from their own WhatsApp; we only build a link | Free | Agent | Stays as the fallback; Tilly's own booking request becomes the default once the venue number is live and the venue opted in |
| W4 | **Desk phone on the WhatsApp Business app** (a cheap Android, a fourth SIM, "Plansy Desk"). A person answers venues and promoters by hand, takes posters and booking confirmations, and types them into the console | High for supply (posters, venue claims, booking confirmations) and for friends beyond the 5 test phones | Medium: needs a person Thu–Sat evenings | Allowed as long as a **person** uses the app. No automation, no WhatsApp Web scripts, no unofficial clients (decision #36). Broadcast lists only reach people who saved the number [U] | SIM about KSh 100 [A]; a basic Android about KSh 8,000–12,000 [A], or a spare phone | Desk | Keep it as the human line for venues ("call or WhatsApp the desk"). **Do not use the people, venue or Plan-group SIMs in the Business app**: a number in the app cannot simply move to the Cloud API. Meta's "coexistence" path keeps both, but its docs are written for Solution Partners and Tech Providers, and it drops broadcast lists, groups and business tools [V]; whether we can use it for our own number is [U] |
| W5 | **Link card in the crew's own group** (option D in the B48 audit): Tilly or the app makes one message the organiser pastes into the group; friends vote on the web page | High: works for every friend, no WhatsApp API at all | Already designed; partly built | Allowed | Free | Agent | Stays: it is the base mode for friends who do not chat with a business |
| W6 | **Email and SMS for reminders** to alpha friends who said yes | Low-medium; reminders are nice, not core | Low | Allowed with consent | SMS about KSh 0.4–1.0 each (needs the SMS account, `plan/00` #12); email free on a small plan [A] | Agent | Off when WhatsApp templates are approved |

**Not used, ever:** WhatsApp Web automation, "WhatsApp poll APIs" sold online, group-joining bots, a personal WhatsApp number driven by a program. They break WhatsApp's terms and put every number under the Jenga Labs portfolio at risk (B48 audit section 3.1, decision #36).

### 2b. Instagram (Business Discovery, venue connect, hashtags, oEmbed)

Unlocks: the daily feed of ~1,000 named venue and promoter accounts, connected venue accounts, embeds (`plan/10` section 4).

| # | Workaround | Value | Effort | Terms | Cost | Who | Switch-off |
| --- | --- | --- | --- | --- | --- | --- | --- |
| I1 | **"Share to Plansy"**: anyone forwards a post link or a poster to our WhatsApp (built: B26 `whatsapp_posters` queue), pastes a link in the app's Add box, or uses the web Submit form (B31). We store **the link, the facts (what, where, when, price), our own one-line summary and who sent it**. No caption text, no images unless the sender owns them (`plan/10` option H stays off) | **Very high.** It is how Stories-only nights reach us, which even the official API cannot see | Low: the poster queue and submit form exist; a "paste a link" field is small | Allowed: the user shares a public link with us; facts are not protected; we link back | About $0.001 per poster read by a model [C]; $0 if the desk types it | Users and promoters send; desk or model fills facts; agent builds the field | Stays forever. When the API lands, a shared link to a known account is matched and refreshed by the API |
| I2 | **Promoter and venue self-submission drive**: the desk asks the top 100 promoters and venues to send their weekly line-up to the desk WhatsApp, an email address, or the form. A simple "send us your poster by Wednesday" habit | High: promoters want reach; this is how KenyaBuzz and Fever get supply (place-data report section 4) | Medium: outreach hours | Allowed | Free | Desk and founder | Stays. Later the venue connects its Instagram in the claim flow |
| I3 | **Curator watch list read by hand**: the curator follows the top accounts in the normal Instagram app on a Plansy account (the real Plansy professional account, not a burner) and types new events into the console with the post link | Medium-high for the top 100–200 accounts | Medium: about 30–45 min a day Thu–Sat [A] | Allowed: a person reading public posts. **Not allowed:** any tool, extension, macro or script that reads, saves or copies from Instagram; copying captions or images | Free; desk hours | Desk | Off when Business Discovery is approved; the list becomes the API's account list (B38) |
| I4 | **Development-mode Business Discovery**: Meta says "If your app will only be used by app users who have a role on the app itself, App Review is not required" [V]. The founder's own Plansy professional account can therefore try Business Discovery before review [U] | Medium: proves the code, records the App Review screencast | Low (agent) once the discovery app exists | Allowed for **building and testing**. Using an unreviewed app as a production data feed is a grey area; Meta could treat it as avoiding review [A]. Recommend: test and screencast only | Free | Founder creates the app; agent builds | Becomes the real feed on approval, same code |
| I5 | **Link card, no embed**: show "View on Instagram" with our own summary and the date, not an embedded post. Meta oEmbed needs App Review [V]; we do not fetch Instagram pages for previews (on 30 Nov even robots.txt sent us to the login page, place-data report section 2) | Medium: honest and fast | Low | Allowed: a plain link | Free | Agent | Switch to oEmbed embeds after approval if wanted |

**Not used, ever:** logged-out or logged-in reading of Instagram by a program, third-party "Instagram scraper" services, burner accounts, browser extensions that save posts, buying follower data.

### 2c. Facebook (venue Page connect, Page Public Content Access)

Unlocks: Page posts and, we expect, Page events of venues that connect; public Page posts later (`plan/10` section 4).

| # | Workaround | Value | Effort | Terms | Cost | Who | Switch-off |
| --- | --- | --- | --- | --- | --- | --- | --- |
| F1 | **Share to Plansy** for Facebook event links (same as I1): link, facts, our summary | Medium: some older venues and hotels post events only on Facebook | Low | Allowed | Free | Users, desk | Stays |
| F2 | **Ask venues for their calendar another way**: iCal export, a Google Calendar public link, a newsletter to our team inbox, or a CSV (B26 reads `ical` and `rss` already) | Medium-high for hotels, malls, cultural centres | Medium: outreach | Allowed | Free | Desk, founder emails | Stays; venue connect adds to it |
| F3 | Curator reads public Facebook Pages by hand, as I3 | Low-medium | Medium | A person only; no tools | Free | Desk | Off on approval |

Facebook's robots.txt disallows all crawling without written permission (`plan/10` option E). No program touches Facebook.

### 2d. TikTok (developer app: Login Kit, Display API)

Unlocks: venues and creators connect their TikTok; their public videos' details (`plan/10` section 4).

| # | Workaround | Value | Effort | Terms | Cost | Who | Switch-off |
| --- | --- | --- | --- | --- | --- | --- | --- |
| T1 | **Share to Plansy** for TikTok links (as I1) | Medium: TikTok is mostly a trend signal in Nairobi | Low | Allowed | Free | Users, desk | Stays |
| T2 | **Embed shared TikTok links** with TikTok's public embed. The oEmbed endpoint is `https://www.tiktok.com/oembed?url=…` and the page names no key [P]; TikTok says the old embed "will be deprecated soon" and recommends its Embed Player [P] | Medium: a real video in the card, played by TikTok | Low | Allowed: TikTok's own embed, links back | Free | Agent | Stays |
| T3 | **TikTok sandbox** (up to 10 accounts we own [P]) to build and test Login Kit and Display API before review | Low for users, high for readiness | Low | Allowed: TikTok's test mode | Free | Founder creates the developer app; agent builds | Becomes live on approval |

### 2e. Google Maps key (Places API: IDs and live rating on tap)

Unlocks: free place IDs, capped live Google rating, hours and phone on tap (`plan/10` section 7). Held until the 10 Jan coverage test by decision (#24, #35).

| # | Workaround | Value | Effort | Terms | Cost | Who | Switch-off |
| --- | --- | --- | --- | --- | --- | --- | --- |
| G1 | **"Open in Google Maps" and "Directions" links with no key**. Google: "You don't need a Google API key to use Maps URLs" [V]. Search by name plus coordinates (`query=`); directions by `destination=`; add `query_place_id` later when we have IDs [V] | **Very high**: every place card gets one tap to Google's own page, reviews and photos, at $0 | Low | Allowed: Google's documented URLs | Free | Agent | Add `query_place_id` when the key lands; links get exact |
| G2 | **Our own map on a key-less tile service**: MapLibre with OpenFreeMap. "No registration, no user database, no API keys, and no cookies"; commercial use allowed with attribution [P] | High: the Explore map works without Google | Low-medium | Allowed with attribution | Free | Agent | Stays (cheaper than Google tiles at scale) |
| G3 | **Places from Overture and OSM** (live in B01: 57,837 Nairobi places), matched and checked by the desk for the top 500 | High; already the base | Built | Open licences | Free | Agent, desk | Place IDs are added by matching after the key |
| G4 | **Ratings without Google**: Plansy Takes, plus the G1 link labelled "See Google reviews" | Medium: friends' Takes matter more in a group app (place-data report section 4) | Built (B30) | Allowed | Free | — | The live Google rating on tap appears beside, never blended |
| G5 | **Apple Maps link** for iPhone users (`maps.apple.com/?q=…`) [U] | Low-medium | Low | Allowed [U] | Free | Agent | Stays |

### 2f. TripAdvisor (free tier: second rating)

| # | Workaround | Value | Effort | Terms | Cost | Who | Switch-off |
| --- | --- | --- | --- | --- | --- | --- | --- |
| R1 | **"See on TripAdvisor" link** (a search link by name and city) on restaurant and hotel cards | Low-medium | Low | A plain link; no data read [U on their link rules] | Free | Agent | Replaced by the labelled rating once the key exists and its display rules are read |

Nothing else is needed: the 10 Jan test counts a TripAdvisor rating as only one of three ways to pass the rating line.

### 2g. Brave Search (Ask level 2: "find anything")

| # | Workaround | Value | Effort | Terms | Cost | Who | Switch-off |
| --- | --- | --- | --- | --- | --- | --- | --- |
| B1 | **Level 1 only**: Ask answers from our hub (`plan/10` section 9) | High: most alpha questions are "dinner in Kilimani Friday" | Built | — | Free | — | Level 2 switches on with the key |
| B2 | **"Tilly asks the desk"**: a question the hub cannot answer goes to the desk queue; the desk finds it by hand and the answer reaches the user and the hub ("We'll tell you within 2 hours", Thu–Sat evenings) | High for trust; every find fills the hub | Medium: desk hours | Allowed | Free | Desk | Stays as the fallback when search finds nothing |
| B3 | **Read a pasted link**: if the user pastes a venue or event URL, our own fetcher reads that one page (robots.txt obeyed, B02/B26 rules) and the model pulls the facts | Medium | Low (exists in B26) | Allowed inside rule 1 | Cents | Agent | Stays |
| B4 | **Wikipedia and Wikidata APIs** for landmarks and big venues | Low | Low | Open | Free | Agent | Stays |

**Not used:** self-hosted SearXNG or any tool that scrapes Google or Bing results; Google's Custom Search JSON API (closes 1 Jan 2027, `plan/10` section 9).

### 2h. Open-model host keys (Tilly, poster reading, extraction)

Decision #33: open-weight models, cheaply hosted. B26 waits for a key: pages rules cannot read wait in a queue (README, 30 Nov).

| # | Workaround | Value | Effort | Terms | Cost | Who | Switch-off |
| --- | --- | --- | --- | --- | --- | --- | --- |
| M1 | **Create the planned key on 14 Dec with a $30 hard cap** (`plan/10` section 13 step 6). This is the real answer: a pay-per-token host is a sign-up, not an approval | Very high | Founder: 15 min | Check each host's data rules: no training on our prompts [U per host] | Pay as used, capped | Founder | — |
| M2 | **Rules first, model later**: B26 already reads iCal, schema.org and ticketing pages with no model; posters wait in the desk queue and the desk types the facts | High for discovery | Built | — | Free | Desk | Queue drains automatically when the key lands |
| M3 | **Self-hosted small open model on `jenga-cloud`** (llama.cpp): about 10–25 tokens a second on 4 cores [3P], fine for batch extraction overnight, slow for chat (`plan/10` section 5) | Medium (batch); low for Tilly chat | Medium (agent) | Open licences | Free | Agent | Stays as the fallback if a host fails |
| M4 | **Free tiers** for build and evals only: OpenRouter `:free` models, 20 a minute and **50 a day** (1,000 a day after buying $10 of credit) [V]; Cloudflare Workers AI, **10,000 Neurons a day** free [V]. Each needs a founder account | Low-medium: too small and too unreliable for users | Low | **No personal data**: free endpoints may log or train on prompts [U per provider]. Evals on made-up data only | Free | Founder signs up; agent | Off when M1 exists |
| M5 | **Scripted Tilly for the alpha**: fixed buttons and templates for the group flow (Simple mode, "Let Tilly pick" uses our ranking, not a model) | Medium: the group flow does not need a model to work (B48 audit, Simple mode) | Low-medium | — | Free | Agent | Model replies switch on behind a flag |

### 2i. Apple and Google developer accounts (store builds, sign-in)

Unlocks: TestFlight, Play testing tracks, store listing by 15 Mar (`plan/00` milestone M8), native push, Sign in with Apple and Google.

| # | Workaround | Value | Effort | Terms | Cost | Who | Switch-off |
| --- | --- | --- | --- | --- | --- | --- | --- |
| S1 | **Web app as the alpha for everyone, iPhone first**. Plan links already open on the web (`plan/00`: web at "core loop" parity). Add to Home Screen; iOS sends web push only to home-screen web apps (iOS 16.4 and later) [U] | **Very high**: no store, no account, every phone | Built in part (web app) | Allowed | Free | Agent | Stays: friends without the app keep using it |
| S2 | **Android test build file (APK)** made with Expo's build service, internal distribution, sent by link to Android friends | High for Android friends | Low | Allowed: sideloading our own test build. Needs the free Expo account (`plan/00` #6) [A] | Free plan | Founder makes the Expo account; agent builds | Replaced by Play internal testing |
| S3 | **Not Expo Go on iPhones**: Expo's docs now say "To install Expo Go on your iOS device, you will need an active subscription to the Apple Developer Program" [V]. On Android, Expo Go has no remote push since SDK 53 [P] | — (avoid a dead end) | — | — | — | — | — |
| S4 | **Sign-in by phone code or email link** until Google and Apple sign-in exist. Apple's rule that apps offering third-party sign-in must also offer Sign in with Apple applies to store builds [U] | High | Built (B09, phone code) | Allowed | SMS about KSh 0.4–1.0 each | Agent | Add Google and Apple buttons when the accounts exist |
| S5 | **Start the D-U-N-S request now** (free, up to about 7 business days [V]). It is the long pole for Apple | High | Founder: 20 min | — | Free | Founder | — |

### 2j. Daraja M-Pesa (STK Push)

Unlocks: a payment prompt on each friend's phone; confirmations. Already **not on the MVP path** (`plan/00`: "Square up is a calculator plus 'pay the organiser' from each person's own M-Pesa").

| # | Workaround | Value | Effort | Terms | Cost | Who | Switch-off |
| --- | --- | --- | --- | --- | --- | --- | --- |
| P1 | **Square-up calculator**: bill total or photo → each person's share → "Pay Wanjiru KES 2,480 on 07XX…" with copy buttons for the number and the amount | High; it is the MVP design | Built or planned | Allowed: Plansy never holds money (`07` rule 1) | Free | Agent | Stays as the default even after V1 |
| P2 | **"Reply PAID" or tap "I paid"** to tick people off; the organiser confirms | Medium | Low | Allowed | Free | Agent | STK confirmations tick it automatically in V1 |
| P3 | **Show the venue's own till or paybill** for deposits when the venue gave it in its claim | Medium for big groups | Low | Allowed: the user pays the venue directly | Free | Desk collects; agent shows | Stays |
| P4 | **Daraja sandbox** for the build (B23) | Readiness only | Founder makes the portal login (`plan/00` #13) | Allowed | Free | Founder, agent | Goes live with the licensed partner in V1 |

---

## 3. What runs in the alpha and the beta if nothing is approved

This is the worst case: no Meta verification, no App Review, no store accounts by 1 March. The product still works.

| Part of the product | Friends alpha (18 Jan, about 20 people) | Closed beta (1 Mar, 300 testers) |
| --- | --- | --- |
| Join and vote | Web link in the crew's own group (W5); 5 team phones on the WhatsApp test number (W1) | Web link; the real people number on the 250-a-day starting tier (W2) if registration works unverified; otherwise web only |
| Tilly | Scripted Simple mode (M5) plus a model if the key exists (M1) | Model on the $30-capped key (M1) |
| Booking | "Message the venue" wa.me link (W3); desk confirms by phone (W4) | Same, plus the venue number on the starting tier (W2) for venues that opted in |
| Reminders | Push on Android build, web push on home-screen iPhones, email | Same, plus approved WhatsApp templates if a real number exists |
| Events and nights | B26 sources (Luma, ticketers, iCal), forwarded posters, the form, the desk watch list (I1–I3) | Same, with the curator full time from 1 Feb |
| Places, map, ratings | Overture and OSM, OpenFreeMap, "Open in Google Maps", Takes (G1–G4) | Same, plus the Google key or the vendor after the 10 Jan test |
| Ask | Hub only, then "Tilly asks the desk" (B1, B2) | Brave key if created (3 Jan), else the same |
| Phones | Web app plus Android APK (S1, S2) | Same if Apple is late; TestFlight and Play testing when the accounts exist |
| Money | Calculator and pay-the-organiser (P1, P2) | Same |

**The real risk is not data. It is people time.** Every workaround above moves work to the desk. Estimated extra desk hours before the curator starts: about 6–10 a week for the founder in December and January (watch list 3–4, poster typing 1–2, venue calls 2–4) [A]. From 1 Feb the curator absorbs it inside the 30–45 hours already budgeted (`docs/product/16`).

**How it all switches off cleanly.** Four rules, so nothing has to be torn out later:

1. **Every workaround sits behind a flag** in `app_config` (the pattern of `notify.thursday_whatsapp` and the B27 vendor switch).
2. **Every record keeps its source** (`desk`, `shared_link`, `watch_list`, `submission`, `api:instagram`…), as B26 already does per field. When the API arrives, the same item gets a second sighting; nothing is re-keyed.
3. **Links are stored, never page copies.** So there is nothing to purge when an API takes over, except our own summaries.
4. **The desk phone and the "message the venue" link stay** as fallbacks after go-live; `GO-LIVE.md` section 7 already plans for a restricted number.

---

## 4. Operating plan by week, to 1 March 2027

Headline: **start Meta and Apple's clocks this week, put a real WhatsApp number on the starting tier by mid-December, run the alpha on the web app, an Android build and the desk phone, and decide on 14 February which workarounds the beta keeps.**

Builds marked "if approved" need Nilay's yes first (decision D-11).

| Week (Mon) | Founder | Desk (founder until 1 Feb, then curator) | Agents | Gate |
| --- | --- | --- | --- | --- |
| **30 Nov** | Start Meta business verification (#22). Look up or request the D-U-N-S number (free). Create the Plansy Instagram professional account and Facebook Page (`plan/10` step 2). Buy the SIMs incl. one desk SIM | — | Research only; this report | Verification submitted |
| **7 Dec** | Create the WhatsApp Meta app; add 5 team phones to the test number (W1). Try registering the **people** SIM on the Cloud API (W2). Submit templates | Set up the desk phone on the WhatsApp Business app (W4) | If approved: switch staging to the test number; run the B22 live test | Live test passed on 5 phones; know whether W2 works unverified |
| **14 Dec** | Model key with $30 cap (M1). Expo account. Create the separate discovery Meta app (`plan/10` step 3). Apple enrolment once D-U-N-S arrives | Start the watch list of 100 accounts (I3); send "post your line-up to us" to 30 promoters (I2) | If approved: "Open in Google Maps" links (G1), OpenFreeMap map (G2), "paste a link" field (I1), "Message the venue" link (W3) | Model key live; poster queue drains |
| **21 Dec** | TikTok developer app; sandbox (T3). Daraja portal login (P4). Partner emails to ticketers for iCal/CSV (F2) | Holiday-light: Christmas and New Year events through posters and the form | If approved: development-mode Business Discovery test and the App Review screencast (I4) | Screencast ready |
| **28 Dec** | Submit App Review **if** verification is done; otherwise keep the pack ready | NYE nights by hand (I2, I3) | Web push for home-screen iPhones (S1) | — |
| **4 Jan** | Brave key (3 Jan) or decide to stay on B1–B2. Venue SIM registered (second of the two starting numbers) | Venue calls: aim 10 opt-ins | Android APK by internal distribution (S2) | — |
| **11 Jan** | 10 Jan coverage test → Google key **or** vendor (never both) | Hand-check the top 500 begins | Scripted Simple mode Tilly as fallback (M5); flags for every workaround | M3 alpha feature-complete (17 Jan) |
| **18 Jan** | **Friends alpha starts**: web link plus Android APK; founder's phone and 4 team phones on WhatsApp | Desk on Thu–Sat evenings: "Tilly asks the desk" (B2), venue confirmations | Fix alpha problems weekly | Alpha running |
| **25 Jan** | Answer any App Review questions; resubmit if rejected | Watch list grows to 200 | — | — |
| **1 Feb** | Curator starts | Curator takes the desk phone, watch list, posters | — | — |
| **8 Feb** | Venue partnerships begin (`plan/00`) | 20 venue opt-ins target | TestFlight and Play internal testing if accounts exist | — |
| **15 Feb** | **14 Feb decision gate**: for each integration, live or workaround for the beta (D-12) | — | "Ready means verified" sweep on the web app and every build that exists | Gate decided |
| **22 Feb** | Final secrets in production for what is live | Desk rota for beta Thu–Sat | Switch-off drill: flip each workaround flag off and on in staging | M6 beta-ready (28 Feb) |
| **1 Mar** | **Closed beta opens** | Booking desk staffed Thu–Sat | — | M7 |

Store submissions by 15 March (M8) need Apple and Google accounts by about mid-February; if Apple is late, the beta runs on the web app for iPhone users and the store date moves (D-9).

---

## 5. Decisions for Nilay (recommended answers)

| # | Decision | Options | Recommended |
| --- | --- | --- | --- |
| D-1 | Real WhatsApp number before verification (W2) | Try it in December / wait for verification | **Try it the week of 7 Dec** with the people SIM. If Meta refuses, stay on the test number and the desk phone |
| D-2 | Desk phone on the WhatsApp Business app (W4) | Yes, on a fourth SIM / use one of the three planned SIMs / no | **Yes, fourth SIM**, used by a person only. Keep the people, venue and Plan-group SIMs off the Business app |
| D-3 | "Share to Plansy" (I1, F1, T1): store link, facts and our own summary; no captions or images | Approve / change | **Approve** |
| D-4 | Curator watch list read by hand on the real Plansy Instagram account (I3, F3) | Yes, person only, no tools / no | **Yes, person only.** No extensions, scripts or copying |
| D-5 | Development-mode Business Discovery (I4) | Build and screencast only / also as a low-volume alpha feed / no | **Build and screencast only.** Feeding production from an unreviewed app risks the Meta app the WhatsApp numbers sit beside |
| D-6 | Map and Google links without a key (G1, G2) | Approve / wait for the Google key | **Approve**; add place IDs to the links after the 10 Jan decision |
| D-7 | Ask without Brave (B1–B3) | Create the Brave key on 3 Jan / stay hub-plus-desk until beta | **Create it on 3 Jan** with the $5 credit; the desk fallback stays either way |
| D-8 | Model key | Create on 14 Dec with $30 cap / free tiers only / self-host only | **Create on 14 Dec, $30 cap**; free tiers for evals on made-up data only; self-host as fallback |
| D-9 | iPhone alpha and beta without Apple | Web app (home screen) / wait for TestFlight | **Web app**; start the D-U-N-S request this week so TestFlight can follow |
| D-10 | Android alpha | Sideloaded APK from Expo's free build / wait for Play | **APK** for the alpha; Play internal testing when the account exists |
| D-11 | Builds in this report (G1, G2, I1 link field, W3, M5, S1 push, S2, flags) | Build now as small follow-ups / wait | **Your call.** Each is small; none needs an account except S2 (Expo) |
| D-12 | 14 Feb gate: which workarounds the beta keeps | Hold the gate / decide now | **Hold the gate**: decide per integration on 14 Feb with what has landed |

**Already decided and unchanged:** no unofficial WhatsApp tools (#36); no logged-out or logged-in reading of Instagram, Facebook or TikTok by a program (`plan/10` options C–E off; place-data report decision 7); Google key or vendor, never both (#24, #35); no venue payments (#37); no money held (MVP).

---

## 6. What is still unknown

- Whether an unverified portfolio can register a real number and send templates on the Cloud API (D-1): the docs suggest yes but do not say it [V for the caps only].
- Whether a number on the WhatsApp Business app can use "coexistence" for our own business without a Solution Partner, and whether it is available in Kenya.
- Meta's real verification and App Review times for Jenga Labs; whether the first App Review is rejected.
- TikTok's review time; whether TikTok's oEmbed stays key-less after the announced deprecation.
- Whether Google Play's tester-period rule applies to organisation accounts; Apple's enrolment review time after the D-U-N-S.
- Each model host's and free tier's data-use rules.
- How many desk hours the workarounds really take (measure in the first two alpha weeks).

---

## Sources (seen 30 Nov 2026)

- Meta WhatsApp: [Business phone numbers (cap of two for new portfolios, 20 after verification)](https://developers.facebook.com/documentation/business-messaging/whatsapp/business-phone-numbers/phone-numbers.md) [V]; [Messaging limits (250 for new portfolios; three routes to 2,000)](https://developers.facebook.com/docs/whatsapp/messaging-limits) [V]; [Onboarding WhatsApp Business app users, "coexistence"](https://developers.facebook.com/docs/whatsapp/embedded-signup/custom-flows/onboarding-business-app-users) [V]; [Cloud API get started](https://developers.facebook.com/docs/whatsapp/cloud-api/get-started) [V]; `services/whatsapp/GO-LIVE.md` (test number, 5 recipients).
- Meta App Review and features: [App Review (role users need no review)](https://developers.facebook.com/docs/app-review) [V]; [Instagram Business Discovery](https://developers.facebook.com/docs/instagram-platform/instagram-graph-api/reference/ig-user/business_discovery) [V]; [Meta oEmbed Read](https://developers.facebook.com/docs/features-reference/meta-oembed-read) [V].
- Meta timing reports [3P]: [verification 32 business days, Oct 2026](https://communityforums.atmeta.com/questions-and-discussions-26/business-verification-in-review-for-32-business-days-the-bug-tool-sent-me-here-180620); [stuck since 3 Nov 2026](https://communityforums.atmeta.com/questions-and-discussions-26/business-verification-stuck-in-review-since-nov-3-2026-portfolio-2583791165020835-182337); [verification blocking App Review](https://communityforums.atmeta.com/questions-and-discussions-26/business-verification-in-review-10-days-blocking-app-review-submission-177498); [App Review 20 days, Jul 2026](https://bundle.social/blog/meta-app-review-20-days).
- TikTok: [Embed videos (oEmbed, deprecation note)](https://developers.tiktok.com/doc/embed-videos/) [P]; [Sandbox](https://developers.tiktok.com/doc/add-a-sandbox) [P].
- Google: [Maps URLs, no key](https://developers.google.com/maps/documentation/urls/get-started) [V]; [Play testing requirement for new personal accounts](https://support.google.com/googleplay/android-developer/answer/14151465) [V].
- OpenFreeMap: [openfreemap.org](https://openfreemap.org/) [P].
- Brave: [Search API plans](https://brave.com/search/api/) [V].
- Models: [OpenRouter limits](https://openrouter.ai/docs/api/reference/limits) [V]; [Cloudflare Workers AI pricing](https://developers.cloudflare.com/workers-ai/platform/pricing/) [V]; `plan/03` section 1a.
- Apple and Expo: [Apple D-U-N-S](https://developer.apple.com/help/account/membership/D-U-N-S/) [V]; [Expo set up your environment (Expo Go on iOS needs the Apple Developer Program)](https://docs.expo.dev/get-started/set-up-your-environment/) [V]; [Expo push FAQ (no push in Expo Go from SDK 53)](https://docs.expo.dev/push-notifications/faq/) [P].
- Safaricom: [Daraja portal](https://developer.safaricom.co.ke/) [V; go-live rules not on the page].
- TripAdvisor: [Content API FAQ](https://tripadvisor-content-api.readme.io/reference/faq) [P, via the place-data report].
- Repo: `CLAUDE.md`, `DECISIONS.md` #22, #24, #33, #35, #36, #37; `knowledge/research/2026-11-30-free-sustainable-place-data.md`; `plan/10-cheap-discovery-plan.md` sections 4, 5, 7, 9, 11, 13; `plan/00-BUILD-PLAN.md`; `services/whatsapp/GO-LIVE.md`; `docs/product/audits/2026-11-30-group-flow-and-whatsapp-group-mode.md`; `origin/oracle/tonightly-discovery-live:services/discovery/README.md` (dbe2a00).
