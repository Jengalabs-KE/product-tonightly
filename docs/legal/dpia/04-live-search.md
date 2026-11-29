# DPIA 4. Live search and Tilly's suggestions

> **Draft, not legal advice; for review by a Kenyan advocate.** Version 0.1, 29 Nov 2026. Record of processing rows P11, P12, P3 (suggestions). Source: `docs/product/17-ask-anything-finder.md`, `docs/product/07`.

## 1. What and why

Users Ask Tilly for anything ("Afrobeats party Saturday under 1,500", "venue for a 30th for 25 people with a DJ") by text, voice or WhatsApp. Tilly:

1. Turns the request into a structured query with a cheap AI model (intent, area, date, budget, party size, diet and allergy flags from the user's profile).
2. Answers from our own database first.
3. If fewer than 3 good results: **live web search** (Brave by default, Serper behind a switch), reads the best 2–4 public pages (Firecrawl or Jina), extracts the facts.
4. Writes new places or events back to the verification queue; logs unanswered requests as anonymous demand signals.

Tilly also ranks suggestions for each user and each group (personalisation, if the user consented, C-PER). The ODPC's draft AI guidance note reportedly lists recommendation engines among AI uses that need a DPIA (`00` G1).

People: users; anyone named in an Ask (rare); people who appear on the public pages read.

## 2. Necessary and proportionate?

- The search API gets **the query words only**, never the user's name, number or ID.
- Ask text is kept 90 days, then only a structured, anonymous record stays.
- Pages read are public and logged out; no personal data is kept from them (`docs/product/17`, safety rules).
- Personalisation is a separate consent; without it, ranking uses city popularity.
- Suggestions are not decisions with legal or similar effects; Tilly never books or pays without a tap.

## 3. Risks and measures

| Risk to people | L | S | Measures |
| --- | --- | --- | --- |
| Free text holds sensitive data ("gay-friendly bar", "halal", "I'm pregnant, no alcohol") that reaches outside providers | M | M | Strip names and numbers before the search call; send only the structured query (category, area, date, budget) to the search API, not the raw text; the model provider contract forbids training and limits retention; Ask text kept 90 days |
| Diet and allergy flags leak to the search provider or pages | L | M | Flags used only to filter our results; never sent in the search query |
| Profiling users in ways they do not expect | M | M | Personalisation consent (C-PER); "Why this?" line on each suggestion; switch off deletes the taste profile within 24 h |
| Group suggestions reveal one member's private needs | M | M | Private needs in owner-only tables; Tilly's output checked by the privacy eval (`plan/07` R3) |
| Wrong or unsafe answers (allergen "safe", fake event, scam) | M | H | Never says a dish is safe; scam patterns go to humans (`16`); confidence shown; source and "last checked" on every result |
| Prompt injection from pages makes Tilly act | M | H | Page text is data; the extraction step has no tools and cannot message or book; every action needs the user's tap (approval gate, S1) |
| Offshore AI providers process Kenyan users' data | H (certain) | M | Written processing agreement (required by the draft AI note); ODPC standard contractual clauses; transfer log (`08` s.3) |
| Demand signals re-identify users | L | M | Minimum 20 users per cell before any outside use; no raw text in the warehouse |
| Cost caps change service quality per user | L | L | Hard cap of $0.50 Tilly spend per user per month (decision 10) shown as a plain limit, not hidden throttling |

## 4. Residual risk

**Medium**, mainly from offshore AI processing of free text. With the measures and contracts in place: low to medium. Prior consultation: advocate to advise, given the draft AI note.

## 5. Actions before launch

- [ ] B04: send only the structured query to the search API; redact names and numbers in Asks before model calls where possible.
- [ ] B04: "Why this?" line and personalisation switch.
- [ ] B28: privacy eval includes leaks of private needs and sensitive Ask text.
- [ ] Contracts: model provider (no training, retention limit, 48-hour breach notice); search and page-reader terms checked for query retention.
- [ ] Check the final ODPC AI guidance note when published.

## 6. Sign-off

| Role | Name | Decision | Date |
| --- | --- | --- | --- |
| DPO | [ ] | [ ] | [ ] |
| Founder | [ ] | [ ] | [ ] |
