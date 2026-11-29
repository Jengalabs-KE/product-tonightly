# DPIA 1. Location features

> **Draft, not legal advice; for review by a Kenyan advocate.** Version 0.1, 29 Nov 2026. Record of processing rows P4, P6, P7.

## 1. What and why

| Feature | Data | Purpose |
| --- | --- | --- |
| Near me, Right Now | Device location while the app is open | Show what is close |
| Travel fairness | Each member's start area (rounded to about 500 m), private | Pick a place fair for the whole group |
| Verified visit | Location near the venue at the time of a review | Mark reviews as "visited" (trust) |
| Share my plan (live location) | Live position for one night, to one trusted contact | Safety on the way home |
| Home safe? and emergency help (V1) | Last position sent to the trusted contact on request | Safety |
| Analytics | Area only (for example "Westlands") | Demand by area |

People: users; trusted contacts (receive data). About 10,000 monthly users at first, Nairobi.

## 2. Necessary and proportionate?

- Every feature works without location: users can type an area.
- Only "while using" permission; never background or "always".
- Exact points are **not stored**. The fairness engine uses a rounded area. Verified visit stores only the result (yes/no) and the time band.
- Live sharing is opt-in each night and ends by itself.

## 3. Risks and measures

| Risk to people | L | S | Measures |
| --- | --- | --- | --- |
| A stalker or ex-partner learns where someone is | M | H | Live sharing only to a contact the user picks, each night, ends at a set time; visible "Sharing" bar with Stop; no public check-ins with exact times by default; friends see "went to X" only after the visit and only if the user shares |
| Group members infer someone's home from their start area | M | M | Start area is private (separate table, owner-only policy, `plan/07` R3); rounded to 500 m; only the result ("fair for everyone") is shown |
| Location history builds a profile of habits | M | M | No points stored; visits kept 24 months then counts only; warehouse at area level only |
| A breach leaks positions | L | H | Nothing much to leak (no history); live session data deleted after the night; encryption at rest |
| Location sent to a routing provider is linked to identity | L | M | Coordinates sent without user ID; self-hosted routing by default; paid routes API only for shortlists |
| Users feel watched | M | L | Plain consent words (C-LOC, C-LIVE); Settings shows what is on |

## 4. Residual risk

**Low to medium.** Highest remaining risk: misuse of live sharing by someone the user trusts. Prior consultation with the ODPC is not expected to be needed; advocate to confirm.

## 5. Actions before launch

- [ ] B08: separate table and owner-only policy for private plan needs (done in schema plan).
- [ ] B12: consent screens C-LOC, C-LIVE exactly as in `07`.
- [ ] Add `live_location` to the consent types (B08).
- [ ] Test: no exact coordinates in any table or log (B33 test).
- [ ] Review the ODPC transport sector guidance note for ride links (`00` G5).

## 6. Sign-off

| Role | Name | Decision | Date |
| --- | --- | --- | --- |
| DPO | [ ] | [ ] | [ ] |
| Founder | [ ] | [ ] | [ ] |
| Review due | | | [12 months after launch] |
