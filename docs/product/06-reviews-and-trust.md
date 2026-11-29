# 06. Reviews and trust

Reviews are the long-term asset. The 2020 team said reviewing was boring, hard ("users have to introspect") and that people did not trust what they read. Their answer was an easier review format, social reactions and a credibility system. We keep that and add voice, AI help and verified visits.

## Principles

1. **Reviewing takes 20 seconds**, or more only if you want.
2. **Ads never change reviews.** No payment hides, moves, edits or removes a review. Venue terms say so. (2020 Yelp critique.)
3. **We never write a review for you.** The AI tidies your words; the opinion and the stars are yours.
4. **Verified beats anonymous.** A review backed by a real visit counts more.
5. **No cash for reviews.** Perks and status only (the 2020 per-review pay idea is dropped).

## Review types

| Type | What the user does | Fields | Priority |
| --- | --- | --- | --- |
| Quick (G1) | Overall slider, tap tags, optional one line. Prepared prompts instead of an empty box: "What did you have?", "Would you go back with friends?" | Overall (1–5, half steps), tags, short text | MVP |
| Multi-criteria (G2) | Four sliders under the overall one, collapsed by default, one screen with the quick review (the 2020 note: collapse two pages into one scroll). | By venue type (below) | MVP |
| Voice (G4) | Hold to talk, up to 60 seconds, in English, Swahili, Sheng or a mix. The AI writes a draft, suggests stars per criterion and tags. The user edits and posts. | Draft text, suggested scores, tags; audio deleted after the draft is posted (kept 7 days if not) | MVP |
| Photo (G5) | Add photos first; the AI suggests dish names and tags. | Photos, dish tags | MVP |
| Long templates (G6) | Pick a layout: Date night, Full tasting, Night out, Event recap, Family lunch, or custom (the 2020 "how do we make it customisable?"). Sections with headings and photo slots. | Sections, photos | V1 |
| Event review | For events: Performance, Crowd, Venue, Value. | Same fields | MVP |

### Criteria by venue type
| Venue type | Criteria |
| --- | --- |
| Restaurant, café | Food, Service, Vibe, Value |
| Bar, lounge, club | Drinks, Service, Vibe, Value |
| Event | Performance, Crowd, Venue, Value |
| Optional for all | Authenticity (from 2020) |

The 2020 "spatial rating" is shown as a small four-point shape on the review card, next to the overall number.

### Tags
- Start with the 2020 vocabulary (`RESPIA_ADMIN_Tags_feature`), grouped: time of day, company, taste, portion, vibe and music, style, meal type, service, "(city) food".
- Add for 2026 Nairobi: Live band, DJ, Rooftop, Garden, Nyama choma, Sports on TV, Karaoke, Kid-friendly, Good for groups, Parking, Secure, Well-lit, Women-friendly, Card accepted, M-Pesa accepted, Halal, Vegetarian-friendly, Jain options, Loud, Quiet, Pet-friendly.
- Custom tags allowed; a new tag joins the shared list after 10 different users use it and a moderator approves.
- Tags on the place page are built from tag picks plus keywords found in review text (AI, C6).

## Verification (G8)

| Level | How | Badge | Weight in quality score |
| --- | --- | --- | --- |
| V0 Unverified | None | none | 1× |
| V1 Location | The phone was at the venue (location check with consent) during opening hours in the last 7 days. | "Visited" | 2× |
| V2 Booking | A Tonightly booking or ticket at this venue was confirmed and not cancelled. | "Booked with Tonightly" | 3× |
| V3 Receipt | An M-Pesa message or card receipt matched to the venue (V1). | "Verified receipt" | 3× |

### M-Pesa and receipt match (V1)
- The venue registers its Till or Paybill number in the venue portal (K2), proved by a small test payment or by Safaricom documents.
- The user chooses to verify: they share the M-Pesa confirmation message (paste or share to the app) or photograph a printed receipt.
- The app reads only: the transaction code, the merchant name or till, the date and time, and the amount. It checks the merchant matches the venue and the date fits.
- We store a hash of the transaction code (to stop reuse), the match result and the date. We do **not** store the amount, the phone number or the message text.
- Android may let the app read SMS only with special permission; we do **not** ask for SMS access. The user shares the message themselves.
- Bill split payments through Tonightly (E6) verify automatically.

