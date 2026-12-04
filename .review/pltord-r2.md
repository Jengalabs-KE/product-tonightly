# Review: pltord, round 2

Reviewer: fresh review session, opus, effort high. Not the builder, not round 1's reviewer.
Reviewed: only the fix2 diff on `oracle/pltord`, `git diff fa24bf0d 014aee26` (`apps/api/test/contract/plans-lifecycle.test.ts`
and `.handover/pltord-fix2.md`). Part hand-over: `.handover/pltord-fix2.md`. Round 1: `.review/pltord-r1.md`.

Round: 2
Findings: 1
Blockers: 0
Majors: 0
1. [minor] apps/api/test/contract/plans-lifecycle.test.ts:538 "nothing to pick" can pass for the wrong reason once the world's places stop reaching the search. With the area now private to each world, the test gets "nothing" either because the friend's age limit rules out all five (what it means to test) or because none of the five was in the search's results at all (the area check then leaves no candidate). The second can happen on a long-reused database: with no words, the search only scores the 2,000 places nearest its start point (`ranking.search`, browse branch, `limit 2000`), and `seedTagged` puts the six at a fixed spot that every other `seedTagged` caller shares. Measured here after four runs of this file: 104 of 184 Nairobi place documents are at least as near the start point (city centre, 36.8219 -1.2921) as the farthest of the six. Each run of the file alone adds about 46. The whole suite adds more (not measured). Past 2,000, the other four "Let Tilly pick" tests fail loudly ("expected a proposal, got nothing"), so the suite still shows the problem, but this one test passes. The hand-over's known limits name the search weights, not this cap. Suggested fix (tests only): at the end of "nothing to pick", declare the friend 18+ and expect a proposal from `w.places` (as the limit-breaking test already does), which proves the five were candidates; optionally move the six to the city's start point after seeding so growth elsewhere cannot push them out of the 2,000.
Tests: pass
Verdict: minors only

## Round 1's findings

- Major (hiding every live place, area rule untested): **fixed.** The blanket `update public.places set listing_status = 'hidden'` is gone. Each world gets its own made-up area and a decoy in a second made-up area, and the first test fails when the area condition in `tilly-pick.ts` is removed (output below). The decoy is a strictly better fit than the five, so the failure does not depend on luck: it sits at the same spot as the first of the five (same travel), carries the same liked tag (same taste), and books by WhatsApp (bookability 0.85 against walk-in 0.6, group weight 0.1, so +0.025 on the score). `choosePicks` takes the top score (ties by id), so whenever the area rule is missing, the decoy or another file's better place is picked, and either one fails `expect(w.places).toContain(p.place.id)`. `ranking.refresh_places` is called for the decoy after the booking change.
- Minor (`wiring2.test.ts:94`, drain batch 100 against 200): out of fix2's scope, not counted, not expected fixed. Unchanged.
- Low (the hide never undone, trigger fired for every live place): **fixed**, since the hide is gone. No statement in the describe block touches another file's rows: every update names the test's own user or place ids. The new `afterAll` checks that every place live before the block is still live.

## Tests I ran

Scratch database: `public.ecr.aws/supabase/postgres:17.6.1.054` in a local container named `supabase_db_tonightly`,
port 54422. Stand-ins in the scratch `postgres` database only: `realtime.messages` (partitioned), `realtime.send`,
`realtime.topic`, `auth.jwt`, and the `public`, `file_size_limit`, `allowed_mime_types` columns on `storage.buckets`.
Local socket login for `supabase_admin` set to trust inside the container so `scripts/test-db.sh` runs. All 58
migrations applied. Built `@tonightly/geo` and `@tonightly/huddle-engine` first (their entry is `dist/`). Every run
from `apps/api`, wrapped in `timeout 900`, with
`TEST_DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:54422/tonightly_api_test`. Code: `014aee26` (same test
file as `54f04597`; `git diff 54f0459 014aee2` touches only the hand-over).

1. Rebuilt database, `npx vitest run test/contract/plans-lifecycle.test.ts`: `Test Files  1 passed (1)`; `Tests  22 passed (22)`
2. `TEST_DB_REUSE=1`, same command: `Test Files  1 passed (1)`; `Tests  22 passed (22)`
3. Decoy check, area condition removed from `tilly-pick.ts` (line 157), `TEST_DB_REUSE=1`, `-t "Let Tilly pick"`, twice:
   ```
   × "Let Tilly pick" shows one place, stores nothing, and one tap makes a locked shape D plan
   × limit-breaking pick: a place that breaks anyone's limit is never offered, and is refused at the tap
   × nothing to pick: a plain message and no plan
   AssertionError: expected [ …(5) ] to include '27cffdbf-a0c4-4b25-b626-5cd172180f6d'
     > expect(w.places).toContain(p.place.id);
   Test Files  1 failed (1)
        Tests  3 failed | 2 passed | 17 skipped (22)
   ```
   (second run: same three failures, `3 failed | 2 passed | 17 skipped (22)`). On this reused database the outside pick was another test's WhatsApp place ("Test Place …", Woodley/Kenyatta Golf), not the decoy: it outscored the decoy, which fails the test just the same.
