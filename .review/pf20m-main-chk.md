Round: short check of a merge
Blockers: 0
Majors: 0
Minors: 7 (3 for the landing, 1 new from the two sides meeting, 3 already on main)
Tests: fail (2 tests, and both fail the same on `main` alone. Everything else passes.)

# pf20m-main: check of the merge

Checked: `pf20m-main-pt6n0l` at `73df8c002`, merged locally with `origin/main` at **`f58ce8595`**. The merge was not pushed.
`main` moved during this check, from `6a3333550` to `f58ce8595` (`f8a1fbb11` pfp8, `f58ce8595` pl2-pu2). Everything below was run again on the newest main. Both shas were still the newest at the end.
Reviewer: a session that did not write the code. Report only. Made-up data only.

**Ready to land, with one conflict to settle with care (finding 1).** It is new: the branch's hand-over says `STATUS.md` is the only conflict, and that is no longer true.

## Was anything lost? No

| Question | Answer |
|---|---|
| Conflicts with main | Two: `STATUS.md` and `apps/api/src/modules/places/trending.ts` |
| Lines main added since the branch was made (`40d5c1d1a`) | All in the merge |
| Lines the branch added | All in the merge |
| Files gone | One, on purpose: the phone's `shell/savedAt.ts` (U27). Nothing uses it any more |
| pf20m's own change against what this branch brings | The same in all but 16 files. In those, main already had the change in its own way, or it is a clash named in the hand-over |
| Database steps | The branch adds none. Built from main's 145 |

**The match percentage is gone from Today, web and phone, as intended.** The card shows the reason only, and tests on both sides hold it. The phone's own Explore cards have it switched off. The newer Explore screens (`explore/v3`, drawn from made-up data) still show a score; neither side touched them.

A second thing people will see: the phone's offline line no longer gives a time ("This may be out of date."). The hand-over lists it (U27).

## Findings

1. [minor, for the landing] `apps/api/src/modules/places/trending.ts:53`. Main (pl2-pu2) and the branch changed the same database query. Main hides places whose source was switched off. The branch adds the date of the last check. **Keep both.** The two lines should read:
   ```
              p.currency, p.status, p.is_claimed, p.last_verified
         from public.places p where p.id = any(${ids}::uuid[]) and p.listing_status = 'live'`;
   ```
   **Tests will not catch a wrong choice.** On `main` alone I took the filter out and ran the five test files nearest to it: 42 of 42 still passed. Smallest fix later: one test that a hidden place is not in Trending.
2. [minor, for the landing] `STATUS.md`, top of the file. Both sides add an entry. Keep both.
3. [minor, for the landing] `apps/web/src/consumer/components/TodayRows.tsx:22`, `apps/mobile/src/features/tonight/today/model.ts:20`. The two pxlooks checks called the match percentage Nilay's choice. The brief says the removal is on purpose, but I found no line in the repository that records the choice. Add one when landing.
4. [minor, new, from reading the code] `apps/mobile/src/features/ask/components/skeletons.tsx`, `OptionSkeleton`. Main's new loading shape for a small Tilly card was sized for a card without a source line. The branch puts that line on every small card (U43). The real card is now one line taller than its loading shape, so the list may move a little when it arrives. Not seen on a phone. Fix: one more line in the shape.
5. [minor, already on main] Phone `src/ui/__tests__/screens.test.tsx`, "Ask (answer)". The stored picture lacks main's "Book" button. That button is the only difference, on main and on the merge. It is not in `docs/OPEN-ITEMS.md`.
6. [minor, already on main] `apps/api/test/contract/plans-late-close.test.ts`, "a vote that lands before the worker's lock look does not put it off". Fails in the evening, Nairobi time. Already in `docs/OPEN-ITEMS.md`.
7. [minor, already on main] `services/whatsapp`: `pnpm build` fails (`evals/` is outside `rootDir`). Its type check and tests pass.

## Tests run

On the merge with `f58ce8595`. Local database, all 145 migrations, a fresh copy for each suite. Run between 21:50 and 22:10, Nairobi time.

**API**, in four parts:
- `Test Files  37 passed (37)`, `Tests  482 passed | 1 expected fail (483)`
- `Test Files  37 passed (37)`, `Tests  396 passed | 5 expected fail (401)`
- `Test Files  1 failed | 36 passed (37)`, `Tests  1 failed | 515 passed | 4 expected fail (520)` (finding 6)
- `Test Files  36 passed (36)`, `Tests  508 passed (508)`

**All API modules, each with its own settings:**
- whatsapp: `Test Files  10 passed (10)`, `Tests  82 passed (82)`
- whatsapp offline, with the real SQL: `Test Files  4 passed (4)`, `Tests  29 passed (29)`
- takes: `Test Files  11 passed (11)`, `Tests  144 passed (144)`
- ask: `Test Files  16 passed (16)`, `Tests  125 passed (125)`
- seen: `Test Files  2 passed (2)`, `Tests  20 passed (20)`
- consents: `Test Files  1 passed (1)`, `Tests  31 passed (31)`
- advisory: `Test Files  3 passed (3)`, `Tests  39 passed (39)`
- freshness: `Test Files  2 passed (2)`, `Tests  20 passed (20)`
- editorial: `Test Files  1 passed (1)`, `Tests  6 passed (6)`

**The other changed packages:**
- web: `Test Files  164 passed (164)`, `Tests  2509 passed (2509)`
- phone: `Test Files  1 failed | 135 passed (136)`, `Tests  1 failed | 2116 passed | 2 skipped (2119)` (finding 5)
- contracts: `Test Files  26 passed (26)`, `Tests  359 passed (359)`
- huddle-engine: `Test Files  20 passed (20)`, `Tests  273 passed (273)`
- agents: `Test Files  52 passed (52)`, `Tests  2384 passed (2384)`
- notify: `Test Files  15 passed (15)`, `Tests  278 passed (278)`; database: `Test Files  8 passed (8)`, `Tests  118 passed (118)`
- whatsapp service: `Test Files  29 passed (29)`, `Tests  870 passed (870)`
- admin: `Test Files  18 passed (18)`, `Tests  161 passed (161)`; database: `Test Files  9 passed (9)`, `Tests  240 passed (240)`
- site: `# tests 30`, `# pass 30`, `# fail 0`

**Type checks:** clean in all ten changed packages. **Lint:** clean in all ten.
**Web first-screen check:** `First screens: 63 measured, 0 over 300.0 KB; biggest /me at 299.8 KB.`

**On `main` alone** (`f58ce8595`), the two files that fail:
- `plans-late-close`: `Tests  1 failed | 32 passed (33)`, the same test
- phone `screens`: `Tests  1 failed | 19 passed (20)`, the same test

## Not checked

- A real phone, a real browser walk, the journey and Playwright specs, the database SQL tests, the phone's own API tests (`test:api`).
- pf20m's 43 claims one by one. They had their own review and check (`.review/pf20m-r1.md`, and round 2 on its own branch).
