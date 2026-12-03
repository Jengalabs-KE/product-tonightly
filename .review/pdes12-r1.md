# Review: pdes12 (Plansy admin console polish), round 1

Reviewed: `git diff 85061070...b890170a` (oracle/pdes12 against main), the builder's hand-over `.handover/pdes12-fix1.md`,
and the after screenshots in `docs/design/admin-polish-2026-12-04/after/`. Judged against
`docs/design/FIX-SPEC-2026-12-04.md` at 1288fd5e: the `## pdes12` section, the System rules and the file-ownership list.

Round 1 was earned in form: the hand-over has a definition of done, a self-check, 40 unit tests and package-level lint,
typecheck and test count lines (the turbo line could not start in the builder's container and is named as not run).
But the self-check ticks the builder's own brief, not the spec's pdes12 target and acceptance list, and several
spec items were not built (findings 1 to 7).

What is good: the name is "Plansy admin" in the title, sidebar, sign-in and package description; v2 Paper and Cobalt
colours apply in light and dark with no hex in `globals.css`; sub-heads are sentence case; the "Mine" label no longer
collapses at 1440; every empty table now has a line saying what comes next; Today hides groups a role cannot read.
No personal data, secrets, hard-coded paths or workflow changes in the diff.

Round: 1
Findings: 14
Blockers: 0
Majors: 7

1. [major] `apps/admin/src/components/today-groups.ts:43` Today is not grouped as the spec says. The spec asks for three cards: "Needs a person" (queue, claims, moderation, takedowns), "Data health" (sources, quality, discovery) and "Bookings and agents", each showing its tiles as `stats({tiles:true})`, with an all-zero card showing "All clear" and a `success-text` tick. The build has "Checking and publishing", "Requests and reports" and "Running the product"; moderation and takedowns sit apart from the queue; there is no Data health group and no source, quality or discovery tile at all; groups are headings over loose tiles, not cards; the calm line has no tick and reads "All quiet" for one group. Suggested fix: regroup to the spec's three names and members, add the Data health counts to `homeCounts` (sources needing attention, quality, open discovery alerts), wrap each group in a card, show "All clear" with the tick, and update the unit tests.
2. [major] `apps/admin/app/globals.css:47` The selected nav item is a solid Cobalt pill. The spec says `primary-soft` fill with a `primary-text` label, no solid pill. In dark it renders as a pastel light-blue pill with dark text (`after/01-today-dark.jpg`, `02b-queue-bottom-dark.jpg`), which System rule 12 forbids ("no white pill and no pastel button"). The unit test at `test/unit/polish.test.tsx:61` pins the solid pill. Suggested fix: `background: var(--primary-soft); color: var(--primary-text)`, and change the test to match.
3. [major] `apps/admin/src/components/QueueBench.tsx:159` "Tonightly" is still shown in the console. The ready-made message staff copy and send to organisers starts "Hello, this is Tonightly." (it leaves the company under the old name); `app/(console)/claims/page.tsx:23` says "owner on Tonightly"; `app/(console)/staff/page.tsx:47` says "a Tonightly account". The spec's first acceptance item is "No Tonightly anywhere in the console (`git grep` in `apps/admin`)", and System rule 9 says Plansy in every visible string. The name test (`polish.test.tsx:44`) only searches for "Tonightly admin", so it passes. Suggested fix: rename the three visible strings, and make the test search visible strings for "Tonightly" (allowing `@tonightly/` package names, `tonightly.test` fixture emails and script container names).
4. [major] `apps/admin/app/(console)/places/page.tsx:12` Places still opens empty until you type. The spec target says "Places opens on the last 50 edited places instead of blank". The build adds a line "Search by name to see places" instead (`after/03-places-light.jpg`). Suggested fix: with no name and no listing, load the 50 most recently edited places (newest first) and show them in the same table.
5. [major] `apps/admin/src/components/Nav.tsx:20` The sidebar still shows "X2" to "X11" beside the screens (every after shot). The spec says: show the real shortcut in a `kbd` hint only if one exists, else remove. These codes are screen IDs, not keys. Suggested fix: stop rendering `s.code` in the nav (keep the badge counts).
6. [major] `apps/admin/app/globals.css:80` The table and button targets are not met. Table headers keep a `surface-2` tint (`th { background: var(--soft) }`); the spec says "no tint; 12 semibold sentence case text-muted; rows 48 (56 with a second line)", and the unit test at `polish.test.tsx:62` pins the tint. Buttons keep an 8 px corner (`globals.css:106`); the spec says buttons are capsules (`sm` 34 with a 44 hit in tables, `ghost` for quiet toolbar actions). Suggested fix: drop the header fill, set row heights, make buttons pill-shaped, and update the tests.
7. [major] `apps/admin/e2e/shots/shots.spec.ts:13` The screenshot set cannot tick the spec's acceptance. The spec's States ask for 1280 and 1440, an empty queue and a full queue (50 rows); acceptance asks "at 1280 wraps cleanly". Only 1440 was shot, there is no empty-queue shot, and the filter-row check runs only at 1440. There is nothing in `.shots/pdes12/`, and the 390 web width the review brief names is missing. The folder is `docs/design/admin-polish-2026-12-04/`, not `docs/design/fix-2026-12-04/pdes12/` (System rule 12). Phone 393 and 320 do not apply to a staff console. Suggested fix: add a 1280 project (light and dark) with the filter-row wrap check, an empty-queue shot (a role or filter that returns no rows), and move the shots to the spec's folder.
8. [minor] `apps/admin/app/(console)/queue/page.tsx:71` The queue filter row is not the spec's toolbar: "Mine" is a checkbox, not the kit `Switch` sm; Kind and Reason stretch across the row instead of 200 wide at 40 tall; "Filter" is a filled neutral button, not `ghost` (`after/02-queue-light.jpg`). The kit has no `Switch` on this base yet, so the checkbox is a fair stand-in, but the hand-over does not say so. Suggested fix: fixed 200 px selects, a ghost Filter, and a note to swap to the kit Switch when pui29 lands.
9. [minor] `apps/admin/app/layout.tsx:3` The tokens come in through `@tonightly/ui-web/v2.css` (the phone kit's built `dist/` file), not `@tonightly/tokens/v2/tokens.css` as the spec says. This pulls in the phone kit's 17 px body, button reset, focus ring and `.empty` rule, which `globals.css` then has to fight, and it makes a bare `pnpm --filter @tonightly/admin dev` or `test` fail until `ui-web` has been built. Suggested fix: import `@tonightly/tokens/v2/tokens.css` and the `.p2-system` theme rules the console needs, and drop the `@tonightly/ui-web` dependency.
10. [minor] `apps/admin/src/components/ActionForm.tsx:55` Every `ActionForm` without a variant is a filled Cobalt button, so Claims, Moderation and the Bookings desk can show several primary buttons on one screen (System rule 7, one primary per screen). The builder names this as a known limit, and none of those screens were shot. Suggested fix: make `plain` the default and mark the one main action per screen `primary`.
11. [minor] `apps/admin/test/unit/polish.test.tsx:61` The unit tests lock in choices the spec rejects (the solid nav pill, the tinted header) and the name test is narrower than the acceptance item (see 2, 3 and 6). A spec-correct fix will fail these tests. Suggested fix: rewrite those assertions to the spec's target when fixing 2, 3 and 6.
12. [low] `apps/admin/app/globals.css:37` Sub-heads are 14 px; the spec says Footnote 600 (13/18). Suggested fix: 13 px.
13. [low] `apps/admin/app/(console)/collections/[id]/page.tsx:271` The spec's empty row has a glyph and text; the lines have no glyph. Two lines still use a bare muted paragraph (`collections/[id]/page.tsx:271`, `places/[id]/page.tsx:155`) and the candidate line (`collections/[id]/page.tsx:221`) is built inline, not taken from the one `EMPTY` list the hand-over describes. Suggested fix: add a small neutral glyph to `EmptyRow` and `EmptyLine` and route the three lines through them.
14. [low] `apps/admin/e2e/shots/shots.spec.ts:1` The file sits in a folder `apps/admin/.gitignore` ignores (`shots/`), so it was added with `git add -f`. The next edit there is easy to lose. Suggested fix: un-ignore `e2e/shots/*.spec.ts` in a part that owns `.gitignore`.

Tests: pass
Verdict: fix needed

## Tests run (diff only, each under `timeout 900`)

- `pnpm install --frozen-lockfile --config.strict-dep-builds=false`: done; lockfile up to date.
- `pnpm --filter @tonightly/ui-web build` (needed: the admin now imports its built `dist/v2.css`): pass, "Wrote dist/tokens.css, dist/styles.css and dist/v2.css".
- `pnpm --filter @tonightly/admin exec vitest run test/unit/polish.test.tsx`: pass, "Test Files 1 passed (1) / Tests 19 passed (19)".
- `pnpm --filter @tonightly/admin typecheck` (`tsc --noEmit`): pass, no errors.
- Not run: the admin e2e and `pnpm shots` (need the local database stack and a seeded preview, which this session does not have), the full suite and the turbo line (not asked for in a review).

The tests pass, but they pass on choices the spec rejects (finding 11), so a pass does not mean the spec is met.
