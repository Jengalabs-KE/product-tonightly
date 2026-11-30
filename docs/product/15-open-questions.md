# 15. Open questions for the founder

Each question has options and a recommendation. Decisions already made on 29 Nov 2026 are listed at the end for the record.

## Top 5 (decide first)

### Q1. Kenyan legal review before public launch
- Options: (a) launch the closed beta now and get a one-off legal review of the final design before public launch; (b) launch publicly without review; (c) full legal retainer now.
- **Recommendation: (a).** A short review of `08`, `12`, `16` and `17` (Google and Meta terms, Computer Misuse Act, Copyright Act, DPA, CBK payments, WhatsApp policy) costs little next to the risk. Register with the ODPC before public launch.

### Q2. Run the Google Places API and vendor Google data together?
- Options: (a) both: vendor bulk data stored, Google live on tap for display; (b) vendor data only, with free "Open in Google Maps" links (cheapest, about $150 a month at 10,000 users); (c) Google API only, no vendor data (the lawful base alone).
- Risk: holding a Google Maps Platform account while storing vendor-scraped Google content could get our API key suspended.
- **Recommendation: (b) at MVP**, keeping (c)-style A sources as the base, and decide on adding the live Google API once a lawyer has read Google's current terms. If the founder wants live Google review summaries at launch, (a) with the risk written down.

### Q3. Vendor review text in Kenya at public launch
- Options: (a) on: show up to 5 excerpts per place from vendor data; (b) off: show only rating, count and date range, plus a link to Google Maps; (c) on in closed beta, off at public launch.
- **Recommendation: (c).** Ratings and counts give most of the value; review text carries the copyright and takedown risk. Our own reviews replace it over 12 months.

### Q4. How much human checking to pay for at launch
- Options: (a) two verifiers, or one full-time curator plus part-time sales (about 45 hours a week of checking and outreach at launch, rising to about 60 by month 6, `16`); (b) founder and one part-timer; (c) auto-publish more (threshold 0.8) and check less.
- **Recommendation: (a).** Wrong listings kill the "always fresh" promise faster than missing ones. Keep the 0.9 auto-publish threshold for the first 3 months.

### Q5. Launch scope beyond food, drinks, nightlife and events
- Options: (a) launch with partner hotels (brunch, day passes, staycations) and a curated business feed, as the venues research recommends; (b) launch with the four core categories only; (c) launch with all 10 categories.
- **Recommendation: (a).** Business events are the easiest to verify and the best B2B revenue; partner hotels give weekend content and affiliate income. Getaways and venue self-serve at months 3–6.

## Other decisions

### Q6. Venue pricing for the V1 dashboard
- Options: KES 1,500 / 2,500 / 5,000 a month for Pro; or a per-booking fee only; or free until 6 months of bookings.
- **Recommendation (aligned with `docs/business/06`):** Pro at KES 2,500 a month, a KES 100 fee per seated booking on the free plan, 3% on deposits; ask the first 50 WhatsApp-booking venues in Jun 2027 and offer Pro at the founding price in Jul 2027 (V1). Final pricing in `docs/business/`.

