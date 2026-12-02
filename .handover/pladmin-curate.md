Status: finished

Model and effort I ran as: sonnet (Sonnet 5.5), effort high

**Read this first.** One "Done when" line is NOT met: the existing queue browser flow (and my new browser test) were not run, because this cloud session has no Docker and so no local Supabase (sign-in, REST, mail inbox). The new browser spec is typechecked, linted and its page markup is checked by render tests, but it has never been clicked through. Someone with the local stack must run the two commands under "Tests run".

What I did:
- Built the curator's collections screen (`/collections`, `/collections/[id]`): list of the 12, start, open, search and add a venue (refused with the reason; by-hand rules ticked), remove, preview, publish, unpublish. The database (`private.admin_collection_*`) enforces every rule; the screen only previews them.
- Queue: a link to Collections, and a read-only "Discovery" panel under the queue (open finder alerts, last 7 night reports).
- Tests: 73 for this part (33 unit, 40 database) plus one browser spec; the console's own 21 unit and 99 database tests still pass.

Files changed:
- apps/admin/src/collections/sql/b21_02_collections.sql (the SQL: see "What is left" 1)
- apps/admin/src/collections/{toml,defs,rules,contract,run,actions,data}.ts, CollectionForm.tsx
- apps/admin/app/(console)/collections/page.tsx, collections/[id]/page.tsx
- apps/admin/app/(console)/queue/page.tsx (link and panel), queue/DiscoveryPanel.tsx, queue/discovery.ts
- apps/admin/test/collections/{vitest.config.ts, harness.ts, collections.unit.test.ts, collections.db.test.ts, pages.unit.test.tsx, queue-discovery.unit.test.ts, queue-discovery.db.test.ts}
- apps/admin/e2e/collections.config.ts, collections-setup.ts, collections-publish.spec.ts
- .handover/pladmin-curate.md

