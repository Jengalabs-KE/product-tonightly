Status: finished
Model and effort I ran as: sonnet, medium
What I did: Major 1: `pui19` is after `pui03` and `pui29` only (wave 3); `pui14` mounts the weekend Book button and is after `pui19` and `pex35`, not `pex111` ("same request"); `pui18` moved to wave 4 after `pui14` and `pui19`; "What waits" now has a table of the true `pex` count behind every row.
Major 2: new server rows `pui41` (buzz on place and event replies, sheet sources) and `pui42` (talked-about list with window and All, one migration); `pui08`, `pui09`, `pui26`, `pui38`, `pui39` are after them; new question Q16 ("Trending now" stays, safe default) and held row `pui43` (removes it only on option b).
Files changed: design/PLANSY-UI-EXPLORE-2026-12-03.md, .handover/puiplan-fix2.md
Wiring files touched: none

Tests run and result (throwaway script outside the repo; plain git and grep):
- 1 row ids: pass. 42 rows, 42 distinct ids, none twice, `pui24` unused. Stated total 42 rows, 17.9 %; sum of % 17.9; held `pui31 pui32 pui33 pui43` = 1.2 %.
- 2 After: pass. No unknown After id, no cycle among `pui` rows, no `pex` After names a `pui` row (so no cycle across the three plans), no row needs a later wave, no non-held row needs a held row. `pex` rows behind each row: `pui19`, `pui20`, `pui21`, `pui22`, `pui23`, `pui25`, `pui40` have 2 (`pex02`, `pex40`) and none through `pui14`, `pui18`, `pex109`, `pex111`. Others: `pui42` 16; `pui08 pui09 pui10 pui11 pui16 pui26 pui38` 17; `pui14 pui17` 22; `pui07 pui39` 23; `pui12 pui33 pui43` 24; `pui18` 32; `pui27` 43; `pui28` 45; `pui32` 21; `pui34 pui35` 4; `pui31` 1. This is the table in "What waits".
- 2b shared Owns files: the shared files `talk/`, `OptionCard.tsx` (`pui19` then `pui18`), `suggest/weekend/` (`pui14` then `pui18`), `Booking.tsx` (`pui19` to `pui23` in a chain), the new `buzz.ts`, `routes.ts`, `app.ts` and `modules/buzz/` (`pui41` then `pui42`) are ordered. The unordered pairs are exactly those of round 2 (finding 3): `pui07`/`pui38`, `pui10` with `pui18`, `pui19` to `pui23` and `Booking.tsx`/`PlanHome.tsx`, `pui13`/`pui14` with `pui38`, and the kit index and stories. None added; `pui43` is after `pui07`, `pui13`, `pui14`, `pui38` and `pui39`.
- 3 Proto names: pass. 49 names, 48 screen ids, `tonight-feed1` labelled "(shot" on all 3 lines.
- 4 Owns paths: pass. 73 on `origin/main`, 57 marked new, 25 marked from a row or branch, 0 unmarked and missing. The six `pui43` paths exist on `oracle/pltrend`.
- 5 `grep -n -i -E "claude|anthropic"` on the plan: prints nothing (exit 1).
- `git log` Part-Token check since the base: prints nothing.
- `git diff --stat origin/oracle/puiplan...HEAD`: the plan and this hand-over only.

