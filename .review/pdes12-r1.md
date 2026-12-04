# Review: pdes12 (Plansy admin console polish), round 1

Reviewed: `git diff origin/main...origin/oracle/pdes12` at tip e6068d45 (merge base 85061070; main now at 5f50a40d).
Commits reviewed: d8ddf56 to 4288995 (fix1 build), b890170 (fix1 merge), 7d8ad7a and cb16b27 (old review),
8ae4919 and 77841da (fix1b), e6068d4 (fix1b merge). Files: every file in the diff (25 screen files under
`apps/admin/app`, `globals.css`, `layout.tsx`, `src/components/{Empty,Nav,QueueBench,TodayGroups}.tsx`,
`today-groups.ts`, `src/server/data.ts`, `e2e/shots*`, `test/unit/polish.test.tsx`, `vitest.config.ts`, `package.json`,
`pnpm-lock.yaml`, the before images). Judged against `docs/design/FIX-SPEC-2026-12-04.md` section pdes12 at 1288fd5e
(branch oracle/plansy-design-audit-mac). The earlier r1 (14 findings, 7 majors) was read before this file replaced it.

## Was round 1 earned (decision 144 (6))

- Definition of done with a test per edge case: the build brief is not in the repo, so I could not see it. The spec's
  Acceptance list is there, and the fix1b hand-over maps each old major to a test. Taken as met.
- Full tests and lint with output pasted: yes at package level (admin test 41, collections unit 33, typecheck, lint).
  The e2e and shots did not run (no Docker); that is old major 7, still open below.
- Self-check against the brief with known limits: yes, in `.handover/pdes12-fix1b.md`.

## Old majors against fix1b

1. Today in three cards: **fixed.** `src/components/today-groups.ts:36-61` has "Needs a person" (queue, claims,
   moderation, takedowns), "Data health" (sources, quality, discovery), "Bookings and agents"; `TodayGroups.tsx:10-19`
   wraps each in a card and shows "All clear" with a tick when every visible tile is 0. The three new counts in
   `src/server/data.ts:107-122` are gated by `canOpen("sources" | "quality" | "queue")`, which match the read policies
   (`sources_staff_read` any staff; `admin_quality_by_area` curator, ops, founder; `discovery_alerts_staff_read` curator,
   ops, founder). A moderator gets none of them, so no role leak. The tick uses `--success`, not `success-text` (see 3).
2. Selected nav `primary-soft` with `primary-text`: **fixed.** `app/globals.css:47`. Dark values are #1D2747 fill and
   #93B2FF text (`packages/ui-web/dist/v2.css:145-146`): no solid or pastel pill.
3. No visible "Tonightly": **fixed.** `QueueBench.tsx:159` now says "Hello, this is Plansy."; my own
   `git grep -i tonightly -- apps/admin` (less `@tonightly/` and `tonightly.test`) finds only code names: env and
   container names, the `tonightly.source` setting, the README branch name. The unit test at
   `test/unit/polish.test.tsx:43` now scans every app and src file.
4. Places opens on the 50 last edited: **fixed.** `src/server/data.ts:228-229` orders `updated_at` descending when there
   is no name and no listing; `places/page.tsx:13` always loads. Not covered by a database test, and costly at scale
   (finding 8).
5. No "X1" to "X11": **fixed.** `src/components/Nav.tsx:18` renders only the badge. Left-over `.nav .code` CSS (finding 11).
6. Header no tint, rows 48/56, capsules: **fixed in CSS, unseen.** `globals.css:87-89` (no fill, 48 rows, `:has()`
   rule for 56), `globals.css:115` (999px radius, 34 min height), `:120` (44 hit via `::after`), `:122` ghost. Never
   looked at in a browser; the `:has()` rule misses `td.small` cells (finding 12).
7. Shots and checks at 1280 and 1440, empty and full queue: **still open** (finding 2).

## Findings

Round: 1
Findings: 13
Blockers: 0
Majors: 2