## Fake review defence (G12)

| Layer | What it does |
| --- | --- |
| Identity | Phone verification; one account per phone; device checks. |
| Trust score (A11) | Account age, verified visits, review history, reports, and how often others find the user's reviews helpful. Low-trust reviews still show (no hidden "unrecommended" section, as 2020 criticised Yelp for) but weigh less in scores. |
| Patterns | Bursts of reviews for one place; many reviews from one device, network or small cluster; reviews from people with no location history near the venue; text near-duplicates; reviews from accounts linked to the venue's staff or owners. |
| Conflicts of interest | Venue owners and staff (from claims and staff accounts) cannot review their own venue or close competitors within 1 km. |
| Incentives | Venues may ask for reviews but may not offer anything in return for a review or a rating level. Breaking this rule removes the reviews and can remove the claimed badge. |
| Rate limits | Max 5 reviews a day per user; max 1 review per venue per 30 days (updates allowed). |
| AI check | Flags text that looks generated in bulk, copied or off-topic, for human review. It does not delete on its own. |
| Transparency | Each place page shows "How ratings work", and counts by verification level. |

When we remove a review for fraud, the place page shows "We removed X reviews for breaking our rules" for 90 days (no names).

## Reactions and comments

### Reactions (G9)
- To everyone: **Yummy**, **Helpful**, **Thanks to you, I found this**.
- Mutual follows only: **I want to go**, **Happy you went**, **Love your writing** (from the 2020 business record).
- Reactions feed the author's trust and the bubble relay (`05`).

### Comments (G10)
- A comment is a public conversation between the commenter and the review's author. **Only the author can reply** to a comment (2020 rule).
- Others can view and react to comments with up or down votes (2020 wireframe notes).
- Comments can be turned off by the author.
- One venue reply per review (below), separate from comments.

## Venue replies (G11)
- The claimed venue can post one public reply per review and edit it within 48 hours.
- The AI can draft a reply; the venue must edit or approve.
- Rules: no personal data about the guest, no threats, no offers in exchange for changing the review. A venue may invite the guest to a private message to sort out a problem.
- A reviewer may update the review after a reply; the update is dated.

## Moderation (G13)

| What | Who decides | Time target |
| --- | --- | --- |
| Hate, threats, sexual content, illegal content, personal data (phone numbers, health details of others), doxxing | AI flags, human removes. Clear cases (phone numbers) can be hidden automatically pending review. | Hidden within 1 hour of a flag; reviewed within 24 hours |
| Fake or incentivised reviews | Human, with pattern evidence | 72 hours |
| Off-topic, spam | AI flags, human decides | 48 hours |
| Venue disputes ("this review is false") | Human; we never remove a review just because the venue disagrees. We may ask the reviewer for proof of visit. | 7 days |
| Defamation claims or legal notices | Founder and legal adviser | As the law requires |

- Every removal tells the author why and offers one appeal.
- Moderation decisions are logged (M1).
- Reviews may include food safety or harassment reports. These are kept, marked "safety report" and checked quickly; serious ones (assault, poisoning) get a direct follow-up from the team.

## Credential mark and other badges

| Badge | For | Rule |
| --- | --- | --- |
| Claimed (C12) | Venues | Venue verified its ownership. |
| Info Verified, the 2020 credential mark (C13) | Venues | Full menu with dish names, allergens per dish, optionally calories; hours confirmed in the last 30 days. Lost if data goes stale. |
| Night Safe (C14) | Venues | Public checklist met, confirmed by the venue and not contradicted by user safety reports in the last 90 days. |
| Trusted Taster (A12) | Users | Trust score above a threshold, at least 10 verified reviews. Replaces the 2020 "Respian" badge. |
| Local (A12) | Users | Reviewed 5 independent local places. |
| First to review (A12) | Users | First verified review of a place. |

None of these badges can be bought.

## Display rules

- The place page shows **separate** rating rows: Friends (if any), Tonightly (with count and share verified), and third-party ratings as the data plan allows (`08`), each with its source. We never mix them into one invented number.
- Ratings with fewer than 5 Tonightly reviews show "New on Tonightly" instead of a number, with the reviews listed.
- The 2020 whiteboard asked "Rating looks bad but is it really?" So each rating shows its count and spread on tap.