Field table, `pui08`/`pui09`/`pui26`/`pui38`/`pui39` against the server rows:
| Field drawn | Where it comes from | Row |
| --- | --- | --- |
| Label (selling fast, talked about, saved on Plansy) | `buzz.label` on the place and event replies; `items[].buzz.label` on `GET /talk` | `pui41`, `pui42` |
| Pill and line, spoken text | `buzz.pill` (32 characters at most, rounded down), `buzz.line`, `buzz.spoken` | `pui41` (same shape in `pui42`) |
| Count | `buzz.mentions` exact; the sheet's per-family counts exact in `sheet.families[].text` | `pui41` |
| Source family | `buzz.families`, `sheet.families[].family` | `pui41` |
| Source line on a row | `items[].sourceLine` ("Instagram, Plansy · 2h ago"; seller and time for tickets) | `pui42` |
| Link | `items[].href` (the item page); credit links `sheet.links[].url`; ticket button is the event's `ticketUrl` | `pui42`, `pui41` |
| Check time | `buzz.asOf`, `buzz.ticket.seenAt`, `sheet.links[].when`, list `asOf` | `pui41`, `pui42` |
| Seller name, 48-hour rule | `buzz.ticket.source`; a `selling_fast` label with a signal older than 48 hours is returned as no label | `pui41`, `pui42` |
| Time window | `window` query (now, today, tonight, tomorrow, weekend, all), echoed; windows are `pex30`'s | `pui42` |
| "All" | `window=all` and `kind=all` | `pui42` |
| At least 3 labels | `total` and `thin` | `pui42` |
| Thin week, before-Meta note | `thin`, `socialConnected` | `pui42` |
| Why it's buzzing sheet | `sheet` from `buzzSheet` | `pui41` |

Self-check against the brief:
- `pui19` after `pui03`, `pui29`, Q11 only; weekend entry mounted by `pui14`; `pui19` to `pui23`, `pui25`, `pui40` have 2 `pex` rows (`pex02`, `pex40`) and none through `pui14`, `pui18`, `pex109`, `pex111`: check 2 output above. The two left are named in "What waits".
- `pui14` After is `pui13`, `pui19`, `pex35`, `pex02` merged, Q6; its done line says "the page's four picks come from the same request as the nudge's ideas" and not "equal": quoted in the row.
- "What waits" gives the true count behind every row, matching check 2 (table of 13 lines).
- `pui41` and `pui42` give every field above; `pui08`, `pui09`, `pui26`, `pui38`, `pui39` have them in After (`pui09` and `pui26` through `pui41`; `pui08`, `pui38`, `pui39` through `pui42`). `pex35` is said to already give the label on `GET /explore` items; the field is defined once. The L501 sentence is replaced.
- Q16 is in the questions table: options a, b and c, recommended a, safe default a (stays). `pui38` and `pui39` are written for the default and touch nothing of pltrend's; only held `pui43` removes it, on Q16 option b.
- No file outside the list changed.

Known limits:
- Minors and lows left unfixed (findings 3 to 8): 3 (the unordered pairs above, same set as round 2; `pui05` and `pui06` still have After "none"), 4 (the four booking-line differences), 5 (Quick re-pick name and time), 6 (the thing-to-do page has no "Plan this" owner), 7 (size of `pui29`, `pui40`, `pui32`; Q8 cost), 8 (`pui01` mic, spec 20's reason in the sheet, `draft` in WITHDRAWABLE, Q2, Q12, Q15 naming).
- `pui10`, `pui11` and `pui16` now wait on `pui42` (17 `pex` rows) because `pui10` edits files `pui08` edits first; this is stated in the table, not removed.
- `pui27` still waits on `pex142` (43 rows) and `pui18` on `pex109` (32): their owner is the engagement plan; counts are now stated.
- `pui42`'s rule for a place in a window ("open then, by `pex30`'s rule and the `pex24` day parts") rests on `pex30`'s row text; its code is not on any branch yet. The migration timestamp `20261208120000` and the table-free function name `ranking.buzz_list` are proposals.
- `pex35` and `pui41` both name a `BuzzField`; if `pex35` is built first, `pui41` imports it. The plan asks `pex35` for this.
- The `pex` counts come from the After columns of the two other plans as they stand on their branches.

What is left or risky: one targeted check by a fresh reviewer follows (round 2 was the last full round). Risk: `pui42` is a migration plus a route at the top of the 30 to 90 minute range.

## Founder said
nothing
