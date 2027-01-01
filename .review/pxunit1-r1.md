# Review pxunit1, round 1 of 1: the small tests in tests/unit are in the normal run

Reviewed commit: 2612212ca (the pxunit1 branch) against 7b08572ae (its base) and origin/main at 7aa5d5ce9
Blockers: 0
Majors: 0
Minors: 7 (all but #2 are on main too; #2 is a gap in the new hand-over, and no line of code is wrong)

`main` is an older commit of the same line, so nothing on `main` is lost by this branch.

## What was checked

1. **The normal run shows a red test.** From a fresh copy and a fresh install, `pnpm test:unit` is green. With one test
   broken on purpose, root `pnpm test` stops with exit 1, and so does `pnpm check`. Both name the broken test.
   All 19 test files in `tests/unit` start.
2. **No test is weaker, skipped or looser.** Only `visible-name.test.ts` changed: four storage keys are allowed, each as
   written and in its own file. Trial lines were put in the reviewed copy and in the base copy, in the same places.
   Both caught the same trial lines:
   - The old name in a sentence, in six files: a web screen, a phone screen, the message templates, and three of the
     four files that got a new allowed key. Red each time.
   - A near copy of a key in its own file, a key in another file, and a key pattern in a wrong form. Red each time.
   - "cocktails", "beer", "Sundowner" and "Happy hour" in a phone screen, the web place page, the public site and a
     notification file, none of them in the list. Red each time.
   - "Have a drink at the bar" in a phone settings file: **not caught**, in both copies. See minor 3.
   - The place page was taken off the list. It no longer has any of the words, and it goes red if one comes back.
3. **The four storage keys are never shown.** Each was followed from where it is made to every use. They are only
   written, read, compared and removed. None reaches a screen, a message, an error text or the privacy page.
4. **The store answers.** Each row of sections 2 and 3 was read beside the code. **Each is so.** Among them: no built-in
   browser, no purchase code, no advert, no game of chance, no matchmaking, nobody asked an age, and a voluntary "I'm
   under 18". The two files newly in the list change no answer: one holds the plan kinds, to check a kept plan; in the
   other the words are in a code comment. The three lists of places kept out hold the same 20 kinds.
   Three facts in section 4, which the answers rest on, are a little wider than the code: minors 4, 5 and 6.
5. **The list of test files that no run takes is not whole.** See minor 2. Every test file in git was compared with what
   each package's `test` script collects: 1,079 are run, and about 400 are not (helper scripts
   counted in). Most of those are in the list.

The other changes are sound. The newly included tests in ranking, ui-web and admin are green and need no database. The
WhatsApp service builds now and did not before; the file left out of the build is still checked for types.

## Findings

1. **Minor, main too**, the repository's rules file, rule 11 (line 27). The short command that sessions run before a push does not pick the
   tests package. Trigger: put the old name in one phone screen; the command picks only the phone app and the notify
   service, so `tests/unit` does not run. Root `pnpm test` does show it. The hand-over says the same of `check.yml`
   (its row 1), but not of this command.
   Smallest fix: add "and always `pnpm test:unit`" to rule 11. It takes about 11 seconds.
2. **Minor, new in the hand-over**, `.handover/pxunit1.md`, "Test folders that no root run takes". Missing from the list:
   - `infra/jobs/test.sh`, `infra/jobs/systemd/test-systemd.sh`
   - `infra/monitoring/test.sh`, `test-backup.sh`, `test-restore-shm.sh`
   - `infra/staging/test-front-door.sh`, `test-staging.sh`
   - `apps/site/tests/e2e` (two files), `apps/web/app/(venue)/_e2e/f10.mjs`
   - `apps/mobile/src/features/night/e2e/walk.mjs`, `apps/mobile/src/features/plan/e2e/walk.mjs`
   - `tests/prototype-ops/ops-fix1.check.cjs`

   Smallest fix: add these lines to the list when the branch lands.
3. **Minor, main too**, `tests/unit/store-age-rating.test.ts:13`. The word list has "drinks" but not "drink", "alcohol",
   "pub" or "bars". Trigger: "Have a drink at the bar" in a screen that is not in the list stays green. Today
   `apps/site/src/components/sections/Promises.astro:24` says "bars" and is not in the list. The shared screen parts in
   `packages/ui-web` and `packages/ui-native` are not looked at either.
   Smallest fix: `\bdrinks?\b|\balcohol|\bpubs?\b|\bbars and\b`, then add the files it finds to the list.