1. [major] `apps/admin/app/globals.css:129` Main has moved: pui29 (ad6fffa) adds `.p2 .field { height: 52px; display: flex; align-items: center; padding: 0 16px; background: var(--fill) … }` to the kit's v2.css, which the console loads whole (`app/layout.tsx:3`). The console's `.field` (88 uses on 19 files: sign-in, queue filter, every edit form) has lower or equal weight, so once main is merged every label sits beside its input in a 52 px grey box, textareas overflow it, and the queue toolbar's 200 by 40 target is lost. The console's own guard catches it: run against main's kit, the check at `test/unit/polish.test.tsx:96` returns `["field"]` (it returns `[]` on this branch). `git merge-tree` shows no text conflict, so nothing stops the merge. Suggested fix: merge main into oracle/pdes12 (or rebase the part on it), rename the console's `field` class (for example `admin-field`) everywhere, and re-run the unit tests; better still, see finding 4.
2. [major] `apps/admin/e2e/shots/shots.spec.ts:12` Old major 7 is still open. The spec's acceptance is screenshot-based (Today with three cards and "All clear", queue filter on one line at 1440 and a clean wrap at 1280, no violet in dark), and none of it has been seen: `docs/design/fix-2026-12-04/pdes12/` does not exist, the fix1 after images were deleted, the e2e and shots never ran on the fix1b code, and old majors 2 and 6 are CSS-only. Suggested fix: on the server (Docker), after finding 1, run `pnpm --filter @tonightly/admin e2e` and `shots`, commit the JPEGs (under 150 KB each) to the spec folder, and paste the pass lines.
3. [minor] `apps/admin/app/(console)/queue/page.tsx:70` The spec said to start on base v2 roles and swap once pui29 merged; it has merged. "Mine" is still a bare checkbox, not the kit `Switch` sm (old finding 8, partly done), and the "All clear" tick uses `--success` (`globals.css:76`), not the now-available `--success-text`. Suggested fix: swap to `Switch` (with a hidden input, since the filter form is a plain GET form) and `--success-text`, `--focus`, `--primary-fill` where the spec names them.
4. [minor] `apps/admin/app/layout.tsx:3` Old finding 9 still true: tokens come from the phone kit's built `@tonightly/ui-web/v2.css`, not `@tonightly/tokens/v2/tokens.css` as the spec says. Every kit change now restyles the console (finding 1 is the first case), and `test` and `dev` need `ui-web` built first. Suggested fix: import the tokens file and only the `.p2-system` theme rules, and drop the `@tonightly/ui-web` dependency.
5. [minor] `apps/admin/src/components/ActionForm.tsx:55` Old finding 10 still true: an `ActionForm` with no variant is a filled Cobalt button, so Claims, Moderation and the Bookings desk can show several primary buttons on one screen (System rule 7). Suggested fix: default to `plain` and mark the one main action per screen `primary`.
6. [minor] `apps/admin/e2e/shots/shots.spec.ts:74` The "empty queue" shot filters on a made-up category, so it shows the filtered line "No items match these filters…", not the plain empty-queue state the spec asks for. Suggested fix: shoot the empty state with a role or a seed that leaves the queue truly empty, or add both shots.
7. [minor] `apps/admin/src/components/today-groups.ts:53` "Sources paused" is an alert tile counting every `paused` source, including the ones the vendor market switch pauses on purpose (b27, `20261203122700_b27_01_vendor_import.sql:248`). With review text switched off in one market, Data health is red for good and never shows "All clear". Suggested fix: count only breaker or error pauses (or drop `alert` on this tile) and say which in the label.
8. [minor] `apps/admin/src/server/data.ts:229` Places now sorts every place by `updated_at` on each open, and there is no index on `places.updated_at` (only name, search, category, city and area indexes), so the bulk world fill makes this a full scan. Today also now runs the `admin_quality_by_area` aggregate over all places on every load (`data.ts:114`). Suggested fix: an index on `places (updated_at desc)` in a part that owns migrations, and a cheaper duplicate count for Today.
9. [low] `apps/admin/app/(console)/places/page.tsx:12` `searching` reads the raw `sp.q` but `placeSearch` trims it: a search of only spaces lists the 50 recent places without the line that says so. The table shows "Checked" (`last_verified`), not the edit time, so the newest-edit order cannot be seen. Suggested fix: trim before the test; show an "Edited" column on the recent list.
10. [low] `apps/admin/src/components/Empty.tsx:405` Old finding 13 still true: the spec's empty row has a glyph and text; `EmptyRow` and `EmptyLine` have no glyph, `collections/[id]/page.tsx:271` and `places/[id]/page.tsx:155` still use a bare muted paragraph, and the candidate line (`collections/[id]/page.tsx:221`) is built inline. Suggested fix: add a small neutral glyph and route those lines through the components.
11. [low] `apps/admin/app/globals.css:48` The `.nav .code` rules (lines 48-49) style nothing now that the codes are gone. Suggested fix: delete them.
12. [low] `apps/admin/app/globals.css:89` The 56 px rule matches `td .small` (a child) but Places marks the cell itself (`td.small`), so it never fires there; rows still grow with their content, so it is cosmetic. Suggested fix: `td.small, td .small`, checked in a shot.
13. [low] `apps/admin/.gitignore:6` Old finding 14 still true: `e2e/shots/shots.spec.ts` sits in an ignored folder and was force-added. Suggested fix: un-ignore `e2e/shots/*.spec.ts` in a part that owns `.gitignore`.

Tests: pass
Verdict: fix needed

## Tests run (targeted, each under `timeout 900`)

- `pnpm install --frozen-lockfile --config.strict-dep-builds=false`: done, exit 0.
- `pnpm --filter @tonightly/ui-web build`: pass, exit 0.
- `pnpm --filter @tonightly/admin test`: pass, "Test Files 3 passed (3) / Tests 41 passed (41)".
- `pnpm --filter @tonightly/admin exec vitest run -c test/collections/vitest.config.ts --project unit`: pass, "Tests 33 passed (33)".
- `pnpm --filter @tonightly/admin typecheck` (`tsc --noEmit`): pass, no output.
- `pnpm --filter @tonightly/admin lint` (`eslint .`): pass, no output.
- The kit-clash check from `polish.test.tsx:96`, run by hand against main's `packages/ui-web/src/v2/v2.css`: `["field"]` (fails after merge); against this branch: `[]`.
- Not run: `e2e` and `shots`. `docker ps` fails ("no such file or directory" on the Docker socket), so there is no local database stack. Nothing was seen in a browser: the cards, the nav in dark, the 48/56 rows, the capsules and the filter row at 1280 and 1440 are all unseen.

## Conflicts with main

`git merge-tree --write-tree origin/main origin/oracle/pdes12` gives a clean tree (7303cec7), no text conflicts. Main's
changes to the kit (pui29, pui06, pex40) do change the console after merge: finding 1. No `main` changes, secrets,
personal data, hard-coded paths or workflow changes in the diff.
