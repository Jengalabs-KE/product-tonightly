# Decisions waiting for Nilay

One list, each with the recommended answer. Reply "all defaults" or name the ones you want changed. Updated 30 Nov 2026.

## Blocking work now

| # | Decision | Recommended | From |
| --- | --- | --- | --- |
| 1 | Add `private.plan_topic_member` (checks you are in a Plan before showing its live vote totals) to B25's list of functions signed-in users may call. CI on `main` is red until this is settled, and B21 (admin) waits on it. | Yes | B25 rights test vs B09 |
| 2 | Start B12 (mobile shell, sign-in, onboarding) in a cloud session. The mobile screens (B13 to B17) wait on it. | Yes | plan/05 |
| 3 | Set the B04 row in TRACKER.md to Merged (an agent's edit was blocked). | Yes | tracker |

## Product rules

| # | Decision | Recommended | From |
| --- | --- | --- | --- |
| 4 | Vote totals in small Plans: in a Plan of two, totals give away the other vote. | Show totals only from three voters or after the lock | B18 |
| 5 | Phone sign-in runs in our API (our limits, phone numbers out of the auth tables) instead of the Supabase SMS hook. | Keep it in the API | B09 |
| 6 | Signed-out visitors and 18+ places. | Show with an "18+" flag | B25 |
| 7 | All-ages events at 18+ venues. | Venue's limit wins (safe) | B25 |
| 8 | Right Now with unknown opening hours. | Show after known-open places, flagged | B25 |
| 9 | Search meaning model (free local vs paid). | Decide at the bake-off; nothing bought | B25 |
| 10 | Unknown allergen data: a place can still win a Huddle, flagged with -0.1. | Exclude when a member has a severe allergy; flag otherwise | B03 review |
| 11 | Push limits: 1 a day, 5 a week for alerts and ideas; Plan updates keep "no more than 3 a day unless your plan is tonight". | Keep | B24 Q1 |
| 12 | Alerts, new-place alerts and WhatsApp stay off until consent v2 wording names them. | Approve the v2 wordings (B37 drafts them) | B24 Q2 |
| 13 | A venue's reply that needs your answer (declined, other time) always buzzes, past caps and quiet hours. | Yes, with the consent v2 carve-out | B24 Q3 |
| 14 | Thursday ideas on WhatsApp. | Push only (WhatsApp marketing risks the number that does bookings) | B24 Q4 |
| 15 | Times: day-before reminder 18:00, leave-now 45 min before, review nudge 10:00, alerts 11:00 (all changeable in app_config). | Keep | B24 Q5 |
| 16 | Deals need the separate marketing consent; other alerts only the notification consent. | Keep | B24 Q6 |
| 17 | Fourth Huddle vote "Love" (brand has In / Maybe / Pass). | Keep three in the app; store four for later | review OD-2, plan |
| 18 | Free live-Ask limit: 5 a day (product doc) or 10 a month (business doc). | 5 a day at beta, review cost after 4 weeks | plan decision 10 |
| 19 | Rename the paid user tier "Crew" (clashes with the friend-group word). | Rename to "Tonightly Plus Group" or similar | review OD-4 |
| 20 | Promoted placements start month 5 or V2. | V2 (product doc); re-run the model | review OD-1 |

| 30 | "1 Take per venue per 30 days": per place and per event separately (as built), or does a Take on an event at a venue count against the venue? | Separately (as built): an event is a different experience | B30 |
| 31 | After an upheld appeal on an automatic phone-number hide, does editing the number out bring the Take back? | Keep hidden (a person ruled); the author can post a new Take | B30 |
| 32 | B22: automatic first claim of a venue page by the listed phone number, and "can't make it" acting at once from WhatsApp. | Both yes | B22 |

## Business and set-up (your accounts and money)

| # | Decision | Recommended | From |
| --- | --- | --- | --- |
| 21 | Confirm dates: closed beta Mon 1 Mar 2027, public Nairobi launch Fri 2 Apr 2027; Square up is a calculator at launch, deep search in V1. | Confirm | plan 00 |
| 22 | Which company owns the accounts (Meta, Apple, Google, M-Pesa). Needed by 4 Dec for Meta verification. | Your call | plan 07 |
| 23 | Start Meta business verification and WhatsApp templates this week (checklist in `services/whatsapp`, from B22). | Yes | B22 |
| 24 | Hosting: managed database from 8 Feb, about $35–55 a month. | Yes | plan 08 |
| 25 | Place data: buy the vendor pull (about $75 for 10,000 Nairobi venues) by 18 Jan; no Google Maps key; review text on in beta, off at public launch. | Yes | plan, research |
| 26 | Kenyan advocate review of `docs/legal/` (13 questions) and ODPC registration before public launch. | Yes, book by mid-January | B37 |
| 27 | Trademark search and domain for "Tonightly". | Yes, before any public page | brand/NAME.md |
| 28 | GitHub branch protection on `main`. | Yes (require CI) | B34 |
| 29 | Staff two-factor sign-in set-up with the auth provider (admin console). | Yes, before beta | B21 |
