Status: finished
Model and effort I ran as: Opus 5.5, medium

What I did: Rewrote `docs/product/04` as the G0 (B49) group loop spec: Simple mode is the default, the open vote ("More options") is In / Maybe / Pass, and the doc covers shapes, slots, re-pick, the helper, the crew link, the hold (GD-5), the booking agent acting for the customer (GD-0a) and no venue payments (decision 37). The 2 Dec change list is at the top.
Updated 07, 11, 13, 16, 17, plan/02 and plan/03 section 8 to match. In plan/12 I only added an "Open items for GD-16 to GD-18" table to section 11.
Every time and limit now points to the K1 to K24 timer table in plan/12 section 1.6, so no number is written twice.

Files changed:
- docs/product/04-group-decision.md (rewrite, with "G0 spec changes, 2 Dec" at the top)
- docs/product/07-ai-concierge-and-agents.md
- docs/product/11-screens-and-flows.md
- docs/product/13-metrics.md
- docs/product/16-discovery-and-freshness-agents.md (rule 9 only)
- docs/product/17-ask-anything-finder.md (rule 9, and the people-number line)
- plan/02-data-model.md (sections 2, 5 and 6, plus a G0 note at the top)
- plan/03-ai-and-agents.md (section 8: 8.1, 8.2, 8.3, 8.5 deposit row, 8.6; section 5: two rows)
- plan/12-group-loop-build-out.md (one new table in section 11; nothing else)
- .handover/p7spec-spec.md

Tests run and result:
- Docs only, so the brief asks for no test suite. No heavy command was run.
- Link check: the change adds no `[text](path)` Markdown links. `git diff b4e373b | grep '^+' | grep -o '](...)'` returns nothing.
- Every backtick path the change adds resolves with `ls`: DECISIONS.md, brand/BRAND.md, docs/legal/, docs/product/audits/2026-11-30-whatsapp-agent-design.md, plan/12-group-loop-build-out.md, plan/13-mvp-and-phases.md, docs/business/01-business-plan.md, docs/business/02-unit-economics-and-costs.md, docs/product/08-places-data-plan.md and docs/product/09-events-and-parties.md.
- Scope check: `git diff b4e373b --name-only` lists only the 10 files allowed by the brief.

Self-check against the brief:

1. Every affected file says In / Maybe / Pass and Simple mode the same way. Test: `grep -c 'Maybe'` and `grep -ci 'Simple mode'` per file.

| File | Maybe | Simple mode | Key line |
| --- | --- | --- | --- |
| docs/product/04 | 18 | 16 | "Simple mode is the default for every new plan (decision 36)"; "Three votes, as `brand/BRAND.md` and decision 17 say: In, Maybe, Pass." |
| docs/product/07 | 2 | 2 | "Offer 3 options in Simple mode"; "a quick re-pick (In / Maybe / Pass on at most 3 places)"; "who said Maybe, Pass or Can't" |
| docs/product/11 | 6 | 4 | "New plan (Simple mode)"; "Cards with **In / Maybe / Pass**"; swipe "tap Maybe"; W3 "In / Maybe / Pass" |
| docs/product/13 | 2 | 1 | "Simple mode is the default (decision 36); the open vote ... runs In / Maybe / Pass (decision 17)"; "Maybe share" metric |
| docs/product/16 | 0 | 0 | Its G0 change is rule 9 (WhatsApp groups). It has no vote or plan-flow text, so the vote wording does not apply. |
| docs/product/17 | 1 | 1 | "pick or vote (one tap in Simple mode; In / Maybe / Pass in the open vote)" |
| plan/02 | 2 | 4 | "three votes, **In, Maybe and Pass**"; `mode` (`simple` default, `open`) |
| plan/03 | 1 | 1 | "pick or vote (one tap in Simple mode; In / Maybe / Pass in the open vote)" |
| plan/12 | 7 | 43 | GD-16 row (already amended) and the new open item GD-16a |

(Counts for 17 and plan/03 were taken after their last edit.)

2. N-1 to N-23 recommended answers that touch the group loop are reflected. Test: this table.

