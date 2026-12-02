# Founder decisions (made 30 Nov 2026)

Nilay walked through these on 30 Nov 2026. Where he answered, his answer is recorded ("Nilay"). For the rest he said: "do all recommended decisions for now" ("Recommended, accepted"). Any of them can be changed later; say so here and in TRACKER.md.

| # | Decision | Answer | Source |
| --- | --- | --- | --- |
| 1 | Add `private.plan_topic_member` to B25's list of functions signed-in users may call | Yes, add it | Nilay |
| 2 | Company that owns the Meta, Apple, Google Play and M-Pesa accounts | **Jenga Labs** | Nilay |
| 3 | Dates: closed beta Mon 1 Mar 2027, public Nairobi launch Fri 2 Apr 2027; Square up a calculator at launch; deep social search in V1 | Confirmed | Nilay |
| 4 | Vote totals in small Plans | **Keep live totals, and say plainly that small Plans are not anonymous** (in the app and the privacy notice) | Nilay |
| 5 | Phone sign-in runs in our API, not the Supabase SMS hook | Keep it in our API | Nilay |
| 6 | Signed-out visitors and 18+ places | Show with an "18+" flag | Nilay |
| 7 | All-ages events at 18+ venues | Venue's limit wins | Nilay |
| 8 | Right Now with unknown opening hours | Show after known-open places, flagged | Nilay |
| 9 | Search meaning model | Decide at the comparison test; free local model until then; nothing bought | Recommended, accepted |
| 10 | Unknown allergen data in a Huddle | **Keep as built: allowed to win, flagged, -0.1 penalty** (even with a severe allergy) | Nilay |
| 11 | Push limits: alerts and ideas 1 a day, 5 a week; Plan updates up to 3 a day unless the Plan is tonight | Keep | Nilay |
| 12 | Alerts, new-place alerts and WhatsApp wait for consent v2 wording | Approve v2 wording (advocate reviews it with the pack) | Nilay |
| 13 | Venue replies that need your answer (declined, other time) | **Respect quiet hours and the daily cap** (do not always buzz) | Nilay |
| 14 | Thursday plan ideas on WhatsApp | **Yes, WhatsApp too** for people who opted in (marketing template; risk to the booking number accepted; use a separate number or category if Meta allows) | Nilay |
| 15 | Times: day-before 18:00, leave-now 45 min before, review nudge 10:00, alerts 11:00 | Keep | Nilay |
| 16 | Deals need the separate marketing consent; other alerts the notification consent | Keep | Nilay |
| 17 | Huddle votes | Three in the app (In / Maybe / Pass); database keeps room for Love. **Back in force (Nilay, 30 Nov: "just keep maybe for now and implement it, we can see if we need to drop it later"; "keep it as a provision"): In / Maybe / Pass; dropping Maybe is a provision to revisit with pilot data** | Nilay |
| 18 | Free live Ask searches | 5 a day at beta; review cost after 4 weeks | Nilay |
| 19 | Paid user tier named "Crew" | Rename to **Plus Group** | Nilay |
| 20 | Promoted placements | Start in V2 (Dec 2027); re-run the financial model | Nilay |
| 21 | Advocate review of `docs/legal/` and ODPC registration | Yes, book by mid-January | Recommended, accepted |
| 22 | Meta business verification and WhatsApp templates | Start this week under Jenga Labs (`services/whatsapp/GO-LIVE.md`) | Recommended, accepted |
| 23 | Managed database hosting from 8 Feb (about $35–55 a month) | Approved; founder buys it | Recommended, accepted |
| 24 | (Changed by #35: only if the 10 Jan coverage test shows the free path falls short) Data vendor pull for Nairobi (about $75 once, $15 a month) by 18 Jan; no Google Maps key; review text on in beta, off at public launch | Approved; founder buys it | Recommended, accepted |
| 25 | Trademark search and domain for "Plansy" | Yes, before any public page | Recommended, accepted |
| 26 | GitHub branch protection on `main` (require CI) | Yes | Recommended, accepted |
| 27 | Staff two-factor sign-in for the admin console | Yes, before beta | Recommended, accepted |
| 28 | One Take per place per 30 days: an event at a venue counts separately | Separately | Recommended, accepted |
| 29 | Take hidden for a phone number, appeal upheld: editing does not bring it back | Stays hidden; author can post a new Take | Recommended, accepted |
| 30 | Venue claims its page by replying from its listed number; "can't make it" on WhatsApp acts at once | Both yes | Recommended, accepted |
| 31 | Location and contacts consent: asked in onboarding or at first use | At first use, each on its own screen (as `docs/legal/07` says) | Recommended, accepted |
| 32 | Mobile tabs | Build plan's tabs: Tonight, Explore, Plan, Activity, Me (Seen under Me) | Recommended, accepted; **labels changed by #41 on 2 Dec**: Today · Explore · Plans · Activity · Me |
| 33 | Models for Tilly and every AI job | **Open-source (open-weight) models by default for every tier, cheaply hosted or self-hosted**; a paid closed model only where tests show open ones fail a hard rule (for example reading venue booking replies), and only with Nilay's yes. The app stays free for users at launch. Nilay, 30 Nov: "the ai agent , should be cheape and open source not an expensive model, we need to make the app free firs tos i t has to be cheap for us" | Nilay |
| 34 | Brand v2 primary colour | **Cobalt blue** (#2457F5 light, #93B2FF dark), accent Jacaranda #9B3CD9, cool greys (`brand/v2/`, 0fd3992). Nilay, 30 Nov: "i dont like the orange do a nice blue tech blue", then on the sheet: "the color is good" | Nilay |
| 35 | Place, review and popularity data: free first, one engine (**direction only: research first, no build until Nilay decides on the report**; Nilay: "Not a s a build request but as something to researc into and how we build it for hte app so its sustainable and not going to cost us") | **Free lawful sources are the default** (plan/10 section 7: Google place IDs free and the live rating on tap within the free allowance; Overture, OpenStreetMap, Foursquare OS, venue sites, ticketing, public calendars, official social APIs, venue claims, Takes). **One discovery engine** covers every public source it lawfully can and keeps refreshing place facts, reviews and ratings (by source, labelled) and popularity (B46 buzz). Our own crawler at the founder's risk only in plan/10 section 11 option B style (logged out, honest rate and user agent, stops at a block or login wall). The paid vendor (#24) is bought only if the 10 Jan coverage test shows the free path falls short. Nothing that gets around bot protection is built (rule 1). Nilay, 30 Nov: "we need to find free optio s and a way to alwasy get the data form them, maybe building our webscraper at our own risk"; "the engine has to look at all platforms and also update it will upldate places, reveiws, poulartisy etc" | Nilay |
| 36 | Group flow and WhatsApp modes (B48 audit, `docs/product/audits/2026-11-30-group-flow-and-whatsapp-group-mode.md`, decisions B-1 to B-15) | **All recommended answers accepted**: Simple mode default; "Let Tilly pick"; no unofficial WhatsApp tools; free Tilly in 1:1 WhatsApp chats for the beta with caps; paid Plan groups tested by hand first, built in V1 only if the test passes, the badge comes and the advocate agrees; apply for the badge after business verification; third number for Plan groups; plan/10 s8 lifted only for consented Plansy-made groups; Plan groups in Plus Group (4 a month) plus a KES 99 pass; act only on addressed messages, delete 48 h after; no-badge fallback; Plus Group not brought forward yet; WhatsApp budget redone for 1 Oct 2026 pricing; 8 privacy questions to the advocate. Nilay, 30 Nov: "Accept all" | Nilay |
| 37 | Venue payments | **None for now.** No venue fees, tiers, deal or deposit fees in the business plan or projections; venue tiers parked as "later, if ever". Income is consumer-side only (affiliates and link-outs, Plus and Plus Group, promoted placements from V2). Matches GD-0. Nilay, 30 Nov: "so currently as i said for the venue we wont include the paying part because that will be very diffcult to manage and hasnt worked in kenya ddo forget about that for now." | Nilay |
| 38 | Group loop plan (`plan/12-group-loop-build-out.md`, GD-0 to GD-18) | **All answered**: GD-0 pilot user side only; GD-0a booking agent acts for the customer; GD-1 to GD-4, GD-5 as reworded, GD-7 to GD-18 accepted as recommended; GD-6 venue fee deferred (see #37). GD-16 timings accepted; its drop of the Maybe button is **reversed for now**: the open vote stays In / Maybe / Pass (#17), with dropping Maybe kept as a provision. GD-18: the desk calls top venues first during place-facts calls; for the rest the organiser sends from their own WhatsApp. Nilay, 30 Nov: "Accept all three" (GD-16 to GD-18) | Nilay |
| 39 | Launch hold (30 Nov) and `plan/13` N-1 to N-23 (sprint decision D5, agency-plan `plans/SPRINT-PLAN-2026-12-02.md`) | **Hold lifted on 2 Dec 2026** for this week's sprint lanes (P1 to P12, 2 to 8 Dec); **N-1 to N-23 all taken as recommended** | Nilay |
| 40 | Running costs while Plansy is not live (2–8 Dec sprint) | **Nothing paid**: no paid hosting, databases, keys or vendors. Staging (P2, B34b) uses free tiers only (free static hosting for the web app, a free Postgres tier) or runs locally or on the free jenga-cloud server; if nothing free fits, stop at a local staging and tell Nilay. No open-model host key, no paid places-vendor runs, no paid map or API keys; discovery runs stay inside free limits. Android test build (P8) by a free route (local build or free tier); no paid store accounts this week. Every merge is checked against this. Nilay, 2 Dec: "for Plansy right now we don't want to take on hosting costs and everything, we want it to be low cost as it's not live." | Nilay |
| 41 | Prototype v2 look (P4, `design/prototype-v2/`, preview https://claude.ai/artifact/P2vNSPnETGF3QNkzfi5YTu) | **Approved** on 2 Dec. It is the reference for the UI-1 kit (P5). Tabs: **Today · Explore · Plans · Activity · Me** (Nilay, 2 Dec: "Today · Plans mix"), which changes #32's labels; the five places stay as #32. Nilay, 2 Dec: "Yes, approved" | Nilay |
| 42 | Where the feed lives | **On Today.** Under the live plan: Tonight near you, Trending in Nairobi (buzz labels, `19`), This weekend, From your friends (Takes as full cards, then visits, saves and who's going), New this week, Collections. "See all" on friends opens Seen. Explore's pulled-up list has Nearby, Trending and Collections. Tapping a buzz label opens "Why it's buzzing" with each source and its count. Tabs unchanged (#41). Nilay, 2 Dec: "where is the feed", then "Feed on Today" | Nilay |
| 43 | How the app should feel | **Rewarding and alive, built to bring people back:** a gamified feed (crew streaks, Stamps, monthly challenges, crew leaderboard, reactions with bursts, the 5pm "Tonight's drop", live counts, "new from friends"), smooth motion and haptics on every key moment. Guardrails kept: push caps (#11), quiet hours (#13), buzz and counts only from real data (no fake scarcity), no money mechanics, privacy settings respected, nothing paid (#40). Spec: `design/prototype-v2/MOTION-AND-PLAY.md`; live motion board `motion.html`. Nilay, 2 Dec: "it has to be like an addicting feed, to get users hooked ... gamified, smooth animation, dopamine hits everywhere" | Nilay |

## Founder to-do (accounts and money; nothing is bought for him)

1. Meta business portfolio and verification under Jenga Labs, this week.
2. Apple and Google developer accounts under Jenga Labs.
3. Book a Kenyan advocate for the legal pack (by mid-January).
4. Trademark search and domain for Plansy.
5. Turn on branch protection for `main` on GitHub.
6. Later: managed database (8 Feb), data vendor pull (by 18 Jan), model and search keys for Tilly.
