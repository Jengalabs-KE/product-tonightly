Status: finished
Model and effort I ran as: sonnet, medium
What I did: Major 2: "often visited" in both notify producers (and the new-near-you producer) now reads the latest consent with no answer = no; the copy read is dropped.
Major 1: new migration `20261207120600_pex31_for_you_consent.sql` replaces `ranking.feed` (copy of the latest definition, only For You changed): `mine`, `bubble`, list `social` and the `bubble_people` reason are nothing unless `private.personalisation_on(viewer)` is true.
Tests added or extended in the consent contract test and the notify database tests.
Files changed: supabase/migrations/20261207120600_pex31_for_you_consent.sql; services/notify/src/producers.ts; services/notify/src/producers/saved-place.ts; services/notify/test/db/al-producers.test.ts; services/notify/test/db/producers.test.ts; apps/api/test/contract/consent-switch.test.ts; .handover/pex31-fix1b.md
Wiring files touched: supabase/migrations/20261207120600_pex31_for_you_consent.sql (new migration, replaces ranking.feed; no other migration edited)
Tests run and result:
- `pnpm install --frozen-lockfile --config.strict-dep-builds=false`: pass
- `pnpm --filter @tonightly/notify test`: pass, 7 files, 163 tests
- `pnpm --filter @tonightly/api exec vitest run --config src/modules/consents/vitest.config.ts`: pass, 1 file, 30 tests
- `pnpm --filter @tonightly/notify typecheck` and `lint`: pass
- `pnpm --filter @tonightly/api lint`: pass
- `pnpm --filter @tonightly/api typecheck`: fails only on unbuilt workspace packages (`@tonightly/geo`, `@tonightly/huddle-engine` not found); no error in files I changed. I did not build the packages.
- NOT RUN (no database here: no Docker daemon, Postgres 16 has no PostGIS or pgvector): `apps/api/test/contract/consent-switch.test.ts`, notify database tests (`services/notify/vitest.db.config.ts`: `producers`, `al-producers`), `packages/ranking/test/db/feeds.test.ts`. The new SQL and the new tests are therefore unrun.
- Commands to run where Docker is: the three above, e.g. `pnpm --filter @tonightly/notify exec vitest run --config vitest.db.config.ts producers al-producers`, `pnpm --filter @tonightly/api exec vitest run test/contract/consent-switch.test.ts`, `pnpm --filter @tonightly/ranking exec vitest run test/db/feeds.test.ts` (use each package's own db config if the script differs).
Self-check against the brief:
- Person with save, visit, friend's visit, Take, followed list owner who says no equals signed-out ids and scores: written (consent-switch.test.ts), NOT RUN.
- Never answered gets the same: written, NOT RUN.
- No `bubble_people` reason with no or no answer: written, NOT RUN.
- With a yes, signals still apply, empty profile included: written, NOT RUN.
- No answer and no profile with two visits in 90 days gives no alert from either producer: written (producers.test.ts, al-producers.test.ts), NOT RUN.
- Recorded yes still alerts, a later no stops it: written, NOT RUN. Explicit save still alerts: written, NOT RUN.
- Hand-over finished and pushed: yes.
Known limits: The migration and database tests were never run against a real database. I could not check that `private.personalisation_on` (execute revoked from app roles) works inside the definer function; it should, since the definer owns both, but this needs the database run. `ranking.feed` was copied whole from `20261205130000`; no later migration on `origin/main` redefines it (checked). Timestamp 20261207120600 clashes with none here or on `origin/main`.
What is left or risky: Run the database tests first. Extra change beyond the brief: the new-near-you producer in producers.ts had the same no-answer-means-yes read, now false too. The minors and lows of `.review/pex31-r1.md` are left. The new tests use `takes (author_id, place_id, overall, body, status)` and `collections`/`collection_items` inserts that I took from other tests and the schema; if a NOT NULL differs they will fail on insert.
Blocked on (only if blocked): n/a

## Founder said
nothing