4. Decoy alone: rebuilt database, area condition still removed, only the first test (`-t "shows one place, stores nothing"`), so only the six places were live:
   ```
   × "Let Tilly pick" shows one place, stores nothing, and one tap makes a locked shape D plan
   AssertionError: expected [ …(5) ] to include '3298401c-5291-487d-a37c-448be9bab8e3'
   Test Files  1 failed (1)
        Tests  1 failed | 21 skipped (22)
   ```
   That id is the decoy: `whatsapp | Madeup 9d7ca929 | Made-up pick-kilimani-05c2d6d2 …`, 6 live places in the database. So the decoy by itself makes the first test fail, every time the area rule is missing.
   Then `git checkout -- src/modules/plans/tilly-pick.ts`; `git status --short` empty. Never committed.
5. `TEST_DB_REUSE=1`, full file, twice more: `Test Files  1 passed (1)`; `Tests  22 passed (22)` both times.

Not run: the whole apps/api suite (the brief forbids it). I rely on the builder's pasted counts (point 7 below).

## Points checked

1. Decoy: see round 1's major above. The first test fails every time without the area rule, not only when ranking happens to choose the decoy: the decoy always outscores the five, and any other outside place that outscores the decoy fails the test too.
2. Areas by geography: nothing makes the decoy count as inside the chosen area or a seeded place fall outside it. `seedTagged` sets `area_id` explicitly; the place trigger (`private.place_set_city_area`) fills `area_id` from the polygon only when it is null; the search filters `p.area_id = any(area_ids)` and `tilly-pick.ts` filters `area_id = $areaId`, both by column, never by polygon. The two areas of a world share one polygon, but no query compares polygons. Note: the six sit about 31 km from their area's polygon (places at 36.81 -1.268, polygon at 36.6 -1.45). Nothing reads that today. Only `ranking.context` uses a polygon (as start point, and only when a plan id is sent, which Tilly's pick does not). The box is far from every place on purpose, so a later insert with no area cannot land in a made-up area; no test seeds a place there (grep).
3. First page on a reused database: in this session, for all 11 worlds of runs 1, 2 and 5, the six were positions 1 to 6 of a 31-row page. Their score was 0.844; the best other place scored 0.565. With no words, other places score at most about 0.40 quality + 0.30 distance = 0.70, since only the six carry the organiser's liked tag (taste 0 for every other place). So ranking cannot push them off the page. Being in the scored pool at all is the limit: see finding 1.
4. Other "Let Tilly pick" tests: still test what they did. Limit-breaking: within the area, four of five are 18+ only, so only `places[4]` fits (the decoy is out of area). Forged pick: `other` is still one of the five. Nothing to pick: all five 18+, friend not declared (see finding 1 for the wrong-reason pass). Expiry: unchanged. The organiser's liked tag and consent are the same for all six places, so the engine's taste part does not tell them apart.
5. Rows left for later files: per world, two areas named `Madeup <8 hex>` (city Nairobi, the far box), one style tag `pick-<label>-<8 hex>`, six live places (one more than before: the decoy), place tags, and one consent and one taste profile for that run's new organiser. No other test looks areas up except by real names (`Westlands`, `Karen`); the new tags and areas have unique names; consents and taste rows belong to users made in this test. The builder's two whole-suite runs passed with them.
6. The consent explanation holds. `private.taste_profile_consent_copy` sets `taste_profiles.personalisation` from the latest `personalisation` consent row (no row counts as no). `ranking.context` reads taste only where `t.personalisation` is true. Without it every place gets the neutral taste 0.5 and the six compete with all places on quality and distance alone, which can go either way between runs. Checked here in a rolled-back transaction: after adding a "no" consent row, `personalisation` and the search's `personal` flag both read false.
7. Hand-over counts: run 1 and run 2 both `Test Files  48 passed (48)` and `Tests  513 passed | 15 expected fail (528)`. 513 + 15 = 528, and 48 files and 528 tests match round 1's totals. They were taken on 54f04597; the merged head 014aee26 has the same test file. The file alone gives 22 tests, as in my runs.
8. Rules: only the test file and the hand-over changed, no product code, no `main` change. Commits by `jenga-cloud`, no AI vendor or assistant names or credit lines in commits or code. Names are made up (Wanjiru, Halima, "Made-up …", "Madeup …"). No secrets, client or personal data, no hard-coded paths. No assertion removed or loosened, no test skipped.
