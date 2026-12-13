# 03. Venue terms

> **Draft, not legal advice; for review by a Kenyan advocate.** Version 0.2, 8 Dec 2026 (operator and contact email filled in). Placeholders in [square brackets]. Source: `docs/product/10-venue-side.md`.

These are the terms a venue accepts when it claims its listing (K0). The claim screen shows the three short promises first, then a link to the full terms. Acceptance is stored with the terms version (`venue_claims.terms_version`).

---

## Plansy venue terms

**Last updated:** [date]. **Version:** [VT-1].

These terms are between **Nucleus Cloud Limited**, a private limited company registered in Kenya (company number PVT-AJUX26XK), trading as Jenga Labs ("Plansy") and the business that claims a listing ("you", "the venue").

### The three promises (shown on the claim screen)

1. **Ads and payments never change reviews.** Paying Plansy, buying promoted spots or taking bookings through us never changes your reviews, ratings, place in group votes, Trending or collections. We do not remove true negative reviews because a venue asks.
2. **No paying for reviews.** You must not pay, reward or pressure anyone to review you, or to change or remove a review, and you must not review yourself or a competitor.
3. **Your listing must be true.** Hours, prices, menus, allergens and photos you add must be accurate and yours to share.

### 1. Claiming your listing

- You confirm you run the venue or are authorised by the person who does. We check by a code sent to the listed number, a link from your website, or documents.
- You can add staff. You are responsible for what they do.
- Claiming is free. Paid tools (Pro, Premium) have their own price list and are optional.

### 2. Your listing

- Your edits publish at once and are logged. We may correct listings that are wrong, misleading or unsafe, and tell you.
- **Allergens and diet:** only you can mark a dish's allergens or diet. Keep them current. Plansy shows them as "from the venue". You remain responsible for what you serve and for telling guests.
- You give Plansy a non-exclusive, royalty-free licence to show and adapt (crop, resize, shorten) what you upload, inside Plansy and in shared links, while your listing is active.
- **Photos.** Add only photos you own or have the right to share. If a person can be recognised in a photo (staff or guests), you confirm they agreed to it being posted; never a recognisable child. Each of your photos shows the credit "Photo: [venue name]". You can remove your photos at any time. Anyone who asks us to take down a photo (for example, a person in it) is answered within 24 hours (`05`). We use images from your website only with your agreement. When you unclaim, your photos are deleted unless you ask us to keep them. **(From P2 step 2.4; not live yet: today there is no venue photo route, only the web mock, and the credit line is not shown. Do not publish this line until it is built.)**
- Listings also include facts from other sources (open data, public pages, data we buy, user reports). Each shows its source. You can ask us to correct them (`05` takedown policy).
- Unclaimed listings stay on Plansy. Claiming lets you correct them; it does not let you hide true information or reviews.

### 3. Reviews

- You may reply to reviews publicly, once per review, politely, without sharing the guest's personal details.
- You may report a review that breaks the community rules. Our moderators decide. We do not remove a review because it is negative.
- Ratings from other services shown on your page are labelled with their source and never blended into the Plansy rating.
- **Money never changes reviews.** No plan, fee, promoted spot, deal or gift changes which reviews show, their order, their score or whether they are removed. A review is removed only if it breaks the community rules or after a valid legal notice (`05`). Offering a deal, a free meal or anything else in return for a review, a rating level, or a change or removal of a review breaks promise 2.

### 4. Booking requests by WhatsApp (the opt-in)

The claim flow asks: **"May Plansy send booking requests to this WhatsApp number?"** with Yes and No.

- **If you say yes**, Plansy's booking assistant may send booking requests from guests to that number: date, time, party size, name for the booking and any note. You reply yes, no or another time. We record when and how you agreed.
- We only message you about bookings for guests, and service messages about your listing. No marketing unless you agree separately.
- **Every request is started by a guest's tap.** Plansy never sends a request on its own.
- You can stop at any time: reply **STOP**, or switch it off in your venue page. We stop within 24 hours. We keep the record of your opt-in and opt-out for [7 years] as proof [advocate to confirm].
- A booking is confirmed only when you confirm it. Please reply within [15 minutes] during opening hours; slow replies make your venue less likely to be suggested.
- If you cannot honour a confirmed booking, tell the guest through Plansy as soon as you can.
- Booking messages run on the official WhatsApp Business Platform.

### 5. Guests' personal data

- For each booking you receive only what you need: the name for the booking, party size, time, any note the guest adds, and, if the guest allows, a contact number.
- You are a **separate data controller** for the guest data you receive, under the Kenya Data Protection Act 2019. You must keep it secure, use it **only for that booking**, and **delete it after 90 days** unless the guest has opted in to your own list.
- You must not add guests to marketing lists without their consent.
- Tell us within 48 hours if guest data you got from Plansy is lost or leaked.

### 6. Promoted placement (V2)

- Promoted spots are clearly labelled "Promoted". They appear only in feed slots, never in reviews, ratings, group scoring, Trending or collections.
- Prices are fixed per slot or per tap; no bidding. Price list: [link].
- Promotions for alcohol must follow the Alcoholic Drinks Control Act 2010 and county rules, include required warnings, and are shown only to users who have declared they are 18 or over.

### 7. Deposits and fees

- From V1: Plansy charges KES [100] per seated booking from Plansy (free until [date]). Pro and Premium are monthly. Fees are invoiced through KRA eTIMS.
- Deposits from guests go to your own till or paybill, or through [licensed payment partner]. **Plansy does not hold guests' money.**
- Your refund rules are shown to guests before they pay. Where you are at fault (closed, overbooked), the guest gets a full refund.

### 8. What you must not do

- Pretend to be another venue, or claim a venue you do not run.
- Post false information, fake offers, or prices that are not honoured.
- Message guests you met through Plansy for marketing without their consent.
- Copy Plansy data, reviews or user lists.

### 9. Ending

- You can unclaim your listing at any time. The listing stays, with facts from other sources.
- We may suspend your claim or tools if you break these terms, with notice and a chance to fix it unless the breach is serious.

### 10. General

- Our responsibility to you is limited to the fees you paid us in the last 12 months, where the law allows.
- Kenyan law applies. Disputes go first to support@nucleus.business, then the courts of Kenya.

---

## Notes for the advocate (not part of the terms)

- Section 4 opt-in evidence: `venue_messaging_optins` stores method (`claim_flow`, `inbound_message`, `recorded_call`) and evidence. Is a recorded phone call enough? Retention 7 years is [A].
- Section 5: is the venue a separate controller (our view) or our processor? This decides whether we need a processing contract with each venue.
- Section 6: alcohol advertising rules (README question 9).
- Meta's WhatsApp Business Solution Terms (effective 15 Jan 2026) bar general-purpose AI assistants on WhatsApp; our use is a narrow booking service (`docs/product/12` s.4).