| N | Recommended answer | Applied where |
| --- | --- | --- |
| N-2 | Keep the proof marks P1 to P5 | 13: new "proof marks" section that points to plan/13 s2 and plan/12 10.2 and 10.3 |
| N-5 | The booking agent is in the beta, with the desk as fallback | 07 s4 intro; plan/03 s8 scope |
| N-6 | The open vote is in the beta, with Maybe | 04 (open vote), 11 (27, 28, W3, F-4a), plan/02 (vote values), 13 (Maybe share) |
| N-7 | WhatsApp 1:1 with Tilly in wave 4 | No text change needed: 07 s1 and 04 step 1 already describe the 1:1 chats. Timing belongs to plan/13. |
| N-9 | Paper pilot from 11 Dec, founder as the desk | 07 s4 intro; plan/03 s8 scope; plan/12 open item GD-17 (section 10.1 not yet updated) |
| N-12 | Tabs: Today, Explore, Plans, Activity, Me | 11 navigation and screen 8 |
| N-21 | Venue claims live in the beta | 07 s4 WhatsApp rules (a claim opt-in is a yes, still checked by the desk); 11 F-10 |
| N-22 | Contact matching at launch, hashed, at first use | 04 step 3; 11 screen 22 |
| N-23 | Plan group test on March beta weekends | 04 step 3 (WG-T) |
| N-1, N-3, N-4, N-8, N-10, N-11, N-13 to N-20 | Scope, dates, data, money, curator, buzz | Do not touch the group-loop spec. None applied. |

3. GD-16 to GD-18 are listed as open in plan/12. Test: section 11 now has a table "Open items for GD-16 to GD-18 (G0, 2 Dec 2026)" with rows GD-16a, GD-16b, GD-16c, GD-17 and GD-18. `git diff b4e373b -- plan/12-group-loop-build-out.md` shows 10 added lines and no other change.

4. docs/product/04 and plan/02 do not contradict each other on vote states. Quotes:
   - 04: "Three votes, as `brand/BRAND.md` and decision 17 say: In, Maybe, Pass." and "The database keeps room for a fourth value, **Love**; the app and web never offer it, and a stored Love counts as In."
   - plan/02: "The open vote and a quick re-pick offer three votes, **In, Maybe and Pass** (decision 17; GD-16's drop of Maybe reversed in decision 38). The schema stores `in`, `maybe`, `pass` and keeps `love` in the type for later; the app never offers Love and the engine counts a stored Love as In."
   - Both give the same winner order (most In, then fewest Pass, then most Maybe) and the same fit-score values (In 0.8, Maybe 0.55, Pass 0). In both, Simple mode stores a pick as an In. I removed the old `maybe` value from `plan_members.state`, where it was an RSVP state and clashed with the vote value.

5. The hand-over says `Status: finished` and is committed. This session commits and never pushes.

Known limits:
- **plan/12's body still says In and Pass only** (sections 1.0, 1.4, 1.5, 1.8 and 1.9), because the brief allowed only the open-items list in plan/12. Open item GD-16a records this and says `04` and decision 17 win until plan/12 is rewritten.
- **Two spec choices of mine for the founder or the review to confirm:**
  - Maybe breaks a tie after fewest Pass (winner rule step 4 in 04).
  - The quick re-pick also offers In / Maybe / Pass, with "most In wins; a tie keeps the current place" unchanged.
  I chose both so that every place friends vote on uses the three buttons of decision 17.
- In the fit score, the scaling for a member who has not voted (no stand-in vote) is left to G1 and says so.
- A venue claim with booking opt-in (N-21) counts as the venue's yes, but the desk still confirms the number (GD-18). This is my reading of how N-21 fits with GD-18.
- G0 tasks outside the files I could touch are not done:
  - the line in DECISIONS.md on decisions 4 and 13;
  - the legal-points hand-off to WG3 and the tester consent line;
  - briefs for G1 to G10.
- 07 still names the paid tier "Crew" (decision 19 renamed it Plus Group). This is not part of G0, so I left it.
- 16 still describes the paid vendor, which the zero-spend rule pauses. That is outside G0's rule-9 scope, so I left it.

What is left or risky: The orchestrator should add one line to DECISIONS.md for decisions 4 and 13 (GD-16b). A later plan/12 revision should fold in GD-16a and GD-17. Review should check the two Maybe choices above.

## Founder said
nothing
