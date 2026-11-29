# DPIA 3. Discovery agents and vendor data

> **Draft, not legal advice; for review by a Kenyan advocate.** Version 0.2, 30 Nov 2026. Record of processing rows P21, P22, P23. Sources: `docs/product/08`, `docs/product/16`, `docs/product/12` s.3.

## 1. What and why

Tonightly's first promise is "everything on tonight, always fresh". To keep it, AI agents and a human team find places and events from many sources (`16`, sources S1–S19), and the map is filled with Google Maps places, ratings and short review excerpts bought from a third-party data vendor (`08`, option B).

**The founder decided on 29 Nov 2026 to use vendor data and logged-out public pages at his own risk** (hard rule 1 in the repo rules file). The risk acceptance is signed separately (`16-risk-acceptance-template.md`).

Our line, which does not move: we never log in to collect; never get around captchas, logins, rate limits or IP blocks; honour robots.txt and "no bots"; never read private WhatsApp groups; store facts and links, not copies; credit sources; take down within 24 hours.

| Source group | Data that could be personal | What we keep |
| --- | --- | --- |
| Submissions, claimed venues, connected Instagram (S1–S3) | Submitter's name and number; posts | Submitter contact (for the submission only); facts; poster only with consent |
| Event markup, ticketing, venue sites, news, web search (S4–S6, S9–S10, S13–S18) | Organiser names, performers, staff numbers, faces in photos | Business names, stage names, business contacts, source URLs. **No** personal numbers, faces or comments |
| Google Maps data via vendor (S7, S19) | **Reviewers' names, photos, profile links**; review text | Ratings, counts, spread, hours, status, place ID; excerpts (≤300 characters, ≤5 per place) where the market switch is on. **Reviewer identity stripped on import.** Shown as "A Google Maps reviewer" |
| Instagram and Facebook public business pages via vendor (S8) | Captions, comments, tagged people, faces | Facts from 300–500 curated business accounts. **No** comments, no captions copied, no tagged people |
| User signals (S11) | The user | See DPIA 4 |

## 2. Necessary and proportionate?

- Facts about businesses and events are what users need; people's personal data is not. So the design **drops personal data at the import step**, before storage.
- Review excerpts are switchable per market, shown in the closed beta only, and switched off and deleted at public launch in Kenya (decision 4, README A6). After that only ratings, counts and date ranges stay.
- A whole source can be purged in one job without breaking listings with other sources.
- Lawful sources (open data, venue claims, partner feeds, our own reviews) are built first and are the long-term base.

## 3. Risks to people and measures

| Risk to people | L | S | Measures |
| --- | --- | --- | --- |
| Reviewers' names and photos copied into Tonightly without their knowledge | M without stripping; L with it | M | Strip names, photos, profile links and reviewer IDs in the vendor adapter; test that no such field is stored (B33); excerpts never attributed to a person |
| Review excerpts reveal personal data about others (a named waiter, a guest) | M | M | Excerpts screened for names, phone numbers and personal details; hidden automatically where found; excerpts off at public launch |
| Promoters' or staff personal numbers stored and shown | M | M | Keep business contacts only; auto-hide phone numbers in extracted text until a human checks; "Remove or correct this" on every listing |
| Faces in posters or photos re-hosted | M | M | Posters and photos stored as links only unless the owner supplied them; no face images kept (lesson from the ODPC's Feb 2026 compensation order, `00` s.5) |
| People are not told their data is processed (indirect collection) | M | L | Because we keep none of their personal data, the notice duty should not arise; public privacy notice section 3; advocate to confirm (`00` K7) |
| Private events or parties exposed | L | H | Anything that looks like a private party goes to a human; private parties are never in discovery (`09`) |
| Scraped page text steers the AI (prompt injection) leading to wrong or harmful listings | M | M | Page text treated as data; extraction step has no tools; output must match the schema; human queue below 0.90 confidence |
| Wrong listing harms a venue (for example, a false closure) | M | M | Two independent signals and a human check for closures and "opening soon"; venue can correct at once |
| Personal data used to train AI | L | M | We do not train models on collected data; model provider contract forbids training on our inputs (draft AI guidance note, `00` G1) |

## 4. Risks to Tonightly the founder has accepted (not personal-data risks, recorded here for completeness)

| Risk | Summary | Measures that limit it |
| --- | --- | --- |
| Google's terms | Vendors scrape Google Maps, which Google forbids. Google sued SerpApi (Dec 2025); parts dismissed, Google lost again on 10 Nov 2026 per a research note; may refile. If we also hold a Google Maps Platform key, Google can suspend it. | No Maps Platform key at MVP (decision S8); purge by source; facts preferred |
| Copyright in review text | Reviewers own their text | Short excerpts or off; link to the original; planned end of life |
| Meta's terms | Automated collection forbidden; US ruling for logged-out scraping (Meta v. Bright Data, Jan 2024) is not binding in Kenya | Logged-out only, vendor-run, curated business accounts only, separate infrastructure from our official Meta app and WhatsApp number |
| Computer Misuse and Cybercrimes Act 2018 (amended 2025) | Unauthorised access is an offence | Never log in or bypass blocks |
| Ticketing and venue site terms | Contract claims possible | robots.txt respected; partnerships offered; takedown in 24 hours |
| App store removal | A complaint can pull the app | Clean takedown process; listed contact |

## 5. Residual risk

- **Personal data:** medium before review, because the stripping and screening must work every time. With the B33 tests passing: low to medium.
- **Platform, contract and copyright:** **high**, accepted by the founder in writing.
- **Prior consultation with the ODPC:** advocate to advise. Our view: the personal-data risk after measures is not high, so consultation should not be required, but filing this DPIA voluntarily may help.

## 6. Actions before launch

- [ ] Vendor adapter strips reviewer identity; test (B01, B33).
- [ ] Phone-number and name screen on excerpts and extracted text (B02).
- [ ] Market switch for review text: on in beta, off at public launch (decision 4).
- [ ] Purge by source tested end to end in under 24 hours (`plan/02`).
- [ ] `source_optouts` checked by every adapter before fetch and publish.
- [ ] Founder signs the risk acceptance (by 18 Jan 2027, before vendor purchase).
- [ ] Vendor purchase record and vendor terms in company files, not git.
- [ ] Advocate's opinion on: Google terms, copyright in excerpts, ODbL mixing, Computer Misuse Act s.14 for S5, S6, S8.

## 7. Sign-off

| Role | Name | Decision | Date |
| --- | --- | --- | --- |
| DPO | [ ] | [ ] | [ ] |
| Founder (risk owner) | [ ] | [ ] | [ ] |
| Advocate reviewed | [ ] | [ ] | [ ] |
