Status: finished
Model and effort I ran as: fable, medium
What I did: Put the proven fix into the collections browser spec (waits for this click's audit row; allows a cold page compile).
Changed the rights test so the service key may also run the six collection actions, and only those.
Ran the database tests with and without the collections SQL: red before with the SQL, green after both ways.

Files changed:
- apps/admin/e2e/collections-publish.spec.ts
- apps/admin/test/db/rights.test.ts
- .handover/pladmin-fixg.md (new)

Wiring files touched: none

Tests run and result:
Database used: a throwaway Postgres 16 in this cloud container (port 54422) with PostGIS 3.4 and pgvector 0.6 from apt,
and my own small stand-ins for Supabase roles, auth, storage, vault and realtime (not committed). 40 of the 43
migrations loaded. B25's first file loaded with `sparsevec` swapped for `text`; the other three B25 search files did
not load (they need pgvector 0.7 or later). Two databases: `fixg_plain` (no collections SQL) and `fixg_coll`
(`apps/admin/src/collections/sql/b21_02_collections.sql` loaded with psql).

- `pnpm --filter @tonightly/admin test:db`, without the collections SQL, before my change: pass.
  `Test Files  4 passed (4)` / `Tests  99 passed (99)`
- `pnpm --filter @tonightly/admin test:db`, WITH the collections SQL, before my change: FAIL (the red run, same as the server's).
  ```
  FAIL  |db| test/db/rights.test.ts > rights > the app roles can call no admin function; the service key can call only the actions
  AssertionError: private.admin_collection_add(uuid,uuid,uuid,text[]): expected true to be false // Object.is equality
   ❯ test/db/rights.test.ts:92:32
   Test Files  1 failed | 3 passed (4)
        Tests  1 failed | 98 passed (99)
  ```
- `pnpm --filter @tonightly/admin test:db`, WITH the collections SQL, after my change: pass.
  `Test Files  4 passed (4)` / `Tests  99 passed (99)`
- `pnpm --filter @tonightly/admin test:db`, without the collections SQL, after my change: pass.
  `Test Files  4 passed (4)` / `Tests  99 passed (99)`
- `pnpm --filter @tonightly/admin exec vitest run -c test/collections/vitest.config.ts` (on `fixg_plain`, the clean one): pass.
  `Test Files  5 passed (5)` / `Tests  78 passed (78)`
- `pnpm --filter @tonightly/admin typecheck`: pass (`tsc --noEmit`, exit 0).
- `pnpm --filter @tonightly/admin lint`: pass (`eslint .`, exit 0).
- NOT RUN here: both Playwright suites (no Supabase stack in the cloud; the brief says they are not a gate here). No CI was run.

What the database says about the service key, with the collections SQL loaded (read with `has_function_privilege`):
- service key may run: `admin_collection_define`, `_start`, `_add`, `_remove`, `_publish`, `_unpublish` (the six in `collectionActions`).
- service key may NOT run: `admin_collection_def`, `_manual_keys`, `_member_ids`, `_never_check`, `_problems`,
  `admin_venue_key`, `admin_venue_opted_out`. So the opt-out check is not granted to the service role; the test stays
  as strict as before for it. Nothing to report there.
- anon and authenticated: false for all 13.

Escalated major (e2e never run): now has run evidence, from the server, not from this session. Quoted from the brief's
context pack (hand-overs of earlier server attempts on jenga-cloud, 3 Dec, not on GitHub):
- `pnpm --filter @tonightly/admin e2e`: `13 passed (3.0m)`; `playwright test -c e2e/collections.config.ts`:
  `5 passed (56.8s)` (attempt fixe, unchanged code).
- Attempt fixf first saw 1 collections spec fail (audit row read too early, then a 5 s page timeout on first dev
  compile), applied the spec diff that is now in this branch, then `5 passed (51.0s)`.
I did not re-run either browser suite here and I could not read those server hand-overs myself; I only quote them.

Self-check against the brief:
- "The spec waits for this click's audit row and allows a cold page compile": met. The diff of
  `collections-publish.spec.ts` is the context pack's diff, line for line (45 s title wait; `clickedAt`; `expect.poll`
  on the audit row for 15 s). Typecheck and lint pass. Browser proof is the server run quoted above, not a run here.
- "With the collections SQL loaded, the rights test passes (red before)": met. Red and green runs pasted above.
- "Without it, the rights test still passes": met. Pasted above.
- "No `admin_%` function is callable by anon or authenticated": met. The assertion `expect(f.app, f.sig).toBe(false)`
  is unchanged and runs for every `private.admin_%` function, in both databases.
- "The hand-over quotes the browser run evidence for the escalated major and is pushed": met (this file).

How the rights test reads now: expected `service` = the function name is in `adminActions` or `collectionActions`.
"Every action function exists" is still checked on `adminActions`. The six collection functions must all exist only
if at least one of them is present.

Known limits:
- The database is a stand-in, not the real Supabase stack. Rights on `private.admin_%` come from the repo's own
  migrations (default privileges, revokes and grants), so I expect the same result on the real stack; the server run
  already showed the same red line.
- The test matches by function name, not by full signature. A second function with an action's name and other
  arguments would be allowed for the service key. This was already so before my change.
- The browser spec change is not run here (see above).

What is left or risky (open minors, not in this part):
- url and domain opt-outs are matched as raw substrings.
- A test name says "by name" but opts out by id.
- Ops pause and owner handover are refused as opt-outs.
- An opt-out after publish stays featured.
- The screen preview has no opt-out flag.
- Fixture phone `+254700000000`.
- This session's branch name starts with `claude/` because the orchestrator assigned it; `CLAUDE.md` (decision 146)
  says such branches are renamed when merged.

## Founder said
nothing
