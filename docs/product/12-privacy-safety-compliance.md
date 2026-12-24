# 12. Privacy, safety and compliance

This is a product checklist, not legal advice. A Kenyan data-protection lawyer must review it before public launch, and again before each new country. Facts about the law are from the 2026 research notes (`knowledge/research/`) and general knowledge of the Kenya Data Protection Act 2019; dated where they matter.

## 1. Kenya Data Protection Act 2019 (DPA)

Regulator: the Office of the Data Protection Commissioner (ODPC). It is active: thousands of complaints handled, fines and compensation orders issued (184 compensation orders reported by Jan 2026; fines include publishing photographs without consent).

### Registration and roles
- Register Plansy with the ODPC as a **data controller** (and processor where we process for venues) before launch. Check thresholds and fees with the lawyer.
- Appoint a **data protection officer** (can be part-time or outsourced at first).
- Keep a record of processing: what data, why, legal basis, who sees it, how long, where stored.
- **Data protection impact assessments** before launch for: location features, contact matching, the discovery agents and vendor data (`16`, `08`), the finder's live search, voice notes, and payments.

### Consent and legal basis
| Data | Legal basis | When we ask | Can refuse? |
| --- | --- | --- | --- |
| Phone number, name | Contract (to run the account) | Sign-up | Use as guest instead |
| Location (while using) | Consent | First tap on Near me, Right Now, travel fairness or verified visit | Yes; app works with a typed area |
| Live location sharing (safe ride) | Consent, per night | When the user taps Share | Yes |
| Contacts | Consent | First time the user taps "Invite from contacts" | Yes; invite by link |
| Microphone (voice notes) | Consent | First voice note | Yes; type instead |
| Notifications | Consent (OS prompt) | When the user creates or joins a plan | Yes |
| Allergies, diet, faith | Explicit consent (faith and health can be sensitive data) | Onboarding, with a plain note: "Used only to filter places; never shown to others or venues" | Yes |
| Taste and behaviour for personalisation | Consent at sign-up, with a switch in settings | Sign-up | Yes; feeds use city popularity |
| Marketing messages | Consent, separate | Settings | Yes |

Rules: never bundle consents into the terms; ask at the moment of use; allow withdrawal at any time in Settings; record every consent with time and version.

### Contacts
- Contacts belong to people who never agreed. We **hash phone numbers on the device**, match them against hashed numbers of existing users, and keep only the matches. Unmatched hashes are discarded at once.
- We never message a contact on the user's behalf unless the user picks them and taps Send.

### Data subject rights
In Settings → Privacy: **download my data**, **correct**, **delete my account**, **withdraw consent**, **object to personalisation**. Deletion removes the account, reviews (or anonymises them if the user chooses to keep them public as "former user"), plans and warehouse rows within 14 days, as reg. 12 of the Data Protection (General) Regulations 2021 requires (aggregates stay; backups expire on their own schedule, see docs/legal). A deleted person's part of a shared bill stays for the others: the amount and whether it was paid, with no name or ID. We answer requests within the legal time limit (check with the lawyer; plan for 7–14 days).

**A person who joined a plan by its link, with no account,** sees what we keep about them for that plan and deletes it at `/p/<code>/my-data`, at once and at any stage of the plan. The proof is the guest session their browser got when they joined; the link alone never opens or deletes anyone's data. Their name, answers, votes, times, needs, suggestions, photos and part of a bill go, also from the bill message in the plan chat. The plan goes on: a decided plan stays decided, counts drop, and nobody is told who deleted. A name the organiser typed stays on the organiser's list, without anything said under it. Its part of a bill stays too, under the name the organiser typed: anyone with the link can take that name, and must not be able to clear what is owed on it.

### Breaches
- Notify the ODPC within 72 hours of becoming aware of a breach that risks people's rights, and affected users without delay where the risk is high.
- Breach plan, owner and contacts written before launch.

### Cross-border transfers
- Cloud servers are likely outside Kenya. The DPA requires safeguards (adequacy, contracts, or consent). Choose providers with data processing agreements; record transfers; consider hosting sensitive data in-region if required.

### Third-party personal data in discovery
- The discovery agents and vendor data can contain people's names, faces and phone numbers (promoters, reviewers, guests in photos). We **do not collect or keep personal data we do not need**: business contact details only, no faces, no reviewer identities from vendors (`08`), no comments.
- Takedowns and deletion requests within 24 hours (`16`).