### Q7. Instagram-only events: automated or human-assisted?
- Options: (a) scheduled logged-out vendor collection of 300–500 curated accounts (founder's risk); (b) human team reads public posts and types facts with a credit link; (c) only consented sources (claimed accounts, Business Discovery API, forwarded posters).
- **Recommendation:** (c) always, plus (a) for the curated list (the founder has accepted the risk), with (b) as the fallback when a vendor breaks. Keep scraping infrastructure separate from our official Meta app and WhatsApp number.

### Q8. Booking.com and other affiliate programmes
- Options: apply now; wait for traffic.
- **Recommendation:** apply now to Booking.com (via its affiliate network), GetYourGuide and Viator, and ask Quicket, Mookh, Ticketsasa and Hustlesasa for referral deals; ask for rates in writing. Do not plan revenue on affiliates in the first 6 months.

### Q9. Phone-only sign-in or also email?
- **Recommendation:** phone number with a one-time code, plus Google and Apple. Email later. Phone numbers are needed for WhatsApp reminders and web guests anyway.

### Q10. Suggestion limit numbers
- 2020 left the number open ("5–10 restaurants" total in one place, "limited" per person in another).
- **Recommendation:** 3 per person up to 4 people, 2 for 5–8, 1 for 9+, pool cap 12, organiser can raise to 5 (`04`). Tune after the beta.

### Q11. Anonymous or open voting by default
- **Recommendation:** anonymous by default (the 2020 fairness idea), with a switch per plan.

### Q12. Bill split at MVP
- Options: (a) calculator plus "pay the organiser" from each person's own M-Pesa; (b) STK Push to partner venues' tills through a licensed partner from day one.
- **Recommendation: (a)** at MVP, (b) in V1 after the payments partner and lawyer check. Never hold customer money without a licence.

### Q13. AI voice calls to venues
- **Recommendation:** V1 pilot only, with human backup, after a check of Kenyan rules on automated calls and recording. WhatsApp first.

### Q14. The 2020 preference-bubble contradiction
- The 2020 note says reviews "are not exposed to people sharing the same preference", which conflicts with the rest of the note.
- **Recommendation:** treat it as a typo; reviews are relayed through people with shared taste (`05`).

### Q15. Who can see a user's visits
- Options: friends only (default), public, nobody.
- **Recommendation:** friends only by default, shown only after the visit, never live.

### Q16. Concierge picks in group plans
- **Recommendation:** on by default, up to 3, organiser can turn off. Watch the win rate; if it goes above 50%, reduce to 2 so members keep suggesting.

### Q17. Repo rule on Google data (resolved 29 Nov 2026)
- Hard rule 1 in the repo's rules file now records the vendor decision and its limits (`08`): paid vendor at the founder's risk, logged-out public pages, lawful sources, no bypass scrapers, no logged-in collection, 24-hour takedowns. Nothing left to decide.

### Q18. First partner conversations
- **Recommendation:** EatOut (partner or acquirer; Eat App reservations), Quicket (Ticketmaster-owned, new in Kenya), Bolt (ride home; already works with Mookh), and 20–30 hotels. Start in month one.

### Q19. Second city
- **Recommendation:** decide at the month-10 gate (Oct 2027, `docs/business/01`, section 11) based on retention in Nairobi; the business plan prepares Mombasa (tourism, hotels) for Dec 2027; Kampala (similar nightlife, Quicket present) is the alternative.

### Q20. Paid user tiers
- The business plan (`docs/business/06`) sets Free, Plus (KES 299 a month) and Plus Group (KES 799 a month) from 2028, with a priced waitlist test in early 2028. Free users get 40 concierge turns and 5 live finder searches a day at beta (founder decision #18); Plus and Plus Group get more, plus priority booking and crew perks (`03`, section R).
- **Recommendation:** none at launch, as planned; open decision OD-4: rename the "Crew" tier, because "crew" is the brand word for any friend group (`brand/BRAND.md`).

## Decisions already made (29 Nov 2026)

| # | Decision |
| --- | --- |
| D-A | Name: Tonightly (working name; trademark and domain checks owed). |
| D-B | Two core promises: always-fresh hub and ask-anything finder (`01`, `16`, `17`). |
| D-C | Bulk-fill places and Google reviews from a paid third-party vendor, at the founder's own risk, swappable, with review text switchable per market; lawful base alongside (`08`). Apify first (about $75 for 10,000 venues with 20 reviews each; about $15 a month refresh). |
| D-D | Discovery agents use Google Maps data only through the paid vendor (D-C), read Instagram and Facebook public pages logged out (through a vendor), and read venue sites, event pages and ticketing sites politely (robots.txt respected); the founder accepts the risk; we never build our own scraper that bypasses bot protection, never log in, never read private groups (`16`). |
| D-E | No ticket selling at first; link out, with affiliate links where available. |
| D-F | MVP has no venue app: WhatsApp booking replies plus a light venue page; the full dashboard is V1/V2 and is the paid subscription (`10`). |
| D-G | Discovery and finder cover food, drinks, nightlife, events, hospitality, business, family, culture, wellness and getaways; a whole-app taxonomy (`03`, section P). |
| D-H | Everything collected feeds the feeds, trains our models, lands in our own warehouse and drives retention actions (`18`). |
