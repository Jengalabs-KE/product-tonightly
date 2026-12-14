# DPIA 3. Discovery agents and vendor data

> **Draft, not legal advice; for review by a Kenyan advocate.** Version 0.3, 13 Dec 2026 (0.2 was 30 Nov 2026; 0.3 adds section 5A and the 8 Dec and 13 Dec changes). Record of processing rows P21, P22, P23. Sources: `docs/product/08`, `docs/product/16`, `docs/product/12` s.3.

## 1. What and why

Plansy's first promise is "everything on tonight, always fresh". To keep it, AI agents and a human team find places and events from many sources (`16`, sources S1–S19), and the map is filled with Google Maps places, ratings and short review excerpts bought from a third-party data vendor (`08`, option B).

**The founder decided on 29 Nov 2026 to use vendor data and logged-out public pages at his own risk** (hard rule 1 in the repo rules file). The risk acceptance is signed separately (`16-risk-acceptance-template.md`).

**Changed on 8 Dec 2026 (DECISIONS #46) and 13 Dec 2026 (DECISIONS #51).** The paid vendor fill is replaced by our own free jobs (section 5A). One of them logs in: Instaloader on Nilay's own personal Instagram account, which he logs in himself. Where sections 1, 3 and 4 describe the vendor plan or say "never log in", section 5A and the rows marked "8 Dec" below govern the 2.14 jobs.

Our line: we never log in to collect, with one exception, the Instaloader job on Nilay's own personal Instagram account (#46, #51; section 5A); no fake, bought or other people's accounts; never get around captchas, logins, rate limits or IP blocks; honour robots.txt and "no bots"; never read private WhatsApp groups; store facts and links, not copies; credit sources; take down within 24 hours.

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
| Reviewers' names and photos copied into Plansy without their knowledge | M without stripping; L with it | M | Strip names, photos, profile links and reviewer IDs in the vendor adapter; test that no such field is stored (B33); excerpts never attributed to a person |
| Review excerpts reveal personal data about others (a named waiter, a guest) | M | M | Excerpts screened for names, phone numbers and personal details; hidden automatically where found; excerpts off at public launch |
| Promoters' or staff personal numbers stored and shown | M | M | Keep business contacts only; auto-hide phone numbers in extracted text until a human checks; "Remove or correct this" on every listing |
| Faces in posters or photos re-hosted | M | M | Posters and photos stored as links only unless the owner supplied them; no face images kept (lesson from the ODPC's Feb 2026 compensation order, `00` s.5) |
| People are not told their data is processed (indirect collection) | M | L | Because we keep none of their personal data, the notice duty should not arise; public privacy notice section 3; advocate to confirm (`00` K7) |
| Private events or parties exposed | L | H | Anything that looks like a private party goes to a human; private parties are never in discovery (`09`) |
| Scraped page text steers the AI (prompt injection) leading to wrong or harmful listings | M | M | Page text treated as data; extraction step has no tools; output must match the schema; human queue below 0.90 confidence |
| Wrong listing harms a venue (for example, a false closure) | M | M | Two independent signals and a human check for closures and "opening soon"; venue can correct at once |
| Personal data used to train AI | L | M | We do not train models on collected data; model provider contract forbids training on our inputs (draft AI guidance note, `00` G1) |

## 4. Risks to Plansy the founder has accepted (not personal-data risks, recorded here for completeness)

| Risk | Summary | Measures that limit it |
| --- | --- | --- |
| Google's terms | Vendors scrape Google Maps, which Google forbids. Google sued SerpApi (Dec 2025); parts dismissed, Google lost again on 10 Nov 2026 per a research note; may refile. If we also hold a Google Maps Platform key, Google can suspend it. 8 Dec: our own Google Maps public-page job (5A (b)) replaces the vendor. | No Maps Platform key while the Maps pages job runs; Nilay picks one Google route (plan/21 Q2, open; both off until then); purge by source; facts preferred |
| Copyright in review text | Reviewers own their text | Short excerpts or off; link to the original; planned end of life |
| Meta's terms | Automated collection forbidden; US ruling for logged-out scraping (Meta v. Bright Data, Jan 2024) is not binding in Kenya, and covers logged-out scraping only. 8 Dec: the Instaloader job collects **logged in**, on Nilay's own account (5A (d)), so that ruling does not help it | Counts only; slow rate; stops on a challenge or block; kill switch; no Meta app or WhatsApp credentials in the job; risk accepted by the founder (#46, #51) |
| Founder's Meta and WhatsApp accounts (8 Dec) | Meta can restrict or ban the Instagram account the job logs in with. If that account administers Plansy's Meta business portfolio or the official WhatsApp booking number, a restriction could reach them too. Whether it does is **not checked** | Nilay to confirm whether the account administers either; keep the job apart from both (no business-portfolio or WhatsApp tokens on the job user); slow rate; stop on a block; kill switch; risk accepted by the founder (#51) |
| Computer Misuse and Cybercrimes Act 2018 (amended 2025), logged-out jobs | Unauthorised access is an offence | Never log in or bypass blocks |
| Computer Misuse and Cybercrimes Act 2018 (amended 2025), logged-in Instaloader job (8 Dec) | Automated collection while logged in, against the platform's terms, could be argued to be access beyond authorisation, even on one's own account. Not assessed by an advocate | Own account only; never bypass a block, challenge or rate limit; slow rate; stop on a block; kill switch; takedown within 24 hours; **advocate to advise**; risk accepted by the founder (#46, #51) |
| Ticketing and venue site terms | Contract claims possible | robots.txt respected; partnerships offered; takedown in 24 hours |
| App store removal | A complaint can pull the app | Clean takedown process; listed contact |

## 5. Residual risk

- **Personal data:** medium before review, because the stripping and screening must work every time. With the B33 tests passing: low to medium.
- **Platform, contract and copyright:** **high**, accepted by the founder in writing.
- **Criminal-law and founder-account risk from the logged-in Instagram job:** not low; accepted by the founder (#51); advocate to advise.
- **Prior consultation with the ODPC:** advocate to advise. Our view: the personal-data risk after measures is not high, so consultation should not be required, but filing this DPIA voluntarily may help.

## 5A. Own scraper jobs (plan/19 2.14, DECISIONS #46, 8 Dec 2026)

> Added in the pr1 fix round. Draft, not legal advice. This section covers the free own-run jobs that replaced the paid vendor fill. The design is in `plan/21-p3b-architecture.md`. Nothing here is switched on yet.

**What each job stores.**

| Job | Stores | Does not store |
| --- | --- | --- |
| (a) Venue and event sites | Business names, event facts, links, business contacts | Personal numbers, faces, comments |
| (b) Google Maps public pages | Place id, rating, count, hours, status | Reviewers' names, profile links, photos of people, review text |
| (c) TikTok Creative Center | Trend counts per hashtag or topic and day | Posters' names or handles, videos, photos |
| (d) Instagram (Instaloader, Nilay's own account) | Counts of posts and of different posters per venue, hashtag, area and day | Handles, names, captions, comments, photos, videos, tagged people, locations of people |

**The keyed poster hash (only if needed).** If a count across runs needs it, a poster's handle is turned into a keyed hash at once, in memory, before anything is stored, and the handle is dropped. A keyed hash of a handle is **still pseudonymous personal data** under the Kenya Data Protection Act 2019, because whoever holds the key can link it back. So: the key is held server-side only, never in git, and is rotated; the hash is kept only where a distinct-poster count needs it, and only as long as that count needs it; it is covered by the takedown and purge paths below. A count with no hash is the default: distinct posters are counted in memory and only the count is stored. A keyed hash is added only if a count across runs needs it, after the advocate's view. The first Instagram build stores the count only (a fixed placeholder key, `store.py:148`).

**Library mode.** Instaloader runs as a library with pictures, videos, thumbnails, geotags, comments and metadata files all off, and posts are read in memory. A test is to check (to build, plan/21 section 10) that the job's working folder is empty after a run, so no picture or handle reaches the disk.

**Takedown paths (within 24 hours).**
- A venue, hashtag or poster asks to be removed: the rows are deleted at once, the name goes on the opt-out list, and the job never reads it again.
- A whole source is purged by `private.purge_source`, which loops over the registry of source-tagged tables, so new job tables are reached too (finding 8). The takedown drill (plan/19 2.13) runs one item per registered table.
- A staff pause, the source's kill switch, stops the next request.

**The Instagram job is the only logged-in collection.** Every other job is logged out. Instaloader runs on Nilay's own personal account, which he logs in himself on the server (#46). No other account is used.

**The Instagram session.** The saved session is a live login for Nilay's own personal account. It is a credential, handled like a password. No-cost measures: it lives outside every repo and container mount, owned by the job user with mode 600 (other users cannot read it without Docker or root); it is never committed and never printed in logs; agents are told never to read, copy, log or mount it. **Custody rule (b) in plan/21 is not met:** agents on the server run Docker, which gives root-level access, and can edit the job's code, so they can reach the session. A separate machine, or taking agents off Docker and sudo, would meet it; Nilay chose neither and accepted the risk on 13 Dec 2026 (DECISIONS #51). A challenge or checkpoint stops the job and alerts Nilay, and the job never answers it (built in the first Instagram job); setting the source to paused is still to build (plan/21 section 10). The owner-and-mode check at start is also still to build. If the session is thought to be exposed, Nilay logs out of all sessions in Instagram and deletes the file.

**Risks Nilay accepted for this job (#46, #51).** These are risks to Nilay and Plansy, not mainly to other people:
- Someone misusing the session (an agent or anyone with server access) could act as Nilay on Instagram.
- Criminal-law risk under the Computer Misuse and Cybercrimes Act for logged-in automated collection (section 4). Advocate to advise.
- Meta may restrict or ban the account. If it administers Plansy's Meta business portfolio or WhatsApp booking number (not checked; Nilay to confirm), those could be affected. The job holds no business-portfolio or WhatsApp credentials.
- Mitigations: slow rate (daily cap, 30 s or more between requests), stop on any block or challenge and never retry around it, kill switch per source, takedown within 24 hours, counts only.

**Residual risk.** Personal data: low to medium, if library mode and the empty-folder test pass. Platform and contract risk: high, accepted by the founder in #46. Session custody, criminal-law and founder-account risk for the Instagram job: accepted by the founder in #51. Advocate to confirm the keyed-hash position and the Computer Misuse Act position.

## 6. Actions before launch

- [ ] Vendor adapter strips reviewer identity; test (B01, B33).
- [ ] Phone-number and name screen on excerpts and extracted text (B02).
- [ ] Market switch for review text: on in beta, off at public launch (decision 4).
- [ ] Purge by source tested end to end in under 24 hours (`plan/02`).
- [ ] `source_optouts` checked by every adapter before fetch and publish.
- [ ] Founder signs the risk acceptance (by 18 Jan 2027, before vendor purchase).
- [ ] Vendor purchase record and vendor terms in company files, not git.
- [ ] Advocate's opinion on: Google terms, copyright in excerpts, ODbL mixing, Computer Misuse Act s.14 for S5, S6, S8, and for the logged-in Instaloader job (5A).
- [ ] Instagram job (plan/21 section 10): session owner-and-mode check at start; a challenge sets the source to paused; empty working folder test; counts delivered through the import route.
- [ ] Nilay confirms whether his Instagram account administers the Meta business portfolio or the WhatsApp booking number (5A).

## 7. Sign-off

| Role | Name | Decision | Date |
| --- | --- | --- | --- |
| DPO | [ ] | [ ] | [ ] |
| Founder (risk owner) | [ ] | [ ] | [ ] |
| Advocate reviewed | [ ] | [ ] | [ ] |