### Data minimisation and retention
| Data | Kept for |
| --- | --- |
| Voice notes | Deleted when the review is posted; 7 days if not posted |
| Raw finder request text | 90 days |
| Exact location points | Not stored; area level only in analytics; verified-visit checks keep only the result |
| Plan chat | 12 months after the plan, then deleted unless saved as a memory |
| A suggestion typed from a plan link, no account (`plan/25`) | 30 days after the plan date, or until the writer deletes it. Seen by the organiser and the writer only. A reported one: a copy for the safety desk, 3 years; its words go sooner if they hold a phone number or private details. DRAFT for the advocate |
| Party guest lists | 90 days after the party unless saved as a crew |
| Booking details shared with venues | Venue must delete after 90 days unless the guest opts in |
| Raw app events | 24 months, then aggregated |
| M-Pesa receipt verification | Only a hash of the transaction code and the match result |

## 2. GDPR and other markets (later)

Before launching in the EU or UK: lawful basis per purpose, a DPO, records, DPIAs, EU representative, cookie consent on the web, standard contractual clauses for transfers, the right to object to profiling, and children's data rules. **Turn off vendor review text** and treat discovery as "partner feeds only" in Europe (database right and contract risk, `16`). Similar checklists are needed for the UK GDPR, California (CCPA/CPRA), Nigeria (NDPA) and South Africa (POPIA).

## 3. Scraping, vendor data and platform terms (founder's risk)

The founder has decided to buy Google Maps data from a paid third-party vendor and to read public social pages logged out, alongside lawful sources, and **accepts the risk himself**. We never build our own scraper that bypasses bot protection and never collect logged in (`08`, `16`). Stated plainly:

| Risk | Summary | Our limits |
| --- | --- | --- |
| Google terms | Vendor data comes from scraping Google Maps, which Google's terms forbid; Google sued SerpApi (Dec 2025; parts dismissed in 2026; may refile). Holding a Google Maps Platform account at the same time risks API key suspension. | See `08`; kill switch per source; facts preferred; review text switch per market. |
| Review text copyright | Reviewers own their text. | Excerpts only, or off; no reviewer identities. |
| Meta terms (Instagram, Facebook) | Automated collection is forbidden by Meta's terms; a 2024 US ruling (Meta v. Bright Data) went the scraper's way for logged-out public data, but it is not binding in Kenya. | Logged-out only; curated business accounts only; no fake accounts; separate infrastructure from our official Meta app and WhatsApp number. |
| Ticketing and venue sites | Terms often forbid scraping; contract claims possible. | robots.txt and "no bots" respected; facts and links; partnerships offered. |
| Computer Misuse and Cybercrimes Act 2018 | Unauthorised access is an offence. | Never log in, never bypass captchas, blocks or rate limits. |
| Copyright in posters and photos | Owned by their creators. | Link, do not re-host, unless supplied by the promoter or venue. |
| App store removal | A complaint can pull the app. | Clean takedown process, contact listed, no copied images. |

The founder's written and dated risk acceptance goes in the company files. A lawyer reviews `08` and `16` before public launch.

## 4. WhatsApp Business rules

- Meta's WhatsApp Business Solution Terms (effective 15 Jan 2026) bar general-purpose AI assistants. Our number is a **narrow service** for plans, votes, reminders, bookings and forwarded posters (`17`). Off-topic requests are refused.
- Users start conversations; reminders use utility templates; marketing messages only with separate consent.
- Venues are messaged only after they opt in (`07`, `10`).
- We never read private groups, Communities, Status or Channels without an official route.
- Written confirmation of the use case from Meta or our Business Solution Provider before launch.

## 5. AI voice calls (V1)

- The agent always says it is an AI assistant calling for a guest.
- No recording without the legal basis and a notice; check Kenyan rules on call recording and automated calls first.
- Calls only to businesses, during opening hours, max 2 per booking.

## 6. Safety features

| Feature | What it does | Priority |
| --- | --- | --- |
| Share my plan (E4) | Share the plan and, optionally, live location with a trusted contact for the night; ends automatically at a set time. | MVP |
| Safe ride home (E5) | Ride deep link (Bolt, Uber, Little), "share trip" reminder, and a "home safe?" check that tells the group. If someone does not confirm, one more check, then their trusted contact is told (if set). | MVP |
| Emergency help (L5) | One tap to call emergency services (999 / 112 in Kenya) and send the location to the trusted contact. | V1 |
| Night Safe mark (C14) | Venues that meet a public safety checklist. | V1 |
| Safety tags and reports (B12) | Lighting, security, parking, women-friendly; safety reports in reviews are checked quickly. | MVP |
| Block and report (L4) | Users, reviews, parties, events, and what guests type on a plan link. | MVP |
| Private parties hidden (`09`) | Addresses only after RSVP; never in discovery. | MVP |
| Location privacy | No public check-ins with exact times by default; friends see "went to X" only after the visit, if the user shares. | MVP |

