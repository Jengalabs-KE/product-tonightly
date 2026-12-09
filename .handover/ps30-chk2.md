# Hand-over: ps30 chk2 (targeted check 2)

Status: finished
Model: opus, high

## What I did

Read only the fix diff (`git diff 7fd85ab2 c5e17229`, 7 files) and the code it relies on (`ask/catalog.ts`,
`advisory/apply.ts` `optionAdvice`, the ps30 migration's `private.place_area`, `private.event_area`,
`private.area_hidden_at`). Report: `.review/ps30-c2.md`.

Result: Fixed 3, Still open 0, Tests pass. No new blocker or major.

- Major 1 fixed: both saved-place queries (the `notify.alerts` path) check the area; the SQL reads correctly
  (`$2::timestamptz` everywhere, `::` before `+`, uuid in and out). The doc row matches.
- Major 2 fixed: the named area alone is judged, on both paths; it is taken out of a "near" list; no escalation;
  the reason starts the intro.
- Major 3 fixed: find_things events and known events from live finds get the caution once. The real
  `optionAllowed` reads a database event's area by id, so an event with no place works in production too.
- The mock tools' "drop hidden records" matches the real catalogue (places search, events search, find_things).

Minor notes in the report (not counted): the reason shows twice in a closest card's `why` on find_things when the
named area is hidden and nothing else is searched (confirmed with a throw-away test, deleted, not committed); the
fix hand-over wrongly says the older path skips the search when "near" is not set (it searches the hidden area,
safely, since the catalogue drops its records); round 2 finding 4 can now also be reached on find_things.

## Tests run (targeted)

Built first: `pnpm install --frozen-lockfile` (exit 1 only for ignored build scripts; it linked),
`pnpm --filter @tonightly/huddle-engine run build`, `pnpm --filter @tonightly/geo run build`.

- `pnpm --filter @tonightly/agents exec vitest run test/advisory-finder.test.ts test/find-things.test.ts test/finder.test.ts`:
  "Test Files  3 passed (3)", "Tests  52 passed (52)"
- `pnpm --filter @tonightly/agents eval:suites`: "Test Files  1 passed (1)", "Tests  4 passed (4)"
- `pnpm --filter @tonightly/notify exec vitest run test/advisory-pushes.test.ts test/al-producers.test.ts test/jobs-wiring.test.ts`:
  "Test Files  3 passed (3)", "Tests  35 passed (35)"

Not run: the database tests (`services/notify/test/db/advisory-pushes.test.ts`, new "saved-place alerts, the
notify.alerts path"): no database here; they gate later on the server.

## Founder said

(nothing)
