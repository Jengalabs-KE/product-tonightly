# Tonightly legal and privacy pack (B37 drafts)

> **Draft, not legal advice; for review by a Kenyan advocate.** Version 0.1, 29 Nov 2026.

This folder holds the drafts the advocate and the Office of the Data Protection Commissioner (ODPC) need. The aim: send it to a Kenyan advocate by **18 Jan 2027**, get one fixed-fee review (decision 19), and register with the ODPC before public launch (file by 15 Mar 2027, decision 20).

Kenya's Data Protection Act 2019 comes first. A short note covers the EU and UK GDPR for later markets.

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
| `07-consent-wording.md` | The exact words for every consent, with IDs and versions the app must match | Build team, ODPC |
| `08-record-of-processing.md` | Record of processing: what data, why, legal basis, who, where, how long | ODPC, DPO |
| `dpia/` | Six data protection impact assessments (numbers 09–14 are left free; the DPIAs sit in their own folder): location, contacts, discovery and vendor data, live search, voice notes, payments | ODPC, advocate |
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
| A1 | The operator is **[Company name]**, a company registered in Kenya. Its name, number and address are placeholders. | Decision 6 (legal entity) is open. | Founder, by 4 Dec |
| A2 | Contact addresses are placeholders: **privacy@[domain]**, **legal@[domain]**, **takedown@[domain]**, a WhatsApp number for notices. | Domain not bought (decision 16). | Founder |
| A3 | **Accounts are for people aged 18 and over.** `docs/product/12` s.7 says under-18s can use the app with 18+ venues hidden. Letting children in brings parental consent duties (Act s.33) and the draft children's guidance note. The drafts assume 18+ only; if the founder wants under-18s, the privacy notice, terms and consents need a child section. | Simplest lawful path for a nightlife app. | Founder and advocate |
| A4 | Servers and most providers are **outside Kenya**. Every provider is a cross-border transfer under the Sep 2026 ODPC guidance. | Decision 2 (hosting) leans to a managed database whose region is not chosen. | Founder with the advocate's note on transfers |
| A5 | Providers are named by **type**, with the candidates from the build plan (for example Apify and DataForSEO for place data, Brave and Serper for search, Firecrawl or Jina for page reading, Meta for WhatsApp, a Kenyan SMS provider, one AI model provider). None is bought or signed. | Decisions 7, 8 and 9 are open. | Founder |
| A6 | Vendor review text is **on in the closed beta and off at public launch** in Kenya. | Decision 4, recommended option (a). | Founder, by 18 Jan |
| A7 | **No payment API at MVP**: Square up is a calculator; people pay each other or the venue directly. Deposits through a licensed partner in V1. | Decision 5, recommended option (a). | Founder, by 14 Dec |
| A8 | Product analytics uses **our own event store and warehouse only**; no outside analytics tool. | Decision 14, recommended option (a). | Founder, by 10 Jan |
| A9 | Sign-in codes go by **SMS** from a Kenyan provider; Google and Apple sign-in beside it. | Decision 9, recommended option (a). | Founder, by 14 Dec |
| A10 | Retention periods come from `plan/02-data-model.md`. Periods marked [A] there are assumptions for the advocate. | Single source of truth. | Advocate |
| A11 | Response times follow the stricter Kenyan rules as reported: **7 days** for access, **14 days** for correction; we aim for the same on deletion and objection. | `00` K5, K6. | Advocate to confirm |
| A12 | Voice notes are transcribed by the AI model provider (or a speech-to-text provider) outside Kenya; audio is not used to train models. | `docs/product/06`, `plan/03`. | Founder, when picking the provider |
| A13 | Consent wording versions start at **v1**. A version becomes "live" when the app ships it; the date in `07` is the drafting date until then. | No app release yet. | Build team (B12, B37 endpoints) |
| A14 | We appoint a **part-time or outsourced data protection officer** before public launch. | Location, profiling and allergy data (`00` K14). | Founder |
| A15 | The AI features are called **Tilly** in user-facing text. | Brand. | — |

## How the sources were checked

On 29 Nov 2026 the official sites (`odpc.go.ke`, `new.kenyalaw.org`) could not be opened from the drafting session. Facts in `00` come from dated law-firm notes, news reports and the regulator's own file listings, and are marked "confirm" where the advocate should check the primary text. Nothing in this pack should be relied on as a statement of the law until the advocate has done that.

## Rules for editing this folder

- Every file starts with the line: **Draft, not legal advice; for review by a Kenyan advocate.**
- Plain English: short sentences, the user and the outcome first.
- When consent wording changes, add a new version in `07`; never edit a live version in place.
- No real people's names, numbers or locations in any example.
- Change log at the bottom of each file once the advocate starts marking it up.

## Questions for the advocate (summary)

1. ODPC registration: are we in a listed sector, and which fee tier (`17`)?
2. Must DPIAs be filed with the ODPC, and how far ahead (`dpia/`)?
3. Cross-border transfers: which safeguard per provider, and must we notify the ODPC (`08` s.3)?
4. Vendor and discovery data: is our "no personal data of third parties" design enough, and what is our exposure on Google's terms, copyright in review text and the Computer Misuse and Cybercrimes Act (`dpia/03`, `16`)?
5. Are retention periods marked [A] right, especially 7 years for consents, approvals and audit rows?
6. Under-18 users: allowed or not (A3)?
7. Holding money: confirm that our payment design needs no CBK licence (`dpia/06`).
8. Call recording and automated calls (V1 voice agent).
9. Alcohol promotions and county rules.
10. Defamation and intermediary liability for user reviews (`04`, `05`).
