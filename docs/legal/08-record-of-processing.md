# 08. Record of processing

> **Draft, not legal advice; for review by a Kenyan advocate.** Version 0.5, 23 Dec 2026 (P33 added, **DRAFT for the advocate**); version 0.4, 8 Dec 2026 (controller, contact email and AI model providers filled in); version 0.3, 30 Nov 2026 (P16 widened and P31, P32 added for decision 36; marked **DRAFT for the advocate**). Retention comes from `plan/02-data-model.md`; [A] marks periods the advocate should confirm. Providers are by type with candidates (README A5).

This is our record of every processing activity: what data, about whom, why, on what legal basis, who receives it, where it goes and how long we keep it. The ODPC registration form asks for most of this (`17`). The DPO keeps it current; any new feature that touches personal data adds or changes a row before it ships.

**Controller:** Nucleus Cloud Limited (trading as Jenga Labs), [address], company number PVT-AJUX26XK. Contact: support@nucleus.business. **DPO:** [name or firm], support@nucleus.business. **ODPC certificate:** [number, expiry].

## 1. Processing activities

| # | Activity | People | Data | Purpose | Legal basis (Act s.30) | Recipients | Transfers | Kept for | DPIA |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| P1 | Accounts and sign-in | Users | Phone, name, photo, sign-in codes, "I'm under 18" (only if they say so), Google or Apple ID | Run accounts; leave 18+ and 21+ places out for people who said they are under 18 | Contract | Database host; SMS provider; Apple, Google sign-in | Host region; SMS provider (Kenya) | Until deletion, done within 14 days | — |
| P2 | Waitlist | Prospective users | Phone or email (encrypted), area, persona, referral | Tell them when we open | Consent (C-WL) | Database host | Host region | 90 days after public launch unless converted | — |
| P3 | Plans and crews | Users, guests by link | Plans, availability, votes, pitches, chat, RSVPs | Run group plans | Contract | Other plan members; database host; AI model provider (plan suggestions) | Host; model provider | Plans and chat 12 months after the date; party answers and RSVPs 90 days after | — |
| P4 | Private plan answers | Users | Budget cap, "not tonight" items, start area (rounded to ~500 m) | Fair group choice without showing others | Contract | No other user; database host; Huddle engine runs in our API | Host | 30 days after the plan date | DPIA 1 |
| P5 | Allergies, diet, faith | Users | Allergens, diet, faith-based food rules (**sensitive**) | Filter places and flag dishes | **Explicit consent** (C-SEN); s.44–46 | No venue, no other user; database host; model provider only as filter flags, not raw | Host; model provider | With the account; withdrawal clears at once | DPIA 1 (part) |
| P6 | Location while using | Users | Device location (not stored as points); area; verified-visit result | Near me, travel fairness, verify visits | Consent (C-LOC) | Maps or routing provider (coordinates, no identity) | Routing provider if outside Kenya | Points not stored; visits 24 months then counts | **DPIA 1** |
| P7 | Live location for one night | User, trusted contact | Live position until a set time | Safety | Consent each time (C-LIVE) | The chosen contact | Host | Not kept after sharing ends | **DPIA 1** |
| P8 | Contact matching | Users; their contacts (non-users) | Hashed phone numbers; matches only | Find friends | Consent (C-CON) | None outside us | Host | Matches with the account; unmatched hashes discarded at once | **DPIA 2** |
| P9 | Reviews (Takes), photos, reactions | Users; people in photos | Text, stars, tags, photos, verification evidence | Share views; rankings | Contract; user's choice to post | Public, friends or private as chosen; venue may reply | Host; storage provider | Until the author deletes, or account deleted (or kept as "former user") | — |
| P10 | Voice notes | Users | Audio up to 60 s, transcript, draft | Turn speech into a review or Ask | Consent (C-MIC) | Speech or model provider | Provider region | Audio deleted on post, or after 7 days | **DPIA 5** |
| P11 | Asks to Tilly and live web search | Users | Ask text, structured query, results | Answer requests | Contract | Model provider; search API (query words only); page reader | Providers' regions | Ask text **90 days**; run records 12 months; no raw text in warehouse | **DPIA 4** |
| P12 | Personalisation | Users | Opens, saves, votes, bookings, taste profile | Personal feed and suggestions | Consent (C-PER) | Database host; warehouse | Host | Taste profile current; daily snapshots 12 months | DPIA 4 (recommendation part) |
| P13 | Bookings | Users; guests named on a booking; venue staff | Venue, time, party size, booking name, note, venue reply, approval tap | Request and track bookings | Contract | The venue (separate controller); Meta (WhatsApp) | Meta | Details 24 months; message text 90 days; audit rows 7 years [A] | DPIA 6 (part) |
| P14 | User approvals and agent audit | Users | Every tap that allows a booking, change, payment or venue message; agent action log with hashes | Prove no action without a tap; security | Legal duty; legitimate interest | None outside us | Host | **7 years** [A]. After your account is deleted, a record of what you approved keeps only that you approved it, for what and when: our nightly clean-up removes the name and notes you typed, once the approval is used or has run out. Your account's random ID stays in the record. | DPIA 6 |
| P15 | Bill split and payments | Users; payees | Amounts, shares, status, partner reference, **hashed** M-Pesa receipt code; never PIN or card | Split bills; deposits (V1) | Contract; legal duty (financial records) | Payment partner or Safaricom Daraja on the venue's account (V1) | Partner | Square ups 24 months; payment records **7 years** [A, confirm] | **DPIA 6** |
| P16 | WhatsApp service | Users; venues | Number, message bodies, forwarded posters | Plans, reminders, bookings by WhatsApp | Contract; consent for reminders (C-WAR) | Meta Platforms (WhatsApp Business Platform) | Meta (outside Kenya) | Bodies 30 days; rows 12 months; contacts 12 months after last contact | DPIA 7 (part) |
| P17 | Notifications | Users | Push token, notification content | Plan updates | Consent (C-NOT) | Apple, Google push services | US | 90 days, then counts | — |
| P18 | Marketing | Users who opted in | Contact, channel | News and offers | Consent (C-MKT); s.37 | Messaging provider | Provider region | Until withdrawn | — |
| P19 | Venue claims and staff | Venue owners and staff | Name, role, phone, email, verification evidence, terms version | Claim listings, run venue tools | Contract | Database host | Host | Claims 7 years after end [A]; staff while active | — |
| P20 | Venue messaging opt-ins | Venue staff | WhatsApp number, opt-in method and evidence, opt-out | Prove consent for booking messages | Consent of the business; proof | None outside us | Host | 7 years after opt-out [A] | — |
| P21 | Discovery of places and events | Promoters, performers, venue contacts (business data only) | Business names, stage names, business contacts, source URLs; **no faces, no personal numbers, no comments** | Keep the hub fresh | Legitimate interest [advocate to confirm] | Page readers, search APIs, model provider (extraction) | Providers' regions | Candidates 7 days (held) or 12 months; events kept | **DPIA 3** |
| P22 | Vendor place and review data | Reviewers (stripped), venues | Ratings, counts; short excerpts in the closed beta only; reviewer identity **stripped on import** | Fill the map; fresh ratings | Legitimate interest [founder's risk; advocate to confirm] | Data vendor (Apify-type, DataForSEO) | Vendor region | Excerpt text off and deleted at public launch in Kenya (decision 4); ratings and counts until purged with the source | **DPIA 3** |
| P23 | Submissions and posters | Promoters, users who forward posters | Submitter contact, poster image, extracted fields | List events | Consent (C-POS) for reuse; contract | Model provider (extraction) | Provider | Poster deleted 30 days after decision unless reuse agreed | DPIA 3 (part) |
| P24 | Moderation and reports | Users; reported people, including guests with no account (P33) | Reports, decisions, appeals; the reported words of a guest | Keep the community safe | Legitimate interest; legal duty | Authorities where required | — | 3 years | — |
| P25 | Takedowns and opt-outs | Requesters | Name, contact, request, action | Prove we acted | Legal duty; legitimate interest | Advocate where needed | — | Takedowns 7 years; opt-outs forever | — |
| P26 | Data-rights requests | Users | Request type, status, dates | Meet rights under the Act | Legal duty | — | — | 3 years [A] | — |
| P27 | Product analytics and warehouse | Users (pseudonymous) | Events with pseudonymous ID; area-level only | Improve the product; metrics | Legitimate interest; personalisation consent for profile use | None outside us (README A8) | Host | Raw events 30 days, warehouse 24 months, then totals; pseudonym keys deleted with the account | — |
| P28 | Security and fraud | Users, visitors | IP, device, logs, failed payment flags | Keep the service safe | Legitimate interest | Hosting and security providers | Host | Logs [90 days]; devices 90 days after last seen | — |
| P29 | Support | Users, venues | Messages, attachments | Help people | Contract; legitimate interest | Support tool provider | Provider | [24 months] | — |
| P30 | Consent records | Users | Consent ID, version, answer, time, surface | Prove consent (s.32) | Legal duty | — | — | 7 years [A] | — |
| P31 | **WhatsApp planning chats with Tilly (free mode)** [DRAFT for the advocate] | Organisers and friends who write to the people number, many with no account; people they name ("Brian is coming") | Number (hashed for matching, vault for sending), WhatsApp name, message bodies, RSVP, vote, ideas, private plan answers said in the chat (budget, "not tonight", may include diet or faith) | Run one plan end to end in 1:1 chats: who's in, time, ideas, vote, booking tap, reminders, square up | **Consent (C-WAC)**, given after the person writes first; reminders C-WAR; booking on the organiser's tap (contract) | Meta (carrier and processor); AI model provider (message text, no phone numbers); other plan members see results, never private answers | Meta and model provider (outside Kenya) | Bodies 30 days; private answers 30 days after the plan date; plan record 12 months; consent proof 7 years [A] | **DPIA 7** |
| P32 | **WhatsApp Plan groups (paid mode, V1)** [DRAFT for the advocate] | Members of a Plansy-made group (max 8), each after their own yes; non-users they name | Number and WhatsApp name of each member; group ID; **only** messages addressed to Tilly (prefix "Tilly"/"Plansy", reply to Tilly, short answer within 30 minutes of Tilly's question); votes, RSVPs, ideas; a count of dropped messages | Run one plan inside a group Plansy created for it | **Consent (C-WAG)** from each member, before the invite link; hand-run test: C-WAG-T | Other members (WhatsApp shows numbers to the group); Meta; AI model provider (kept messages only, no phone numbers) | Meta and model provider (outside Kenya) | Unaddressed messages **not stored** (dropped in memory, count only); kept messages 30 days; plan record 12 months; group deleted 48 hours after the night; consent proof 7 years [A] | **DPIA 7** |
| P33 | **Suggestions typed from a plan link** [DRAFT for the advocate] | People with no account who open an "I decide" link; anyone they name | Up to 140 characters of their own words; the first name they gave, or "Guest" (P3). Once reported: a copy of the words, the reason, the times, and the ids of the plan and the guest | Show one suggestion to the organiser, who alone decides; act on reports | Legitimate interest [A] (notice N-GW, `07`) | The plan's organiser; the writer; database host. A reported copy: our safety desk only. **Never** other people on the plan, a venue, WhatsApp or an AI model | Host | 30 days after the plan date, or sooner: when the writer deletes it or all their data, the guest is removed, the plan is deleted, or its organiser changes or goes. Each plan also keeps how many texts were typed and, for up to a day, when people joined by the link, with nothing about who, so its limits hold (`plan_guest_counts`). A reported copy: 3 years from the report, with the report (P24), even after those deletions. Its words go when staff close a report made for a phone number or private details, or when staff take them out; the reason, times, ids and decision stay | — |

## 2. Processors and the contract each needs

| Type | Candidate (not chosen) | Data | Contract needed | Transfer safeguard |
| --- | --- | --- | --- | --- |
| Database and hosting | Managed Postgres provider (region not chosen) | All app data | Data processing agreement (DPA) with 48-hour breach notice | ODPC standard contractual clauses (controller to processor) or adequacy; record the region |
| Edge web host | Free edge host | Web requests, logs | DPA | Same |
| AI model provider | Groq, Inc. (USA), then Cerebras Systems Inc. (USA), then Google LLC (Gemini API, USA), tried in that order (Plan 19 rows 1.10 to 1.11, free tiers, staging first). On 8 Dec 2026 none receives data: no model key is set. | The question and plan details (area, time, budget, group size); never phone number, contacts or precise location (Plan 19 row 1.14); asked first with consent `c-ai-1`. Free tiers: each provider's own terms apply (may keep prompts; Google's free tier may use them to improve its services) | DPA with **no training on our data**, retention limits, 48-hour breach notice (also required by the draft AI guidance note, `00` G1) | Same |
| Speech-to-text | [Not chosen]. Voice Ask is switched off in this version; no provider receives audio | Voice audio | Same; audio deleted after transcription | Same |
| Web search API | Brave (default), Serper (switch) | Query words only, no identity | Terms of service; check retention of queries | Same, if any personal data is sent (aim: none) |
| Page reader | Firecrawl or Jina | Public URLs | Terms of service | No personal data sent |
| Place and review data vendor | Apify (first), DataForSEO, Outscraper free tier for tests | Vendor sends us data; we send area and search terms | Vendor terms; purchase record kept in company files | Inbound; record source |
| Social collection vendor | Apify-type | Curated business accounts list | Vendor terms | Same |
| WhatsApp | Meta Platforms (Cloud API) | Numbers, message bodies; for Plan groups (P32), every group message reaches our webhook before the filter drops it | Meta's WhatsApp Business terms and data processing terms. [DRAFT for the advocate] Plan groups use a **third number** used only for groups (decision 36, B-8). Meta's role (processor for our messages, own controller for WhatsApp itself) to be confirmed by the advocate (README question 19) | Meta's safeguards; record |
| SMS | Kenyan SMS provider with sender ID | Phone, code | DPA | In Kenya (no transfer) if so |
| Maps and routing | Native map SDKs, open tiles, self-hosted routing; paid routes API for shortlists | Coordinates without identity | Terms | Record if outside Kenya |
| Push | Apple, Google | Push token, message | Platform terms | Record |
| Payment partner (V1) | Licensed partner, e.g. Pesapal or Flutterwave, or Daraja on the venue's account | Payment details | Partner agreement; PCI DSS; DPA | Record |
| Email and support | [tool] | Messages | DPA | Record |

## 3. Cross-border transfer log (to fill once providers are chosen)

| Provider | Country or region | Data | Safeguard | Date signed | ODPC notified? |
| --- | --- | --- | --- | --- | --- |
| [ ] | [ ] | [ ] | [SCCs / adequacy / consent] | [ ] | [yes/no; advocate to say if needed, `00` T2] |

## 4. Rules the data-rights endpoints must meet (for B37 part 2, after B09)

| Right | Endpoint (planned) | Must do | Deadline |
| --- | --- | --- | --- |
| Access | `export` | All rows about the user across P1–P32 that are not about other people, in JSON and a readable summary | 7 days (aim: minutes) |
| Portability to another recipient | request route | Same export, sent to the recipient the user names | 30 days (reg. 11) |
| Correction | `correct` | Self-serve edits; request route for anything not editable | 14 days |
| Deletion | `delete`, plus the web page `/delete-account` on the Plansy website (Google Play) and email | Soft delete and sign-out at once; hard delete by the nightly job within 14 days; keep only rows listed as exceptions (P13 audit, P14, P15, P24, P25, P26, P30); remove from warehouse (`dim_user`, pseudonym key); revoke Apple and Google sign-in tokens | 14 days (reg. 12; `00` K5a) |
| Restriction | request route | Flag the rows; pause that processing while a correction or objection is checked | At once |
| Withdraw consent | `withdraw` | Writes a withdrawal row; stops the processing at once; clears dependent data (C-SEN clears the field; C-PER deletes the taste profile within 24 h; C-CON deletes matches) | At once |
| Object | via `withdraw` (personalisation, marketing) and a request route | — | At once |

Each request writes a `data_requests` row with a due date. A weekly report lists overdue requests.

## 5. Change log

| Date | Change | By |
| --- | --- | --- |
| 29 Nov 2026 | First draft from `plan/02` | B37 |
| 30 Nov 2026 | Deletion 14 days; portability and restriction rows; web deletion route; P22 excerpts beta-only | B37 review |
| 30 Nov 2026 | P16 points to DPIA 7; new P31 (1:1 WhatsApp planning chats with Tilly) and P32 (Plansy Plan groups); WhatsApp processor row notes the third number and Meta's role. DRAFT for the advocate | WG3 (decision 36) |
| 23 Dec 2026 | New P33 (suggestions typed from a plan link) and P24 names it. DRAFT for the advocate | idecide-suggest |
| 23 Dec 2026 | P33: staff can take the words out of a reported copy | idecide-phone |
