# Hand-over: b44v rev1 (review round 1)

Status: finished
Model and effort I ran as: opus (claude-opus-5-5), high
Branch: claude/b44v-rev1-a1-o3vinh (cloud)
Reviewed: origin/oracle/b44v at 0bd5057 against main at 9f031980b (32 files)
Report: .review/b44v-r1.md

## Result

Verdict: fix needed. 12 findings: 0 blockers, 3 majors, 7 minors, 2 lows. Tests: pass.

The three majors:
1. Status: the team page shows "opening soon", "unverified" and "closed for good" as "open", and one "still right" tap publishes "open" to guests.
2. Removed venue photos stay public for ever: they live in the `venue-photos` bucket, but the deletion worker deletes `place_photos` files from `place-photos`.
3. The bookings list shows guests' first names for requests Plansy never sent to the venue (failed sends, venue opted out, walk-in and do-it-yourself routes).

Each one was checked on a real test database with a throwaway test (not committed).

## Round 1 earned (decision 144 (6))

- Definition of done with a test per edge case: the brief is not in this repo; the builder's hand-over quotes its "Done when" lines, each with the test that covers it. Accepted.
- Full tests and lint pasted by the builder: yes (API 148, venue module 41, web 145, web venue 67, lint clean, typecheck clean).
- Self-check against the brief, with known limits: yes.

## What I ran (this cloud container, free and local)

- pnpm install --frozen-lockfile (with --config.strict-dep-builds=false; nothing changed in the repo). Built huddle-engine, geo, fixtures, ui-web and services/payments so the web typecheck resolves them.
- Docker and the local Supabase stack (scripts/db-start.sh). All 41 migrations applied, b44v_01 included.
- Test databases built with a scratch copy of apps/api/scripts/test-db.sh that drops the realtime policy `plan_topic_members_listen` from the dump (the same `schema "private" does not exist` failure the builder hit).
- API typecheck: pass. API tests (`TEST_DB_REUSE=1 pnpm test`): 14 files, 148 passed.
- Venue module tests (`vitest run --config src/modules/venues/vitest.config.ts`): 2 files, 41 passed.
- Web typecheck (`tsc --noEmit`): pass. Web tests: 12 files, 145 passed. Web venue tests: 4 files, 67 passed.
- Lint: api, web and contracts clean. Contracts typecheck clean, 8 tests passed.
- Not run: F-10 in a browser (needs a Next production build, the harness and Storage). No CI was started.

## Attacks tried (about 30, in throwaway test files, deleted)

Held: cross-venue read and edit (403), host writes (403), another venue's upload path (403), someone else's upload (400), path traversal (400), claim-document purpose on the venue route (400), another place's draft (404), status closed_permanently by PATCH (400), http and javascript links (400), past reopening and special days (400), unknown tag (400), phone number in description (400), prototype pollution in the body (400), double edit and public read of the new value (200).
Worked (in the report): status shown as open and confirmed (1), photo deletion goes to the wrong bucket (2), unsent bookings with names (3), stray staff row gets edit rights (4), removed listing 500 (5), photo cap race to 40 (6), discard reading then drop the risk (7).

## Checks from the brief

- 17 routes against docs/product/10: all mapped (K0 to K3, bookings, takedown); route 17, the change log, is the builder's pick and fits "every edit is logged".
- Only a verified owner or manager edits: yes in normal flows; see finding 4 (defence in depth).
- Claim verification free, no paid SMS: yes. This branch sends nothing; claim codes are B22's inbound WhatsApp.
- Edits logged: yes (audit_log, change-log route).
- Public reads unchanged: yes; the public place page reads the new value at once.
- New migration only: yes, one new file (_b44v_01). It redefines private.place_field_columns() to add 4 columns.
- Zero spend: no paid service called; see finding 8 (unused uploads never cleaned).
- No secrets or personal data in fixtures: none found.

## Founder said

(nothing)
