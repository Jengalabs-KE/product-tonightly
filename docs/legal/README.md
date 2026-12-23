# Plansy legal and privacy pack (B37 drafts)

> **Draft, not legal advice; for review by a Kenyan advocate.** Version 0.4, 8 Dec 2026 (company, contact email and AI model providers filled in; see "Filled on 8 Dec 2026"). Version 0.3, 30 Nov 2026 (WG3 drafts for decision 36 added; review pass and first draft 29–30 Nov 2026).

This folder holds the drafts the advocate and the Office of the Data Protection Commissioner (ODPC) need. The aim: send it to a Kenyan advocate by **18 Jan 2027**, get one fixed-fee review (decision 19), and register with the ODPC before public launch (file by 15 Mar 2027, decision 20).

Kenya's Data Protection Act 2019 comes first. A short note covers the EU and UK GDPR for later markets.

## Filled on 8 Dec 2026

The founder gave the company details and the contact address on 8 Dec 2026, for the App Store and Google Play review.

**Filled in:**

- Operator, data controller and seller: **Nucleus Cloud Limited**, a private limited company registered in Kenya, company number **PVT-AJUX26XK**, trading as Jenga Labs (https://www.nucleus.business). In `01`, `02`, `03`, `08`, `16`.
- One contact address for users, privacy, legal, takedowns and venues: **support@nucleus.business**. It replaces every `privacy@`, `legal@`, `support@`, `takedown@` and `venues@[domain]`.
- AI model providers (`01` s.4, s.5, s.7; `08` s.2): **Groq, Inc.**, **Cerebras Systems Inc.** and **Google LLC (Gemini API)**, all in the USA, tried in that order. Today none receives any data: no model key is set and Tilly answers from prepared answers. They receive the question and plan details (area, time, budget, group size), never the phone number, contacts or precise location. The app asks first (consent wording `c-ai-1`). Each provider handles what it receives under its own terms (free tiers may keep it; Google's free tier may use it to improve its services), so Plansy sends no name, phone number or contacts and asks people not to type personal details.
- Voice Ask is switched off in this version, so no speech-to-text provider receives audio.
- The web deletion page is `/delete-account` on the Plansy website.

**Still open (left in square brackets):**

- Registered office address.
- Data protection officer (name or firm) and phone.
- ODPC registration certificate number and expiry.
- Hosting provider and server region.
- SMS provider.
- Speech-to-text provider (for when voice Ask comes back).
- How long backups last ([35] days is a working figure).
- The Plansy web domain (the name is still being cleared). Docs say "the Plansy website"; the site uses relative links.
- AI providers' terms: the free tiers may keep prompts, and Google's free Gemini API tier may use them to improve its services. The notice says so and does not promise "no training". A paid tier or a provider contract with no training is open for the founder and the advocate (Plan 19 row 1.14: no personal data goes into any prompt).
- The `c-ai-1` consent wording is to be added to `07` (by the build session).
- The WhatsApp number and postal address for notices.

## What is in the pack

| File | What it is | Who reads it |
| --- | --- | --- |
| `00-kenyan-rules-register.md` | Every law, regulation and guidance note we rely on, with source, date seen and confidence | Advocate |
| `01-privacy-notice.md` | The privacy notice for users (app and web) | Users, ODPC |
| `02-terms-of-use.md` | Terms of use for users | Users |
| `03-venue-terms.md` | Terms for venues that claim a listing: ads never change reviews, the WhatsApp booking opt-in, guest data | Venues |
| `04-community-rules.md` | What you can and cannot post | Users |
| `05-takedown-policy.md` | How anyone asks us to remove or correct content, with the 24-hour promise | Venues, promoters, rights holders, platforms |
| `06-cookie-note.md` | Cookies and similar tech on the web app and site | Web users |
| `07-consent-wording.md` | The exact words for every consent, with IDs and versions the app must match (C-WAC, C-WAG, C-WAG-T are DRAFT for the advocate, decision 36) | Build team, ODPC |
| `08-record-of-processing.md` | Record of processing: what data, why, legal basis, who, where, how long | ODPC, DPO |
| `dpia/` | Seven data protection impact assessments (numbers 09–14 are left free; the DPIAs sit in their own folder): location, contacts, discovery and vendor data, live search, voice notes, payments, and WhatsApp chats and Plan groups (DPIA 7, DRAFT for the advocate) | ODPC, advocate |
| `15-breach-plan.md` | What we do in the first 72 hours of a breach | Founder, DPO, on-call |
| `16-risk-acceptance-template.md` | Template for the founder's signed, dated acceptance of the place and review data risk | Founder (kept in company files, not in git) |
| `17-odpc-registration-checklist.md` | Step-by-step ODPC registration checklist | Founder |
| `18-gdpr-note.md` | What changes before the EU or UK | Founder, later advocate |

## What is not here yet

- **The data-rights endpoints** (export, delete, correct, withdraw consent) wait for the API (B09). They will live in `apps/api/src/modules/privacy/`. The rules they must meet are in `01` section 8 and `08` section 4.
- **Swahili versions** of the user-facing texts (planned for V1, `docs/product/12` s.10).
- **Signed contracts** with processors. `08` lists which contract each processor needs.

## Assumptions (noted so the work could carry on)

Each is a gap the founder or the advocate should close. Square brackets in the drafts mark the spots to fill.

| # | Assumption | Why | Who closes it |
| --- | --- | --- | --- |
| A1 | The operator is **Nucleus Cloud Limited** (company number PVT-AJUX26XK), trading as Jenga Labs. Filled on 8 Dec 2026; the registered address is still a placeholder. | Decision 6 (legal entity). | Founder (address) |
| A2 | One contact address for everything: **support@nucleus.business** (filled on 8 Dec 2026). The WhatsApp number for notices is still a placeholder. | Plansy domain not cleared yet (decision 16). | Founder |
| A3 | **Accounts are for people aged 13 and over; under 18 with a parent's or guardian's permission.** Settled by the founder on 23 Dec 2026 (decision 58). The app does not ask an age. This brings parental consent duties (Act s.33) and the data commissioner's children guidance note of Nov 2025. | Plansy is for anyone, not adults only. | Advocate, before launch |
| A4 | Servers and most providers are **outside Kenya**. Every provider is a cross-border transfer under the Sep 2026 ODPC guidance. | Decision 2 (hosting) leans to a managed database whose region is not chosen. | Founder with the advocate's note on transfers |
| A5 | Providers are named by **type**, with the candidates from the build plan (for example Apify and DataForSEO for place data, Brave and Serper for search, Firecrawl or Jina for page reading, Meta for WhatsApp, a Kenyan SMS provider, one AI model provider). None is bought or signed. | Decisions 7, 8 and 9 are open. | Founder |
| A6 | Vendor review text is **on in the closed beta and off at public launch** in Kenya. | Decision 4, recommended option (a). | Founder, by 18 Jan |
| A7 | **No payment API at MVP**: Square up is a calculator; people pay each other or the venue directly. Deposits through a licensed partner in V1. | Decision 5, recommended option (a). | Founder, by 14 Dec |
| A8 | Product analytics uses **our own event store and warehouse only**; no outside analytics tool. | Decision 14, recommended option (a). | Founder, by 10 Jan |
| A9 | Sign-in codes go by **SMS** from a Kenyan provider; Google and Apple sign-in beside it. | Decision 9, recommended option (a). | Founder, by 14 Dec |
| A10 | Retention periods come from `plan/02-data-model.md`. Periods marked [A] there are assumptions for the advocate. | Single source of truth. | Advocate |
| A11 | Response times follow the General Regulations 2021: **7 days** for access (reg. 9), **14 days** for correction and for erasure (regs. 10 and 12), **30 days** for portability to another recipient (reg. 11); objection and withdrawal at once. | `00` K5, K5a, K5b, K6. | Advocate to confirm |
| A12 | Voice notes are transcribed by the AI model provider (or a speech-to-text provider) outside Kenya; audio is not used to train models. | `docs/product/06`, `plan/03`. | Founder, when picking the provider |
| A13 | Consent wording versions start at **v1**. A version becomes "live" when the app ships it; the date in `07` is the drafting date until then. | No app release yet. | Build team (B12, B37 endpoints) |
| A14 | We appoint a **part-time or outsourced data protection officer** before public launch. | Location, profiling and allergy data (`00` K14). | Founder |
| A15 | The AI features are called **Tilly** in user-facing text. | Brand. | — |

## How the sources were checked

On 29 Nov 2026 the official sites (`odpc.go.ke`, `new.kenyalaw.org`) could not be opened from the drafting session. On 30 Nov 2026 a review pass checked the main points again by web search (time limits in the General Regulations, the Jul 2026 court ruling on the cybercrime amendments, the Consumer Protection Act's internet-agreement sections, and the Apple and Google account-deletion rules); the full regulation PDFs still would not open. Facts in `00` come from dated law-firm notes, news reports and the regulator's own file listings, and are marked "confirm" where the advocate should check the primary text. Nothing in this pack should be relied on as a statement of the law until the advocate has done that.

## Rules for editing this folder

- Every file starts with the line: **Draft, not legal advice; for review by a Kenyan advocate.**
- Plain English: short sentences, the user and the outcome first.
- When consent wording changes, add a new version in `07`; never edit a live version in place.
- No real people's names, numbers or locations in any example.
- Change log at the bottom of each file once the advocate starts marking it up.

## Review notes

Review pass on 30 Nov 2026 against the Data Protection Act 2019 and its 2021 regulations, the Consumer Protection Act 2012, the Computer Misuse and Cybercrimes Act 2018 (as amended 2025), Apple's and Google's account-deletion rules, and the product as built and planned (`docs/product/08`, `12`, `16`; `plan/04`, `plan/07`).

### Fixed in this pass (blockers and majors)

| # | Severity | Issue | Fix |
| --- | --- | --- | --- |
| F1 | Major | Account deletion promised "within 30 days"; reg. 12 of the General Regulations sets **14 days** for erasure. | `01` s.8, `02` s.11, `08` P1 and s.4, `18`, `00` K5a: 14 days; backups age out and are never restored into use. |
| F2 | Major | No way to delete an account without the app. Google Play requires a web deletion page; Apple requires in-app deletion and Sign in with Apple token revocation. | Web route `/delete-account` and email added to `01`, `02`, `08` s.4; token revocation in the delete job; new `00` s.6a. |
| F3 | Major | Review text did not match the data decision: the privacy notice showed Google review excerpts with no time limit, and `08` P22, `16` and `dpia/03` said "end of life 12 months after launch". | Excerpts now **closed beta only, off and deleted at public launch** in Kenya everywhere; `16` checkboxes match the decision. |
| F4 | Major | C-CON consent said "we never see your contacts". Hashed phone numbers can be guessed (`dpia/02`), so this was a promise we could not keep. | Body rewritten (still draft v1, never live); change logged in `07`. |
| F5 | Major | The "60 days before processing" DPIA rule was treated as a filing deadline. Reg. 51 gives the ODPC 60 days to answer a prior consultation. | `00` K9 and `dpia/README` corrected; the 31 Jan 2027 target stays. |
| F6 | Major | Paid plans, venue tools and deposits are "internet agreements" under the Consumer Protection Act ss.31–33 (disclosure, copy, cancellation); nothing covered this. | `00` O3a; `02` s.10 now promises a copy of the agreement. |
| F7 | Major | The privacy notice and the terms did not say that paying Plansy never changes reviews or ratings; only the venue terms did. | Added to `01` s.6 and `02` s.5. |
| F8 | Major | Rights were missing from the notice: restriction (Act s.34) and portability to another service (reg. 11, 30 days). | Added to `01` s.8 and `08` s.4. |
| F9 | Major | The cybercrime amendments were described as "reportedly struck down". | `00` O1: the High Court ruling of 2 Jul 2026 struck down two provisions; the rest stand. |

Also fixed: a notifications row in `01` s.2; the "Let people find me by phone number" switch in `01` s.3; the note in `01` s.6 that we never log in or get around blocks.

### Minors (not fixed; for the owners)

1. `docs/product/12` s.1 and `plan/02` (`users`, `dim_user`, account-deletion job) still say deletion within 30 days. Their owners should change this to 14 days, plus the web deletion page (B08, B09, B12).
2. Settled on 23 Dec 2026 (decision 58): Plansy is for people from 13. `docs/product/12` s.7 and this pack now say the same (A3).
3. C-MIC and `01` s.9 say audio is deleted "when your review is posted". For a spoken Ask there is no review; set a rule, for example deleted once turned into text.
4. `06` says web page counts use "pseudonymous IDs without cookies". Say how (for example a daily-rotating hash), or drop the claim.
5. `08` P14 gives "legal duty" as the basis for approval and agent logs; legitimate interest (proof and security) is likely the better fit.
6. `01` s.2 gives WhatsApp the basis "Contract", but `07` asks consent for WhatsApp reminders (C-WAR). Name both in the notice.
7. `03` s.4 says slow replies make a venue less likely to be suggested. The "How we decide" page must list response time as a ranking factor.
8. `05` has no copyright counter-notice or put-back step (advocate question 11).
9. `00` K6 (correction in 14 days) and K15 ("whichever is lower") are still secondary sources; reg. 49's DPIA list has not been read.
10. Reports differ on the section number of the blocking power struck down on 2 Jul 2026 (s.6(1)(jA) or s.6(1)(j)(a)).
11. The 24-hour takedown clock runs at weekends (`05`); staffing for this is not yet planned.
12. Swahili versions are still to come (V1).
13. Deleting an account does not cancel an App Store or Play subscription. The delete screen and `02` s.10 should tell paying users to cancel in the store first (Apple's account-deletion guidance).

## Questions for the advocate

Most important first.

1. **Registration:** are we in a listed sector (hospitality, transport) that removes the small-business exemption, and which fee tier applies? Do we also register as a processor (`17`)?
2. **Vendor and discovery data:** what is our exposure under Google's terms, copyright in review excerpts during the beta, and s.14 of the Computer Misuse and Cybercrimes Act for logged-out reading? Is "keep no personal data of third parties" enough to meet the indirect-collection notice rule (`00` K7, `dpia/03`, `16`)?
3. **DPIAs:** which of our seven fall under reg. 49's list? Must any be filed or go to prior consultation (reg. 51), and when (`dpia/`)?
4. **Cross-border transfers:** which safeguard for each provider, and must we notify the ODPC under the Sep 2026 guidance (`00` T2, `08` s.3)?
5. **Deletion in 14 days (reg. 12):** is it enough to delete live data in 14 days while backups age out in [35] days? Which kept records (bookings, payments, consents, abuse reports) are lawful exceptions, and for how long (`01` s.8)?
6. **Payments:** confirm that the MVP calculator and V1 deposits to the venue's own till, or through a licensed partner, need no CBK licence, now and under the draft National Payment System Bill 2026 (`dpia/06`).
7. **Consumer Protection Act ss.31–33:** what must we disclose before a paid plan, venue tools or a deposit, how fast must the copy go out, and what cancellation rights apply (`02` s.10, `03` s.7)?
8. **Under-18 users, before launch (A3, decision 58):** people from 13 may use Plansy, under 18 with a parent's or guardian's permission. Is a line in the terms enough, or must we take the parent's consent for a child's data (Act s.33)? What does the data commissioner's children guidance note of Nov 2025 ask of us? May an app that under-18s use show places that serve alcohol, with the label "18+, bring ID"?
9. **Retention marked [A]:** especially 7 years for consents, approvals, audit rows and venue opt-ins.
10. **Venues:** separate controller for guest data (our view) or our processor (`03` s.5)? Is a recorded phone call enough proof of a WhatsApp opt-in?
11. **User content:** defamation and intermediary liability for reviews; do we need a formal copyright counter-notice step; whom do we report child sexual abuse material to, and how fast (`04`, `05`)?
12. **Cybercrime amendments:** which 2025 provisions now bind platforms like us after the 2 Jul 2026 ruling, and was it appealed (`00` O1)?
13. **Other:** call recording and automated calls (V1 voice agent); alcohol promotions and county rules; legitimate interest as the basis for security logs and discovery (`08` P21, P22, P28).

### WhatsApp planning chats and Plansy Plan groups (added 30 Nov 2026, decision 36)

> **DRAFT for the advocate.** From the audit `docs/product/audits/2026-11-30-group-flow-and-whatsapp-group-mode.md` section 4.3 (questions 14 to 21) and the WG3 drafting (22 and 23). The drafts are C-WAC, C-WAG and C-WAG-T in `07`, section 2a of `01`, rows P31 and P32 in `08`, and `dpia/07`. In short: free mode runs a plan in 1:1 WhatsApp chats with Tilly; paid mode (V1) runs it in a WhatsApp group that Plansy creates for one plan, which each member joins by their own link after saying yes; Tilly reads only messages addressed to it and drops the rest unstored; the group is deleted 48 hours after the night.

14. **Consent to join:** is a tick on our page, or a YES in the person's own 1:1 chat, plus joining the group by their own link, a valid consent under s.32 for processing their group messages (C-WAG)?
15. **Dropped messages:** Meta sends us every group message; we drop the ones not addressed to us without storing them. Is that "processing" that needs consent in itself, and is our notice enough (`01` s.2a)?
16. **Phone numbers shown to the group:** members see each other's numbers (a WhatsApp feature we cannot turn off). Does Plansy, as the group's creator, become responsible for that disclosure?
17. **People who are named but not in the chat:** is a member's mention of a non-user ("Brian is in") a lawful-basis issue, if we keep it only as a head count?
18. **Controller scope:** does running the group make Plansy a controller for the whole group conversation, or only for the messages it acts on?
19. **Meta's role and transfers:** Meta processes the messages as part of WhatsApp. What must the privacy notice and the record of processing say about Meta's role (our processor, its own controller, or both) and the transfer outside Kenya (`08` P16, P31, P32, s.2)?
20. **Retention:** is 30 days for kept message bodies, 12 months for the plan record, and 48 hours for the group itself proportionate?
21. **Deleting the group:** any rule on deleting a group that members may want to keep? Plansy cannot leave a group without deleting it.
22. **People with no account (C-WAC):** many friends plan with Tilly in a 1:1 chat without ever accepting our terms. Is the short notice in C-WAC, with a link to the full notice, enough? Is consent the right basis, or contract (steps at the person's request)? If someone tells Tilly "no pork" or "I'm fasting" for one plan, is that sensitive data needing explicit consent (s.44–46), or is using it only for that plan and deleting it after 30 days enough?
23. **Hand-run test (C-WAG-T):** in pilot stage A a person on our desk runs Plan groups for 6 to 10 crews from a WhatsApp Business app number, sometimes inside the crew's own group, and sees every message. Is each member's written YES first, plus deletion 48 hours after the night, enough to run it before your full review?
