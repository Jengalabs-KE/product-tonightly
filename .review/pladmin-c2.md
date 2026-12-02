Check: 2
Fixed: 1
Still open: 1
Tests: pass

What this check read: only the round 2 fix, `.handover/pladmin-fix2.md` and commit a9f94cb
(`git diff a98c16e a9f94cb`: `apps/admin/src/collections/sql/b21_02_collections.sql` and
`apps/admin/test/collections/collections.db.test.ts`), against the two majors in `.review/pladmin-r2.md`.

## The round 2 majors

1. Major 1 (the existing queue keyboard e2e and `e2e/collections-publish.spec.ts` never run, no output
   pasted): STILL OPEN. The fix did not try it; its hand-over says so (no Docker or Supabase stack in its
   container). The "Done when" line "the existing queue keyboard flow still passes (existing e2e, pasted)"
   is still not met. Fix: on jenga-cloud with the local Supabase stack and `pnpm dev` on 5186, run
   `pnpm --filter @tonightly/admin e2e` and the collections spec, and paste the output in a hand-over.
   Nilay should be told: a targeted check leaves one open (decision 144).
2. Major 2 (opt-out check misses outside ids): FIXED, with tests. New `private.admin_venue_opted_out(place)`
   matches `discovery_optouts` `place_ids` and venue-scope `source_optouts` against our id and every
   `place_external_ids.external_id` of the place, lower-cased on both sides, as the importer's `_opted_out`
   does. Both add and publish use it (through `admin_collection_problems`). Test: "refuses a venue opted out
   by an outside id (the Google place id the discovery takedown writes)", with a Google-style id on both
   lists.

Round 2 minor 3 (same lines) is also fixed for names, and for domain, url and handle opt-outs on the source
list: names now use `private.admin_venue_key` (unaccent, non-alphanumerics to one space, trimmed), the same
as the importer's `venue_key`. Test: "matches names the way the importer does ...".

## What the fix broke

Nothing I found. All 78 collections tests pass (the 76 from round 2 plus the 2 new ones). The new
security-definer function is not executable by `anon` or `authenticated` (the foundation's default
privileges revoke it). The file still loads when B25 has not created `unaccent` (it creates it itself).

## New, from the fix (minor, goes to OPEN-ITEMS.md, does not start a round)

- [minor] apps/admin/src/collections/sql/b21_02_collections.sql:85 Discovery `urls` and `domains` opt-outs
  are matched as raw substrings of `places.website`. The discovery takedown writes the raw link or the target
  as typed (services/discovery/src/discovery/store.py:669), and discovery itself compares them normalised
  (`norm_url`, `host_of` in optout.py). So small spelling gaps slip through. Probes, both accepted: a urls
  opt-out `https://p1.example/` against the website `https://p1.example`; a domains opt-out
  `www.p2.example` against `https://p2.example/`. The place-id path (the main case) is now covered, so
  this is an edge case. Fix: compare `norm_url`/host forms (strip scheme, `www.`, query and trailing slash on
  both sides) and add a test.
- [low] apps/admin/test/collections/collections.db.test.ts:176 The test "publish refuses a member that opted
  out after it was added, by name" opts the venue out by our id, not by name. Fix: rename it, or add a
  publish case by outside id (my probe P11 below shows publish does refuse it).

## Tests and checks I ran (cloud container, branch at 5745b81)

Postgres 16 on 127.0.0.1:54422 with PostGIS 3 and pgvector 0.6 (installed with apt), plus my own small
stand-ins for Supabase auth, storage, vault and realtime. All migrations loaded except the B25 search files
(they need `sparsevec`, pgvector 0.7+). For the B25 chain I loaded copies with `sparsevec` swapped for
`text`, so `b26_01_discovery_live` loads and `queue-discovery.db.test.ts` can run; B25's own search
functions still did not load. These stand-ins are not committed.

- `pnpm --filter @tonightly/admin exec vitest run -c test/collections/vitest.config.ts`:
  `Test Files 5 passed (5)`, `Tests 78 passed (78)` (33 unit, 45 db).
- The 5 opt-out tests, verbose: all 5 passed, including the 2 new ones.
- Red before green: with only the SQL file put back to a98c16e, the 2 new tests fail
  (`Tests 2 failed | 3 passed`); with the fix they pass.
- `pnpm --filter @tonightly/admin typecheck`: exit 0. `lint`: exit 0.
- NOT RUN: both Playwright suites (that is major 1) and the console's own `test` / `test:db` (the brief
  limits this check to the fix's tests).

Probes (a throwaway test file, deleted, not committed), 12 cases:
- Refused as they should be: same discovery url (P3); Google id with different case (P4); upper-case domain
  opt-out (P9); a vendor outside id on a source venue opt-out (P10); publish after a member was opted out by
  Google id (P11: "cannot publish; remove or re-check: ... (the venue opted out)").
- Accepted as they should be: another venue's outside id opted out (P5); a partial name "Java" against
  "Java House Probe" (P6); an opt-out whose key is empty, `!!!` (P7); a domain opt-out against a venue with
  no website (P8); add with 10,000 opt-out rows took 60 ms (P12).
- Accepted when they should be refused: P1 and P2 (the minor above).
