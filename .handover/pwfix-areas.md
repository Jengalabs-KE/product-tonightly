Status: finished

# pwfix-areas: Today's area buttons (pwalk1, major M2)

Model: sonnet. Effort: medium (as briefed).
Start: `origin/oracle/stack-1224a` (9f6e3dfc7f) with `origin/main` merged.

## What changed

- `apps/api/src/modules/freshness/routes.ts`: `GET /areas` orders by `priority`, then name, then id. It ordered by name. Web Today takes the first 12, so it now shows CBD, Westlands, Parklands, Gigiri, Lavington, Kileleshwa, Kilimani, Karen, South B/C, then Airbase, Babadogo, California.
- `apps/api/test/contract/ps25-freshness-area.test.ts`: one new test, the first nine areas are the launch areas in priority order.
- No web code changed: the fault was in the API answer. Web Today is the only caller of `listAreas`.
- Phone: not affected, no change. Its area pickers use the launch-area list (`LAUNCH_AREAS`), not this API.

## Tests run

New test before the fix:

    Test Files  1 failed (1)
         Tests  1 failed | 7 passed (8)

After the fix, `ps25-freshness-area.test.ts` with `editorial.test.ts` named (the runner picked up only the first file; the editorial file is outside its test folders and does not call this route):

    Test Files  1 passed (1)
         Tests  8 passed (8)

Web neighbours, `today.test.tsx` and `today-states.test.tsx`:

    Test Files  2 passed (2)
         Tests  16 passed (16)

- Type check: API passed, web passed.
- Lint on the two changed files: passed.
- Web first-screen check: `First screens: 63 measured, 0 over 300.0 KB; biggest /plans/00000000-0000-4000-8000-000000000000 at 297.0 KB.`
- Full suite not run (brief).

## Done when

- M2 fixed on web: yes (through the API).
- Fixed on the phone if present there: not present there.
- A test that failed first: yes.
- Tests of changed files and neighbours, type checks, web first-screen check: run and passed.
- This hand-over: yes.

## Known limits

- Not looked at in a browser. The API test reads the real migrations' areas.
- Today still shows 12 areas only, with no "more". The other wards are reached by address.
- "Dandora Area Ii" spelling (pwalk1 m11) is not touched.
- The pushed branch name is the one this session was assigned. It does not follow the repository's `cloud/tonightly-<task>` rule, so rename it when merging.
- Seen on the way, not changed: `scripts/db-start.sh` failed on a machine with no stack network yet ("network supabase_network_tonightly not found"). Creating the network by hand first got round it.

## Left

Nothing for this task. The merge session tests the merged result.
