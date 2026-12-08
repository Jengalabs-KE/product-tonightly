# Hand-over: ps30 rev2 (review round 2 of the area advisory fix)

Status: finished
Model: opus, high

What I did: reviewed the fix diff `git diff 2039c827 f35e039a` on `oracle/ps30` against the brief's rules, round 1's
findings and the fix hand-over. Report: `.review/ps30-r2.md`. Report only; nothing fixed.

Result: 8 findings, 0 blockers, 3 majors, 4 minors, 1 low. Tests: pass. Verdict: fix needed.

## Round 1 majors 1 to 7

1. Answer cache served answers from before a hide or after a lift: fixed (advisory version in the key; a hit is re-checked; a failed read never hits).
2. Hide sent the router to live web; live finds unchecked: fixed for live finds that carry an area or a known venue, and when the area is reported hidden. Still escalates in a normal Ask because the area is never reported hidden (report finding 2).
3. Tilly never said the reason or other areas: still open in a normal Ask. The check is asked with the named area plus its neighbours within 4 km and fires only when all are hidden (report finding 2, major). Works only with "only in <area>".
4. Warned events showed no caution: fixed on the older path and for events with a venue; still open on find_things for events with no place and for known events from live finds (report finding 3, major).
5. Events with no place and places with no area: fixed (SQL helpers with polygon fallback, lowest priority). Database test written, not run.
6. Multi-day windows: fixed (every Nairobi day checked; night to 05:00 counts as the evening's day; older path sends its window).
7. Notify pushes: weekend ideas and "new this week" fixed; "event at your favourite place" still open: the jobs run `producers/saved-place.ts`, which has no check, and the tests run an unused function (report finding 1, major).

## Look for 1 to 7

1. Each major fixed with a test that fails without it: holds for 1, 5, 6; not for 2, 3, 4, 7 (findings 1 to 3).
2. Fix part's own warning on major 7: confirmed and rated major (finding 1).
3. Hooks through `tools.things`: present on the one runtime today; untested coupling (finding 6). Failed reads: answers still come, no stale answer served; failed version answers are still stored (finding 7).
4. Attacks: hide or lift around a cached answer: holds. Saturday-only hide on "this weekend": holds. Night to 05:00: holds. CBD event with no place row: holds (with a venue point). Live web on with the hidden area named: fails in a normal Ask (finding 2). Warn plus hide: holds.
5. Migration helpers: hold (stable sql, `search_path = ''`, execute to `service_role` only, both API and notify run as `service_role`, lowest priority wins).
6. Nothing else broken: holds, with one more read per Ask and per-option reads on a cache hit (finding 7). ps114 merge: conflicts only in the `FinderDeps` interface and `eval/suites.test.ts`; no check is dropped silently.
7. Repo rules: holds (no secrets, real people's data, workflow or `main` change).

## Tests run (targeted only)

Built first: `pnpm --filter @tonightly/huddle-engine run build`, `pnpm --filter @tonightly/geo run build`.
`pnpm install --frozen-lockfile` exited 1 on ignored build scripts (esbuild, sharp) but linked.

- `pnpm --filter @tonightly/api exec vitest run --config src/modules/advisory/vitest.config.ts`: ` Test Files  3 passed (3)` / ` Tests  39 passed (39)`
- `pnpm --filter @tonightly/agents test`: ` Test Files  32 passed (32)` / ` Tests  1864 passed (1864)`
- `pnpm --filter @tonightly/agents eval:suites`: ` Test Files  1 passed (1)` / ` Tests  4 passed (4)`
- `pnpm --filter @tonightly/notify exec vitest run test/advisory-pushes.test.ts`: ` Test Files  1 passed (1)` / ` Tests  3 passed (3)`

Not run: the database tests (`apps/api/test/contract/advisories.test.ts`, `services/notify/test/db/advisory-pushes.test.ts`,
the Ask suite, `supabase test db`): no database here. They are not counted as run.

One throw-away probe test (deleted, not committed) confirmed finding 2: see the note under the report's findings.

## Founder said

(nothing)
