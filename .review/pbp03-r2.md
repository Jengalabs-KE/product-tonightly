Round: 2
Findings: 3
Blockers: 0
Majors: 1

Reviewed: the fix diff `git diff a01315fa..origin/oracle/pbp03` (part fix2, tip `dfd78536`): `docs/product/22-habit-loop.md` (prerequisite 2 at :134 to :143, item 10 at :606, advocate question 8 at :637) and `.handover/pbp03-fix2.md`. Built code read on `origin/main` (`7cc048bb`); nothing changed. Round 1's minors are not listed again; none was made worse.

## Round 1's major (finding 1): partly fixed, not closed

Fixed: a missing answer and a "no" at sign-up now read as no; a withdrawal days before the send (Settings on Monday, ideas on Thursday) is covered, because the column must go false (or the profile be deleted) within 24 hours and Monday to Thursday is longer. `STATUS.md` is cited, the owner is one workstream, item 10 agrees, and advocate question 8 names the withdrawal case. Not fixed: a withdrawal less than 24 hours before the Thursday send. The new text allows it, and the gate test cannot catch it (finding 1 below). So the major stays open in a narrower form.

## Findings

1. [major] docs/product/22-habit-loop.md:141 (also :143, :637) A withdrawal less than 24 hours before the Thursday send still gets taste-ranked ideas, and the spec now allows it. The cell says "the 24-hour delay must never let a send **after those 24 hours** be taste-ranked", so a send inside the 24 hours may be. The same cell says "a withdrawal must stop taste ranking of the next Thursday's ideas", which contradicts it when the next Thursday is less than 24 hours away. Real case: a person turns "Personalised picks" off on Wednesday at 20:00; a 24-hour batch flips the column on Thursday at 20:00; `produceThursdayIdeas` calls `rankingIdeas` → `ranking.feed(..., 'this_weekend')` for the 16:00 send (`services/notify/src/producers.ts:148`, `config.ts:65`), which still reads `taste_profiles.personalisation = true` (`supabase/migrations/20261201120100_b25_02_search.sql:251,261`). The ideas are ranked by a taste the person has just withdrawn. This breaks the spec's own rules: "personal results only with the personalisation consent" (:168), the never list "personal alerts and reasons only with C-PER" (:228), and the queued plan row `pex31` ("Withdrawing consent gives the non-personal order in the next request", `plan/PLANSY-BUILD-PLAN-2026-12-03.md:839`). The 24 hours in the Settings words ("Off stops new learning and deletes your taste profile within 24 hours", `apps/mobile/src/features/settings/consents.ts:47`) are for **deleting** the stored profile, not for **using** it. The alert producers already read the latest consent row at once (`producers.ts:234`, `:308`, `producers/saved-place.ts:52`), so only the Thursday ideas lag. The gate test (:143) cannot catch this: "a person who withdrew C-PER, who gets popular-pick ideas the next Thursday" says nothing about timing, so a test that withdraws on Monday passes with a 24-hour batch in place. It also says nothing about a taste row, so a case with no taste row passes even if the "no" and the withdrawal never write the column. Advocate question 8 (:637) puts "within the 24 hours" to the advocate as if it were the accepted rule. Fix: in :141, say a withdrawal or a "no" stops taste ranking **from the next request** (`ranking.feed` reads the latest consent at call time, or the consent write sets the column false in the same transaction); the 24 hours apply only to deleting the stored profile; drop "after those 24 hours". In :143, give each of the three cases a taste row with weights (as onboarding's taste tiles make it), and add a timed case: "C-PER withdrawn one minute before the Thursday run; that run's ideas are popular picks". In :637, ask only whether the profile's deletion within 24 hours is enough, not whether use may continue that long.
2. [minor] docs/product/22-habit-loop.md:143 (also :606) The owner is "B37 ... One named row", but B37 is a workstream in `STATUS.md`, not a row in the build plan (`git grep B37` on the plan finds nothing). The plan already has a queued row for the `ranking.feed` part: `pex31`, "Consent is the switch: personalisation consent drives the ranking switch" (`plan/PLANSY-BUILD-PLAN-2026-12-03.md:839`), whose done-test is stricter than the spec's. The spec does not mention `pex31`, so two rows could build the same switch with different rules. Prerequisite 1 (:128) gives B37 a fallback ("or a new `pbp` row if B37 is closed; Nilay names it"); prerequisite 2 does not. Fix: name `pex31` as the row for the `ranking.feed` change and its test; name the row for the column default, the onboarding write and the 24-hour deletion (B37's note in `STATUS.md:926`, or a new `pbp` row Nilay names); say the gate opens when both are done. Make :606 match.
3. [minor] docs/product/22-habit-loop.md:143 The gate covers ideas and learned-signal alerts only. Other readers of the same column keep using a withdrawn profile until the column flips: the taste-neighbours job (`supabase/migrations/20261201120200_b25_03_feeds.sql:213`), the taste-embedding job (`20261201120300_b25_04_taste_embeddings_rights.sql:52,87,127`; "stops new learning" is promised at once) and the warehouse profile export (`20261130120000_b32_warehouse.sql:438`, P27). Today the :140 column write reaches all of them within 24 hours, so this holds only if the column write is built. If the owner relies on `ranking.feed` reading the consent instead (finding 1's fix), these readers would be left behind. Fix: say in :140 that the column write is required whatever `ranking.feed` does, and list these readers as following it.

## Attacks re-run (from the brief)

- **Withdrawal on Monday, Thursday's ideas:** covered (the column goes false within 24 hours, before Thursday 16:00).
- **A "no" at sign-up when onboarding writes the taste row:** covered. `ranking.set_onboarding_taste` (`b25_04:29`) inserts without setting `personalisation`, so with default false the row is false; :140 also requires a "no" to set the column false. The gate test should still give this case a taste row (finding 1).
- **A withdrawal less than 24 hours before the Thursday send:** not covered, and allowed by :141 (finding 1).
- **The gate test with three cases:** it can pass while the fault remains: untimed withdrawal, and no taste row required (finding 1).
- **One named owner row:** B37 is not a plan row; `pex31` is missing (finding 2).
- **Advocate question 8 covers withdrawal:** yes, but it frames 24 hours of continued use as accepted (finding 1).

## New wording checked against main (`7cc048bb`)

- `ranking.feed` reads only the column: right. `ranking.context` sets `c.personal` from `taste_profiles ... where t.personalisation` (`b25_02_search.sql:244-265`); the latest `ranking.feed` (`20261205130000_plfeeds_event_collections.sql:9,13`) still uses that context.
- `taste_profiles.personalisation` is `boolean not null default true` (`b08_02_reference_and_people.sql:130`). "Nothing sets the column to false": right; outside tests and fixtures, no code writes it (only the warehouse test at `services/warehouse/tests/test_integration.py:185`).
- The producers' `coalesce` reads: right. Both read the latest consent row (`order by c.at desc, c.created_at desc limit 1`) with a missing row read as granted, plus the column with a missing row read as true (`producers.ts:234,236`; `saved-place.ts:52,54`). `new_near_you` reads the latest consent (`producers.ts:308`) and inner-joins the taste row on `tp.personalisation` (`:304`). "A no already stops their alerts" holds.
- `STATUS.md:926`: "B37 with B25 and B14: ... C-PER's 'deletes your taste profile within 24 hours' are shown in Settings, but nothing deletes them on withdrawal yet". Quoted correctly.
- `apps/mobile/src/features/settings/consents.ts:47`: offNote "Off stops new learning and deletes your taste profile within 24 hours." Quoted correctly.
- Contradictions with the rest of the spec: the trigger table (:66), the consent table (:166, :168) and item 10 (:606) agree with the fix. :141 contradicts itself, the never list (:228) and `pex31` (finding 1).

## Rules

Repo `CLAUDE.md`: the fix is plain English and touches documents only. No secrets, personal data, hard-coded home paths or AI vendor or tool names. No workflow touched; `main` not touched.

## What ran

- `git diff --name-only origin/main...origin/oracle/pbp03`:
  ```
  .handover/pbp03-deep.md
  .handover/pbp03-fix1.md
  .handover/pbp03-fix2.md
  .handover/pbp03-rev1.md
  .handover/pbp03-rev2.md
  .review/pbp03-r1.md
  docs/product/22-habit-loop.md
  ```
  Documents only.
- `grep -c -i -E "claude|anthropic|openai|gpt|gemini" docs/product/22-habit-loop.md`: `0`.
- The paths the fix cites, `git ls-tree -r --name-only origin/main -- STATUS.md apps/mobile/src/features/settings/consents.ts services/notify/src/producers.ts services/notify/src/producers/saved-place.ts supabase/migrations/20261130100100_b08_02_reference_and_people.sql supabase/migrations/20261201120300_b25_04_taste_embeddings_rights.sql supabase/migrations/20261201120100_b25_02_search.sql`: all 7 listed, so all exist.
- `git grep -n -i "personalisation" origin/main -- services supabase apps packages ':!*.md'` to find every reader and writer of the column.
- `git grep -n "B37" origin/main -- plan/PLANSY-BUILD-PLAN-2026-12-03.md`: no match. `git grep -n -i "withdraw\|taste profile\|C-PER" origin/main -- plan/PLANSY-BUILD-PLAN-2026-12-03.md`: line 839, `pex31`.
- No code test applies to a document change; none was run.

Tests: pass (document checks above: documents only, cited paths exist, vendor-name count 0)
Verdict: fix needed