Tests run and result (stand-in database: plain Postgres 16 with PostGIS and pgvector and small Supabase shims; all migrations applied except B25's, whose `sparsevec` needs a newer pgvector than this machine has, and B46/B26 follow-ups that need B25; B26's own migration was applied with a stub `ranking.norm`):
- `pnpm --filter @tonightly/admin typecheck`: pass (no output after `tsc --noEmit`)
- `pnpm --filter @tonightly/admin lint`: pass (no output after `eslint .`)
- `pnpm --filter @tonightly/admin build` (next build): pass, `/collections` and `/collections/[id]` in the route list
- `pnpm --filter @tonightly/admin test` (console's own unit tests): `Test Files 2 passed (2)`, `Tests 21 passed (21)`
- `pnpm --filter @tonightly/admin test:db` (console's own database tests, base state): `Test Files 4 passed (4)`, `Tests 99 passed (99)`
- `pnpm --filter @tonightly/admin exec vitest run -c test/collections/vitest.config.ts --project unit`: `Test Files 3 passed (3)`, `Tests 33 passed (33)`
- `pnpm --filter @tonightly/admin exec vitest run -c test/collections/vitest.config.ts --project db`: `Test Files 2 passed (2)`, `Tests 40 passed (40)` (each file in one rolled-back transaction; nothing left behind)
- NOT RUN (needs local Supabase + `pnpm dev` on 5186): `pnpm --filter @tonightly/admin e2e` (existing queue keyboard flow, F-11 and the 60-items check) and `pnpm --filter @tonightly/admin exec playwright test -c e2e/collections.config.ts` (the new publish flow). I changed the queue page (a link, and a panel that shows a clear message instead of failing if its tables are missing); I did not touch the queue item page or the keyboard bench.
- Base failures: none.

Self-check against the brief:
- Adding a venue whose check is missing or older than the re-check days is refused with the reason. TRUE: database tests `refuses a venue nobody has checked, with the reason` (exact message "venue refused: no person has checked it yet"), `refuses a check older than the collection's re-check days, and says how old` ("its last check was 20 days ago, and this collection needs a check within 14 days"), `accepts a check inside the window, and the window is each collection's own` (13 days ok at 14, 20 days ok at 30). The screen shows the same sentence before the click (`pages.unit`: `tells the curator why a venue cannot join`); a parity test proves the screen's sentences equal the database's for 36 venue/collection pairs.
- Adding a venue that breaks a 'never' rule is refused. TRUE for the never rules the venue's own fields can show: `big-table never takes a walk-in-only venue`, `family-saturday never takes an 18+ venue or one whose main business is alcohol`, `after-work never takes a club`. The rest of the never rules (and every must) are things a person asked or saw (for example "venues that refused groups in the check call"): the curator must tick each one, the database refuses the add without them, and the audit row keeps which ones were ticked (`the rules no field can show must each be confirmed...`).
- A collection below its minimum cannot be published. TRUE: `a collection below its minimum cannot be published` ("too few venues to publish: 4 of at least 5"; still unpublished, no audit row). Also: publish re-checks every member at that moment (`a member whose check has run out since it was added stops the publish, by name`, and a closed member), and removing a venue from a live collection below its minimum takes it down at once (`removing from a published collection below its minimum...`).
- Staff without the curator role cannot publish or unpublish. TRUE: `ops/moderator/member/suspended cannot publish or unpublish` (forbidden, state unchanged, no audit row); founder can. The screen is a 404 for ops and moderator (`pages.unit`), and the door refuses them before the database (`the door` unit test).
- Publish writes the publish date and an audit row; unpublish hides it from the feed table. TRUE: `publish at the minimum writes the publish date and one audit row` (published_at set to now, one `admin.collection.publish` row with the curator as actor). `unpublish needs a reason, clears the publish date, writes an audit row and hides the collection from the feed`: the feed table is `curated_collections where published` (what B25's feed functions read); a non-staff reader sees it while published and not after, staff still see it. Limit: B25's own feed functions could not be loaded here, so I tested the table they read, not their output.
- The existing queue keyboard flow still passes (existing e2e, pasted). NOT PROVEN, see the top. What I know: the keyboard flow lives in queue/[id] and `QueueBench`, which I did not change; the list page only gained a link and a panel.
- Your tests cover each line above: yes, names above.
- Every admin action keeps the audit trail: six new `admin.collection.*` actions each write one `audit_log` row in the same transaction (define, start, add, remove, publish, unpublish; the automatic unpublish writes its own row marked `automatic`).

Known limits:
- The browser tests were never run (see top). The auto-mode safety check refused my attempt to build a local stand-in for sign-in, so I stopped there rather than work round it.
- The two events collections (live music, big dates 2027) are not filled here: the feed reads `place_id` only, and the brief says only checked venues. The screen lists them as "From the events feed".
- "Checked" is `places.last_verified` (the console sets it when a curator edits or publishes a place). The top-500 checklist CSV is not read by the console.
- `prefer`, `spread` and `publish_by` are shown to the curator but not enforced. Order of venues is the order added; no reorder control (the feed ranks them itself).
- The founder must load the rules once (button on `/collections`, action `collection.define`, founder only) before anyone can start a collection; the rules live in `app_config` so a curator cannot loosen them. The reader for collections.toml handles only the file's present shape and stops with a line number on anything else.
- A takedown on a venue is only checked by the database (the screen's preview cannot see it); the add then fails with "a takedown request covers it".
- Removing a venue never waits: if the collection's rules are missing it still works, and a live collection then comes down.

What is left or risky (lines for files this part may not touch; the integrator or the owner does these):
1. `supabase/migrations`: copy `apps/admin/src/collections/sql/b21_02_collections.sql` unchanged to `<stamp>_b21_02_collections.sql` after `20261202170000_b21_01_admin_actions.sql`. It adds `curated_collections.slug` and `.published_at` (+ a unique index) and 11 `private` functions; the six actions are executable by `service_role` only, nothing is granted to app roles. `apps/admin/scripts/db-apply.sh` then loads it by its name. Run the pgTAP coverage file (001) on merge.
2. `apps/admin/src/contract/admin.ts`: `import { collectionActions } from "../collections/contract.ts";` and add `...collectionActions,` to `adminActions` (same shape on purpose). Then B09 serves `POST /admin/actions/collection.*` like the others; until then the screen has its own door (`src/collections/run.ts`, same checks, same API path) and the local stand-in works as it is. After that the door in run.ts can go.
3. `apps/admin/test/db/rights.test.ts`: once item 2 is in, `dummy()` needs six entries or typecheck and the test fail: `"collection.define": { definitions: [] }` (use one valid rule object), `"collection.start": { slug: "none" }`, `"collection.add": { collectionId: id, placeId: id, confirmed: [] }`, `"collection.remove": { collectionId: id, placeId: id, reason: R }`, `"collection.publish": { collectionId: id }`, `"collection.unpublish": { collectionId: id, reason: R }`. (That test lists every `private.admin_*` function against the contract: with item 1 and not item 2 it fails on `admin_collection_add`. I saw exactly that when I left my SQL in my scratch database.)
4. `apps/admin/src/lib/roles.ts`: add `collections: { path: "/collections", title: "Collections", roles: ["curator", "founder"] }` to `SCREENS`, so it shows in the side menu and `requireStaff("collections")` can replace the manual check. Until then the way in is the "Collections →" button on the queue page.
5. `apps/admin/vitest.config.ts` and `package.json`: add the `test/collections/**` includes (or point `test` at `test/collections/vitest.config.ts`), and scripts `test:collections` and `e2e:collections` (`playwright test -c e2e/collections.config.ts`). The playwright config's `testDir` is `./specs`, so my spec has its own config.
6. `apps/admin/README.md`: a row for the Collections screen under "How it is built", a "collections: curator, founder" line under "Who can do what", and the two test commands. `ops/handbook/CURATOR-HANDBOOK.md` and `ops/collections/README.md` step 4: the console steps (founder loads rules; Start; search; tick each by-hand rule; Publish needs the minimum; Unpublish needs a reason; a closed or opted-out venue is removed the same day).
7. Queue follow-ups, which README items I took and left:
   - Taken: none of the README's "Stubbed, or waiting for others" or "Asks for other owners" sits inside `queue/` (they are the contracts package, the API door, takedown replies, sign-in, MFA, the gateway, and the writers of the one queue). Instead I took the B26 follow-up in STATUS.md ("list open `discovery_alerts` and the night reports") as the panel under the queue, and added the link to Collections.
   - Left, with the reason: set `candidates.match_id` on publish (a change to `private.admin_publish_candidate` in b21 part 1: a migration); show `evidence.notes` and `evidence.where` (needs `QueueBench` and `src/lib/queue.ts`: shared files); "ask the organiser" still only copies a message (QueueBench); showing B02's `discovery_queue` (README ask 6: B26 should write into `candidates`); the vendor-switch and cost items (sources and cost screens, not the queue).
8. Not for this part but seen: B25's migrations need pgvector 0.7 or newer (`sparsevec`); this machine has 0.6, so they cannot be loaded here.

Blocked on (only if blocked): not blocked.

## Founder said
nothing
