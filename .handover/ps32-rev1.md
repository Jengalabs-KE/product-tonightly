# Hand-over: ps32 rev1 (review round 1)

Status: finished
Model and effort: Opus 5.5, high
Branch: claude/ps32-rev1-a1-o8hjxo (from origin/oracle/ps32 at 85a3284b)
Report: `.review/ps32-r1.md`. Verdict: fix needed (0 blockers, 4 majors, 6 minors, 2 lows). Tests: pass.

## Round 1 earned (decision 144 (6))

- Build "Done when" with a check per line: yes. The review brief copies it, and `.handover/ps32-build.md` lines 6-13 give a result for each check.
- Check results in the build hand-over: yes (lines 6-13).
- Self-check and known limits: yes (self-check lines 14-21, known limits lines 22-26, risks lines 27-31).
- No code changed, so no test suite was expected. Round 1 was earned.

## Build "Done when", line by line

- The document says paid placement and money never change which Takes or reviews show: **holds** (section 1, line 22). But see finding 2 (a labelled paid creator Take is allowed and so shows) and finding 10 (user tiers and booking weight are not covered).
- It covers venue photo credit and takedown, no recognisable people without consent, and removal on request: **holds** (sections 2.2 to 2.4). Gaps are findings 1, 7, 8 and 9.
- It specifies the Takes photo consent field with its default and says it is not built: **holds** (line 99: default `unset`, "Not built yet"). Spec flaws are findings 4, 5, 6 and 11.
- The index lists the new document: **holds** (`docs/product/00-INDEX.md:26`).
- Venue terms, community rules and consent wording each carry the matching rule: **holds**. But 03 and 04 state as live what is not built yet (finding 3), and C-PHO and 04 disagree with doc 23 on an unanswered photo (finding 5).
- No code, migration or workflow changed: **holds** (name-only output below).

## Checks run (output)

`git diff --name-only origin/main...origin/oracle/ps32`
```
.handover/ps32-build.md
docs/legal/03-venue-terms.md
docs/legal/04-community-rules.md
docs/legal/07-consent-wording.md
docs/product/00-INDEX.md
docs/product/23-review-integrity-and-photo-consent.md
```

`grep -n -i "paid" docs/product/23-review-integrity-and-photo-consent.md`
```
9:- `docs/business/06-tiers-and-pricing.md`: "Money never buys trust." No tier changes star ratings, review order, the organic list, "checked today" status or the AI's group pick. Paid placement is always marked "Promoted".
11:- `docs/product/07-ai-concierge-and-agents.md` and `docs/product/22-habit-loop.md` (paid placement row): never in Tilly's picks, a group's shortlist, a trending list, a good-for chip or an alert's ideas.
12:- `docs/product/05-feeds-and-ranking.md`: undisclosed paid lists lead to removal.
22:**The rule.** No payment, plan, promotion, deal, gift or request changes **which** Takes or reviews show, their **order**, their **score** or whether they are **removed**. That covers our own Takes, vendor review excerpts and third-party ratings on a place page. Paid placement is a separate, labelled card. It never sits inside reviews and never feeds a rating.
28:| **Venue plans** (Pro, Premium, any later tier) and booking fees | Change star ratings, review order, which Takes show, "New on Plansy", the removed-reviews notice, or any badge. | Paid tools that do not touch reviews (`10-venue-side.md`). |
31:| **Creator payments** | Stay hidden. A paid list or Take without a "Paid partnership" label is removed (`05`). | A creator list with a clear "Paid partnership" label. Paid creator Takes do not count in the Plansy rating. |
39:**What the reader sees.** Venue replies carry a "From the venue" label. Promoted cards carry "Promoted". Paid creator content carries "Paid partnership". When we remove Takes for fraud, the place page says so for 90 days with no names (`06`).
136:| R1 | Money never changes which Takes show or their order | By design only: ... | ... |
141:| R6 | Paid creator content is labelled | Not enforced yet (creator lists are not built). | With creator lists. | A test that an unlabelled paid list cannot be published. |
```
(Line 136 is shortened here; the full line is in the document.)

`grep -n -i -E "credit|takedown|identifiable" docs/product/23-review-integrity-and-photo-consent.md`: 19 matching lines: 5, 16, 33, 49, 54, 58 ("### 2.2 Venue photos: credit and takedown"), 62, 63, 66 ("### 2.3 No identifiable person without consent"), 68, 78, 79, 81, 89, 114, 142, 145, 149 and 155.

`grep -n -i "consent field" docs/product/23-review-integrity-and-photo-consent.md`
```
97:## 3. The consent field on Takes photos
99:**Status: the consent field is a specification only (default `unset`). Not built yet.** P2 step 2.4 builds it (`plan/19`). No code or migration is written here.
145:| P4 | No identifiable person without consent; the consent field | **Not enforced yet.** ... |
```

`grep -n "23-review-integrity" docs/product/00-INDEX.md`
```
26:| `23-review-integrity-and-photo-consent.md` | T32: money never changes which Takes or reviews show; photo sources, credit and takedown; no identifiable people without consent; the Takes photo consent field (spec for P2 2.4); where each rule is enforced. |
```

Link and file check: every path the new text names exists. That covers `docs/business/06`, `docs/product/03`, `05`, `06`, `07`, `08`, `10`, `22`, `docs/legal/00`, `04`, `05`, `07`, `plan/17`, `plan/19`, `supabase/migrations/20261130100600_b08_07_takes_social_messaging.sql`, `apps/api/src/modules/takes/{contract,takes,views,moderation}.ts`, `apps/api/src/modules/takes/test/photos.test.ts`, `services/trust/src/weight.ts`, `apps/web/app/(venue)/_mock` and `supabase/tests/012_deletion_test.sql`. The cited IDs H14, K14, G11, G12, K11 and G6, the ODPC order of 4 Feb 2026, and venue-terms promises 2 and 3 all exist.

## Enforcement table, checked against the code

R1, R3, R4, R5, P1, P2, P3, P6 and P8 match the code. R2 is worded wrongly: weights come from the proof-of-visit level and account age, and trust is applied later (finding 10). **P7 is wrong** (finding 1, major). Kept-Take photos are not deleted, and test 012 checks that they are not.

## Account deletion with kept Takes (brief item 6)

`private.delete_account(..., keep_takes => true)` sets `author_id` to null and keeps the `take_media` rows. It queues the user's folder with `from_table 'users'`. The worker sends that row to the `avatars` bucket, so the `takes` bucket keeps the files. A reader of the former-user Take gets each photo with a working signed link, its dish tag, and a `path` that starts with the deleted user's ID. `supabase/tests/012_deletion_test.sql:127-131` checks that these photos are kept. This is a code and design gap from before ps32, but doc 23 describes it wrongly.

## Notes for the fixer (not findings)

- `docs/product/00-INDEX.md` also does not list 20, 21 and 22. That was already so; ps32 did not cause it.
- P2 step 2.4 in `plan/19` is a small Sonnet step ("Free photos"). Doc 23 loads it with the consent column, migration, photo-level reports, venue photo route, credit display and a deletion fix. Nilay may want that split.

## Founder said

Nothing.