## 7. Age, nightlife and alcohol

- Plansy is for anyone from age 13. Under 18, with a parent's or guardian's permission. The terms and the privacy notice say so; no pop-up does (decision 60).
- Nobody is asked their age: not at sign-up, when joining, as a guest, on WhatsApp or inside a plan. A missing answer never blocks a vote, a pick or a booking.
- 18+ and 21+ places and events carry a plain label: "18+, bring ID" or "21+, bring ID". It is information. The stricter limit of the event and its venue counts.
- Someone who told us they are under 18 ("I'm under 18" in their settings, or a date of birth they gave) is not offered or given 18+ and 21+ places. A group plan leaves such a place out while they are in it.
- Alcohol advertising follows the Alcoholic Drinks Control Act 2010 and county rules (no targeting minors, required warnings); check with the lawyer before any alcohol deals or promotions.
- ID checks at the door remain the venue's legal duty; we say so.
- Food, activities, outdoors and family places come first. Bars and clubs are one kind of place among many: not on the first screen, and not suggested unless the person or the group asks for them. We show and send no offers on alcohol, and our own words and pictures carry no drinking (founder, 23 Dec 2026). The rule is in `packages/ranking/src/engine/nightlife.ts`; the store answers and the screens behind them are in `27-store-age-rating.md`.
- App store age rating: aim for 12+ or 13+, earned by the content. Every store question is answered truthfully; if the stores calculate higher, that rating stands.
- **Open, before launch:** the lawyer checks under-18 use (Kenya Data Protection Act s.33, a parent's consent for a child's data, and the data commissioner's children guidance note of Nov 2025), and showing places that serve alcohol.

## 8. Content moderation

Rules and timings are in `06` (reviews) and `16` (listings). In short:
- Clear community rules in plain English and Swahili.
- AI flags, humans decide removals (except auto-hiding phone numbers and clear spam until checked).
- Notice to the author, one appeal.
- Hate speech, threats, sexual content involving minors (reported to authorities at once), doxxing, and incitement are removed.
- Transparency note every 6 months: removals by reason.
- Defamation: we follow legal notices with the lawyer; we do not remove true negative reviews because a venue complains.

## 9. Payments rules

| Rule | Detail |
| --- | --- |
| User's tap and PIN | Every payment is confirmed by the payer: M-Pesa STK Push needs their PIN; cards need their confirmation (3-D Secure where required). No agent pays. |
| We do not hold money | Payments go directly to the venue's own till or paybill, or to the host, through a **licensed payment partner** (for example Pesapal or Flutterwave as merchant of record) or Safaricom Daraja on the venue's account. Holding or moving other people's money may need a Central Bank of Kenya payment service provider licence; we avoid it until the lawyer advises. |
| MVP bill split | A calculator and "pay the organiser" instructions; each person pays from their own M-Pesa. STK Push to partner venues in V1. |
| Clear fees | Any fee (ours, the partner's, M-Pesa's) is shown before the tap. |
| Refunds | Deposit and chip-in refund rules shown before paying; refunds go back the same way. |
| Receipts | Every payment has a receipt in the app. |
| Card data | Never touches our servers; handled by the partner (PCI DSS). |
| Tax | eTIMS (KRA) duties for our own invoices to venues; check whether booking fees need VAT. |
| Fraud | Limits on new accounts; flags for many failed payments. |
| Affiliate links | Disclosed to users ("We may earn a fee if you buy through this link"); never change ranking. |

## 10. Consumer protection and transparency

- Promoted content always labelled; affiliate links disclosed.
- "How ratings work" and "How we decide" (group scoring) explained in plain words.
- Listings show source and last checked date; we say when data is unconfirmed.
- Terms and privacy notice in plain English (and Swahili in V1).
- The Kenya Consumer Protection Act 2012 and the Competition Act (unfair practices) apply to promotions and claims; marketing must not say "every event" or "finds anything" as an absolute promise.

## 11. Accessibility

Screen reader labels, colour contrast, dynamic text sizes, captions on video, and an accessibility filter for venues (B11).
