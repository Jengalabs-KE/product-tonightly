# Data protection impact assessments (DPIAs)

> **Draft, not legal advice; for review by a Kenyan advocate.** Version 0.2, 30 Nov 2026.

The Act (s.31) and the General Regulations 2021 (Part VIII) require an impact assessment before processing likely to create high risk. The ODPC's DPIA guidance note (adopted 28 Nov 2023) gives a template, and the draft AI guidance note (July 2026) says recommendation engines and several other AI uses need one outright (`00` K9, G1).

| # | File | Why it needs a DPIA | Residual risk (before advocate review) |
| --- | --- | --- | --- |
| 1 | `01-location.md` | Location of many people; safety features; inferences about habits | Low to medium |
| 2 | `02-contacts.md` | Data of people who never agreed (non-users) | Low |
| 3 | `03-discovery-and-vendor-data.md` | Large-scale collection from public pages and bought data; people who are not told; founder's accepted risk | **High (accepted by the founder)** for platform and copyright risk; medium for personal data |
| 4 | `04-live-search.md` | AI recommendation engine; free text that can hold sensitive data; offshore AI providers | Medium |
| 5 | `05-voice-notes.md` | Voice recordings; may hold other people's voices; offshore speech processing | Low to medium |
| 6 | `06-payments.md` | Financial data; actions on users' behalf by an AI | Low (MVP), medium (V1 deposits) |
| 7 | `07-whatsapp-plan-groups-and-chats.md` **(DRAFT for the advocate, decision 36)** | Plan chats with people who have no account; Plan groups where every message reaches us and members see each other's numbers; a hand-run test where a person reads all | Low to medium (1:1 chats); medium (Plan groups, hand-run test) |

## Method (same in every file)

1. **What and why:** the processing, the data, the people, the purpose.
2. **Necessary and proportionate?** Could we do it with less?
3. **Risks to people:** likelihood (Low, Medium, High) × severity (Low, Medium, High).
4. **Measures** that reduce each risk, tied to the build (`plan/`).
5. **Residual risk** and whether we must consult the ODPC before starting.
6. **Sign-off:** DPO advice, founder decision, date, review date.

## When to redo a DPIA

Before launch in a new country; when a new data source, provider or feature changes the data or the people; after a breach; and at least every 12 months.

## Open question for the advocate

Must these be filed with the ODPC, and how many days before processing starts? On 30 Nov 2026 the 60 days in the General Regulations turned out to be the ODPC's time to answer a **prior consultation** (reg. 51), not a general filing deadline (`00` K9). Regulation 49's list of processing that needs a DPIA has not been read yet. Until the advocate confirms, plan to send DPIA 1, 3 and 4 to the ODPC by **31 Jan 2027**, so that a consultation, if needed, ends before the 1 Mar 2027 closed beta.
