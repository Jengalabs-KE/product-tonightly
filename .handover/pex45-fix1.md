Status: finished
Model and effort I ran as: sonnet, medium
What I did:
- Majors 1 to 5: reworked the page judge in `fresh-pull.ts` (own-scope reading, kind guard, clause-level hedge, start compare) with a failing test first for each.
- Major 6: added plan row `pex45b` (131.455) right after `pex45`, no code.
- Commits: 92ede14 (majors 1 to 5, one commit, not one per major), then the plan row.

Files changed: services/agents/src/live/fresh-pull.ts, services/agents/test/fresh-pull.test.ts, plan/PLANSY-BUILD-PLAN-2026-12-03.md, .handover/pex45-fix1.md
Wiring files touched: none (`page-reader.ts` not touched; the plan file only got the one new row)

Tests run and result (from services/agents):
- `pnpm exec vitest run test/fresh-pull.test.ts test/live.test.ts`: pass. `Tests  95 passed (95)` (the 13 new tests were red first)
- `pnpm exec tsc --noEmit`: pass, no output
- `pnpm exec eslint src/live/fresh-pull.ts test/fresh-pull.test.ts`: pass, no output

Self-check against the brief:
- Major 1: met. Four lines tested, one case each ("Sales ended.", "Online sales closed.", "Registration closed.", "Last week the event ended with a jam."). `OVER` no longer has `sales`, `registration` or `closed`, and needs "this/the event, this show". "This event has ended" still counts.
- Major 2: met. Adjacent cancelled listing (same line and separate lines) and a top notice, no filler, no 3 JSON-LD events. Its own cancelled block still counts.
- Major 3: met. `judgePage` takes the kind; only `event` can be `ended` or `sold_out` from page text. `applyFresh` also ignores `ended` and `sold_out` for place and activity cards. Tested at all three levels (judge, applyFresh, end to end).
- Major 4: met. Three cancellation lines are counted; hedged policy and "if / in case / should" lines still are not.
- Major 5: met. "2026-12-05T18:00", "2026-12-05T18:00:00" and "2026-12-05" give no change; "T20:00", "T20:00+03:00" and "2026-12-06" are still `changed`.
- Major 6: met. Row `pex45b` is in the plan, with the migration `supabase/migrations/20261207123000_pex_08_item_rechecks.sql`, the finder and `index.ts` wiring, depends on pex45, status queued, and the done-when text from the brief.
- Existing tests, including the social-host spy tests: pass.

Known limits:
- No city zone in the code. A start with no offset is read in the offset of the stored start (the card's start carries +03:00), as the brief allows. If the stored start has no offset either, both are read as UTC.
- A date-only page value is compared by date against the stored start's written date. A different date is reported as a real move (value as written on the page).
- "Whole page" reading is used only when the page title names the item and the page has no other event in its structured data. A page titled with the item that lists other events in plain text with no structured data is still read whole (no signal to tell it apart).
- On a listing, an own block is: the sentence naming the title, the next sentence if it points back ("this event ..."), and the line after a line that is only the title. A list of bare titles followed by a line about another event can still be misread.
- Hedge words are checked before the cancel word in a clause. "Last year/week/month/..." and "previous" mark the whole sentence as not tonight.

What is left or risky:
- Minors 7 to 18 are not done (open-items list), as the brief says.
- Majors 1 to 5 went in one commit.

## Founder said
nothing
