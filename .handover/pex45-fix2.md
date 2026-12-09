Status: finished
Model and effort I ran as: sonnet, medium
What I did:
- Majors 1 to 4 of review round 2, each with its probes written as failing tests first (15 red), then fixed in `fresh-pull.ts`.
- One code commit for all four (they share the scope and subject code); the hand-over commits are separate.

Files changed: services/agents/src/live/fresh-pull.ts, services/agents/test/fresh-pull.test.ts, .handover/pex45-fix2.md
Wiring files touched: none

Tests run and result (from services/agents):
- `pnpm exec vitest run test/fresh-pull.test.ts test/live.test.ts`: pass. `Test Files  2 passed (2)`, `Tests  112 passed (112)` (95 before, 17 new)
- `pnpm exec tsc --noEmit`: pass, no output
- `pnpm exec eslint src/live/fresh-pull.ts test/fresh-pull.test.ts`: pass, no output

Findings:
1. Own page not read when wording differs: fixed. `norm` now reads `&` as "and" and `@` as "at"; the scope uses the same 60% match as the gate (`titleIn`). A page is its own page when its title, its first heading (a badge may sit above it) or its only JSON-LD event names the event, and the page has under 3 events. Tests 1a to 1e (Blankets and Wine; generic title with heading; one related JSON-LD event; badge above title; bare "Cancelled").
2. Refund and booking terms: fixed. A cancel or postpone word counts only when its subject is this event (title, "this/the event/show/night", "it", or a bare status line). "Cancelled events", "tickets can be cancelled" and the like never count. "when" added to `CONDITION_OPENER`; "can be / could be" added to the hedge. Tests: four lines plus the "Refund policy" heading case, and the two positive cases.
3. Neighbour's "Cancelled": fixed. On a listing the own block is the badge line above the title (only if the line before that is not a title) plus the lines under the title up to the next title-like line. A list item is never taken, a badge line followed by a title-like line is dropped, a badge between two titles goes to neither. Tests: bullet list (two shapes), cards through the real `htmlToText`, and two listings where the own block says cancelled.
4. Start compare with a UTC stored start: fixed. `StoredItem.timeZone` (and `FreshPullDeps.timeZone` as a default) is the city's zone; a no-offset start is read in it, a date-only start is compared with the stored start's local date there. With no zone and a UTC stored start, a value counts as changed only if no zone from UTC-12 to UTC+14 could explain it. Tests: UTC stored start with Nairobi (same times, real moves, late show) and with no zone.

Self-check against the brief:
- Four own-page cancellations of major 1: tests 1a to 1d pass (`ended/cancelled`).
- Five terms lines of major 2: pass (`still_on`). "This event has been cancelled." and a bare "Cancelled" still `ended/cancelled` (test 2 and 1e).
- Bullet list and card layout through `htmlToText`: `still_on`; listing with own cancelled block: `ended/cancelled`.
- UTC stored start with Nairobi: "T18:00", "T18:00:00", date-only late show give no change; "T20:00" and the next day are `changed`. No zone: no false `changed`; a move of days is still `changed`.
- Social hosts: the existing spy tests still pass; the host guard code is not touched.

Known limits:
- A badge line between two title-like lines is judged for neither; that is the safe side, but a true "Title / Cancelled / Next Title" listing misses its cancellation.
- "Title-like" means 2 to 8 words in title case with no digit and no closing punctuation. A one-word title or a venue line in title case ("Buy Tickets") can end an own block early on a listing.
- A page whose first heading is the event is read whole, so a related-event box that prints "Cancelled" by itself can still be read as this event's (review minor 7, not this part).
- The fuzzy 60% title match is also used per sentence, so a sibling event with most of the same words can be matched.

What is left or risky:
- `page-reader.ts` `htmlToText` runs the `<title>` text into the first body line ("Event details | Ticketsasa Jazz at Dusk"). I handle it in `fresh-pull.ts` (the page title is stripped from the first line). The clean fix is in `htmlToText`: drop `<title>` and `<head>` before stripping tags. That file is off limits here.
- Nothing calls `check_fresh` yet (row `pex45b`). The wiring should pass the city's zone: set `StoredItem.timeZone` from the reply's `window.timeZone` (or pass `timeZone` in `FreshPullDeps`). Without it the UTC start from `catalog.ts` is only judged by the loose rule above. I did not edit the plan or the catalog.

## Founder said
nothing
