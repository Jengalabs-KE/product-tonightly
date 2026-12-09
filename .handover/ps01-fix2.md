Status: finished
Model and effort I ran as: sonnet, medium
What I did: Added one five-part account rule to plan/18 section 2e (venue or business accounts on the seed list only; skip `| personal`; no private accounts; no feed or follow lists; handle kept only for venue accounts, hashtags keep tag and counts).
Then made the Business Discovery row, the Instaloader row, the 2e guardrail table (pages, store, provenance), and the section 1, 3, area and 2.14 lines agree with it.
Files changed: plan/18-free-source-plan.md, .handover/ps01-fix2.md
Wiring files touched: none
Tests run and result:
- git diff --check b872b1e...HEAD: pass (no output)
- git diff --name-only b872b1e...HEAD: plan/18-free-source-plan.md and .handover/ps01-fix2.md only
- grep -n -i -E "personal|private|feed|follow list|creator|provenance" plan/18-free-source-plan.md: hits read; lines 129, 134, 142-146, 150-152 carry the rule; the other hits (partner feeds, news feeds, personal phone number or M-Pesa till) are unrelated.
Self-check against the brief:
- Venues or businesses only, person's creator account excluded: line 142 "a venue or a business. A creator account that is a person ... is not read"; also rows 129 and 134.
- Personal skipped, private never read, feed and follow lists never read: lines 143 "skip any account marked `| personal`", 144 "never reads a private account, even one Nilay follows", 145 "never reads Nilay's feed, his follow lists".
- Provenance: 2e table row "Source tag and provenance" and line 146: handle only for a venue or business account; hashtag keeps tag and counts.
- Business Discovery row (line 129) carries the same rule.
- Step 2.3 grep hits each read; no line still allows a person's account to be read or handle kept.
Known limits: Rule is stated in the plan only; the job code and seed file are not changed.
What is left or risky: The seed file header (services/discovery/config/seeds/nairobi-ig-accounts.txt) says "business or creator accounts only"; it should say "venue or business accounts only (a creator account that is a person is marked `| personal`)". It was off limits for this part.

## Founder said
nothing
