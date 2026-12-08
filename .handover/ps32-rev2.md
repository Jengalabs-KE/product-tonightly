# Hand-over: ps32 rev2 (review round 2)

Status: finished
Model: opus, effort: high
Branch: claude/ps32-rev2-a1-sme3q4 (from origin/oracle/ps32 at 84f16f7)
Report: `.review/ps32-r2.md`. 4 findings, 0 blockers, 0 majors. Tests: pass. Verdict: minors only.

## Round 1 majors

1. Kept-Take photos on account deletion: fixed in doc 23 (honest "today" vs target, P7 must-builds, open question 7). Code claims checked and true. `docs/legal/01:143` still says "no name or photo" with no "not live yet" mark: rated minor (finding 4), because the notice is a draft and doc 23 now flags it.
2. Labelled paid Take: fixed (doc 23 lines 31, 39).
3. Unbuilt photo lines in legal 03 and 04: fixed (03:32, 04:38, 04:39, 04:66).
4. Moderation reusing `unset`: fixed on paper (separate `hidden_by_report`, P9 tests). Three minor weak spots in the new hold design (findings 1-3): the doc contradicts itself on where the flag lives, the hold is keyed per Take, and a re-upload at a new path shows at once while the report is open.

## Check output

```
$ git diff --name-only 1d400aa67a4fe6b10a88db12c6617ee77597d2b4 84f16f70
.handover/ps32-fix1.md
docs/legal/03-venue-terms.md
docs/legal/04-community-rules.md
docs/legal/07-consent-wording.md
docs/product/23-review-integrity-and-photo-consent.md

$ grep -n -i "not live yet" docs/legal/03-venue-terms.md docs/legal/04-community-rules.md
docs/legal/03-venue-terms.md:32:- **Photos.** ... **(From P2 step 2.4; not live yet: today there is no venue photo route, only the web mock, and the credit line is not shown. Do not publish this line until it is built.)**
docs/legal/04-community-rules.md:38:- **People in your photos.** ... **(From P2 step 2.4; not live yet: today nobody is asked who is in a photo.)**
docs/legal/04-community-rules.md:39:- If you are in someone's photo and did not agree, use **Report**. ... **(From P2 step 2.4; not live yet: today a report can only target a whole Take, and a `personal_data` report hides it only when its text holds a phone number.)**
docs/legal/04-community-rules.md:66:| Photo of a person who did not agree | Photo hidden at once on report (from P2 step 2.4; not live yet) | Within 24 hours (`docs/product/23`) |

$ grep -n -i "paid" docs/product/23-review-integrity-and-photo-consent.md
9:- `docs/business/06-tiers-and-pricing.md`: "Money never buys trust." ... Paid placement is always marked "Promoted".
11:- `docs/product/07-ai-concierge-and-agents.md` and `docs/product/22-habit-loop.md` (paid placement row): ...
12:- `docs/product/05-feeds-and-ranking.md`: undisclosed paid lists lead to removal.
22:**The rule.** No payment, plan, promotion, deal, gift or request changes **which** Takes or reviews show, ... Paid placement is a separate, labelled card. ...
28:| **Venue plans** (Pro, Premium, any later tier) and booking fees | ... | Paid tools that do not touch reviews (`10-venue-side.md`). |
31:| **Creator payments** | Stay hidden. A paid creator list without a "Paid partnership" label is removed (`05`). A Take written for money is removed whatever label it carries, and is never kept in a Takes list or a rating. | A creator **list** (`05`) with a clear "Paid partnership" label. There is no labelled paid Take. |
39:**What the reader sees.** ... Paid creator lists carry "Paid partnership" (never a Take). ...
138:| R1 | Money never changes which Takes show or their order | ...
143:| R6 | Paid creator content is labelled | Not enforced yet (creator lists are not built). | ...

$ grep -n -i -E "not enforced|hidden_by_report" docs/product/23-review-integrity-and-photo-consent.md
117:| **Moderation hide (own state)** | A separate flag on `take_media`, `hidden_by_report` ...
118:| **Flag survives edits** | `updateTake` rewrites the photo list (`takes.ts:312-321`). It must keep the flag ...
123:| **Report** | ... sets `hidden_by_report` on that photo at once ...
134:"Not enforced yet" means no code or test checks it today. Checked against the code on 8 Dec 2026.
142:| R5 | ... Gift disclosure is not enforced yet. ...
143:| R6 | Paid creator content is labelled | Not enforced yet (creator lists are not built). ...
144:| P1 | ... Credit display not enforced yet. ...
147:| P4 | ... | **Not enforced yet.** ...
148:| P5 | ... | **Not enforced yet.** ... sets `hidden_by_report` on the photo at once ...
150:| P7 | ... | **Not enforced: kept-Take photos stay public, and test 012 checks that they do.** ...
151:| P9 | A moderation hide cannot be lifted by the author | **Not enforced yet.** ...
```

(Long lines shortened with "..." here; full lines are in the files.)

File references added by the fix exist: `apps/api/src/worker/handlers.ts`, `apps/api/src/modules/takes/{moderation,takes,views}.ts`, `supabase/migrations/20261130101800_b08_19_review_deletion.sql`, `supabase/tests/012_deletion_test.sql`, `docs/legal/05-takedown-policy.md`, `docs/product/10-venue-side.md`. Cited line numbers match. (Pre-existing, not from the fix: row P3 cites `photos.test.ts`, which is not in `apps/api/src/modules/takes/`.)

## Founder said

(nothing)
