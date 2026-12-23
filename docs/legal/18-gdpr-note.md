# 18. GDPR note for later markets

> **Draft, not legal advice; for review by a Kenyan advocate.** Version 0.2, 30 Nov 2026. For the EU and UK, a local data-protection lawyer must review before launch. This is a planning list, not an assessment.

Plansy launches in Nairobi only. If we serve people in the EU or UK (or target them, for example tourists planning a Nairobi trip from Europe), the EU GDPR or UK GDPR can apply even before we "launch" there. The Kenyan pack covers most of the ground: the Act was modelled closely on the GDPR. This note lists what changes.

## 1. What carries over

- Lawful basis per purpose, consent per purpose, records, DPIAs, rights, breach notice within 72 hours, processor contracts, transfer safeguards.
- Our design choices: privacy by default, no exact location history, hashed contacts, no third-party personal data from discovery, no AI action without a tap.

## 2. What changes

| Area | Kenya (this pack) | EU / UK GDPR |
| --- | --- | --- |
| Rights deadlines | Access 7 days; correction and erasure 14 days; portability 30 days (General Regulations 2021) | One month, extendable by two. Keep the Kenyan, shorter times everywhere: simpler. |
| Representative | Not needed | **EU representative** (Art. 27) and **UK representative** if we have no office there |
| Supervisory authority | ODPC | Lead authority in the EU country of main establishment, or each country's authority; the ICO in the UK |
| Registration | ODPC registration | No general registration in the EU; the **ICO data protection fee** in the UK |
| Cookies | Only strictly necessary; no banner at MVP | **ePrivacy rules:** consent banner for anything not strictly necessary, with Reject as easy as Accept |
| Children | From 13; under 18 with a parent's or guardian's permission (A3) | Age of digital consent 13–16 by country: where it is above 13, a parent's consent is needed. Check before opening in the EU |
| Transfers out | ODPC standard clauses, Sep 2026 | **EU standard contractual clauses** (2021) or the EU–US Data Privacy Framework; UK IDTA or addendum. **Kenya has no EU adequacy decision**, so EU data sent to Kenya also needs clauses. |
| Automated decisions | s.35 | Art. 22, and the **EU AI Act** obligations for chatbots (tell people they are talking to an AI) |
| Direct marketing | s.37 | ePrivacy: prior consent for email and SMS marketing (soft opt-in for customers) |
| Fines | Up to KES 5 million or 1% of turnover (as reported) | Up to EUR 20 million or 4% of worldwide turnover |

## 3. Place and review data in Europe

- **Vendor review text off** in the EU and UK (default in `docs/product/08`).
- **Discovery: partner feeds only** in Europe. The EU **database right** protects collections built with substantial investment (ticketing catalogues, review sites); contract claims under site terms are stronger there (`docs/product/16`).
- **Reviewers' and promoters' personal data:** under the GDPR, Art. 14 notice duties for indirectly collected data are strict. Our "store no third-party personal data" rule must be watertight.
- A new risk acceptance and a fresh DPIA 3 before any European source is read.

## 4. Other markets to check when the time comes

| Market | Law |
| --- | --- |
| Nigeria | Nigeria Data Protection Act 2023 (NDPA) |
| South Africa | Protection of Personal Information Act (POPIA) |
| Uganda, Tanzania, Rwanda | Their data protection acts (each has registration and localisation rules) |
| California | CCPA as amended by the CPRA |

## 5. Before any non-Kenyan launch

- [ ] Local lawyer review.
- [ ] Representatives appointed where needed.
- [ ] Cookie banner live on the web.
- [ ] Transfer clauses for that market.
- [ ] Market switches set: review text, discovery sources.
- [ ] Privacy notice and terms localised (law, language, regulator contacts).
- [ ] All DPIAs re-done for the market.