4. **Minor, main too**, `packages/ranking/src/engine/nightlife.ts:67-75`, beside doc 27 line 114 ("Offers: none on
   alcohol, and none from bars"). The rule knows drinks by a list of words. Trigger: an offer from a restaurant called
   "2-for-1 margaritas", "Half-price mojitos" or "Free Guinness" is not seen as a drinks offer, so it can be shown, and
   sent to a person who saved the place. A wine bar filed under food is not seen as a bar here, as only the main
   category is read.
   Smallest fix: add the common cocktail and beer names, and pass the subcategory to `isNightlife`.
5. **Minor, main too**, `apps/web/app/(consumer)/events/page.tsx:40` and
   `apps/mobile/src/features/explore/TomorrowScreen.tsx:35`, beside doc 27 line 109 ("Club nights only under the Drinks
   or Nightlife filter"). These two screens look only at an event's main category. Trigger: an event filed under
   "events" with the kind "night-club" shows by default here, while the feeds leave it out.
   Smallest fix: use the shared `isNightlife` rule in these two lists when nothing is asked for. Not for the events on
   one bar's own page.
6. **Minor, main too**, wording in `docs/product/27-store-age-rating.md`:
   - Line 125: the test named there compares two of the three lists. The third is held by
     `services/ingest/tests/test_kept_out.py`. Name both.
   - Line 115: an event at a bar can also be sent to a person who often goes there, not only to one who saved it.
   - Section 4 has no row for New plan, which offers "Drinks" and "Night out" as the last choices (dinner is chosen
     first).
7. **Minor, main too**, `apps/web/app/(consumer)/terms/page.tsx:66`, `apps/site/src/pages/terms/index.astro:65`. The
   terms say venues can pay for promoted spots. None is built, so the store answer "No ads" is so today, but a store
   reader may see the two side by side.
   Smallest fix: take the line out until such spots exist. The words are the founder's to decide.

**Why 4 and 5 are not majors:** the brief makes an answer for a store that is not so a major. What is ticked in both
forms says alcohol is in the app, and it stays so with these two. They are facts behind the answers, they are on main,
and this branch does not touch them. They do matter before "Infrequent" is chosen, so they come first among the rows.

Tests: pass

    reviewed, fresh install, pnpm test:unit        Test Files  19 passed (19)              Tests  172 passed (172)     exit 0
    one test broken, root pnpm test                Test Files  1 failed | 19 passed (20)   Tests  1 failed | 172 passed (173)   exit 1
    one test broken, root pnpm check               Test Files  1 failed | 19 passed (20)   Tests  1 failed | 172 passed (173)   exit 1
    base 7b08572ae, tests/unit                     Test Files  2 failed | 17 passed (19)   Tests  2 failed | 170 passed (172)
    reviewed + trial lines, the two word tests     Test Files  2 failed (2)                Tests  2 failed | 11 passed (13)
    base + trial lines, the two word tests         Test Files  2 failed (2)                Tests  2 failed | 11 passed (13)
    ranking, newly included                        Test Files  1 passed (1)                Tests  20 passed (20)
    ui-web, newly included                         Test Files  2 passed (2)                Tests  21 passed (21)
    admin claims, newly included                   Test Files  1 passed (1)                Tests  45 passed (45)
    admin collections, newly included              Test Files  5 passed (5)                Tests  47 passed (47)
    WhatsApp service build                         base: stops (TS6059)   reviewed: 1 successful, 1 total

All trial lines were in scratch copies outside the repository. In this container the package manager's launcher could not
be started by turbo, so the first try stopped before any test. A link to its program in the scratch copies solved it. The
hand-over reports the same. It is not caused by this branch.

Not checked:
- The whole of root `pnpm test` to its end, and every test that needs a database. That includes the two that hold the
  lists of kept-out places and the one for the website's fixed lists; they were read, not run.
- The data: which offers, events and photos a real build holds. The look in section 4 of doc 27 is still needed.
- The stores' own pages and the wording of their questions.
- The counts the hand-over gives for whole packages, the one test it saw fail once, and the Python and shell tests.
- `check.yml` was read, not run.

Verdict: yes, it may land.

## Ready rows

| Source | File | Finding | Severity |
| --- | --- | --- | --- |
| pxunit1 round 1, #4 (main too) | `.review/pxunit1-r1.md`; packages/ranking/src/engine/nightlife.ts:67 | The drinks-offer rule goes by a list of words. An offer that names a cocktail or a beer brand, or one from a bar filed under food, is not seen. Fix before "Infrequent" is chosen: add the names, and read the subcategory too. | minor |
| pxunit1 round 1, #5 (main too) | `.review/pxunit1-r1.md`; apps/web/app/(consumer)/events/page.tsx:40; apps/mobile/src/features/explore/TomorrowScreen.tsx:35 | The two plain event lists look only at the main category, so a club night filed under "events" shows by default. Fix: use the shared `isNightlife` rule in these two lists when nothing is asked for. | minor |
| pxunit1 round 1, #1 (main too) | `.review/pxunit1-r1.md`; the repository's rules file, rule 11 (line 27) | The short command before a push does not run tests/unit when a screen changes. Fix: add "and always `pnpm test:unit`" to rule 11. | minor |
| pxunit1 round 1, #3 (main too) | `.review/pxunit1-r1.md`; tests/unit/store-age-rating.test.ts:13 | The word list misses "drink", "alcohol", "pub" and "bars", and the shared screen packages are not read. Fix: add the words, then the files they find. | minor |
| pxunit1 round 1, #2 | `.review/pxunit1-r1.md`; .handover/pxunit1.md | The list of test files that no run takes misses seven shell tests in infra and six page scripts. Fix: add them. | minor |
| pxunit1 round 1, #6 (main too) | `.review/pxunit1-r1.md`; docs/product/27-store-age-rating.md:115, :125 | Three small wordings: the test for the third list, events at a bar a person often goes to, and no row for New plan. | minor |
| pxunit1 round 1, #7 (main too) | `.review/pxunit1-r1.md`; apps/web/app/(consumer)/terms/page.tsx:66; apps/site/src/pages/terms/index.astro:65 | The terms speak of promoted spots that do not exist yet, while the store answer is "No ads". The founder decides the words. | minor |
