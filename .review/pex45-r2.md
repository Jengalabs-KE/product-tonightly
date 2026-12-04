# Review: pex45 (fresh pull), round 2

Reviewer: a fresh session (opus, high). It did not write this code or do round 1. Diff `5136c0a3..59c90f50` on `oracle/pex45`: `services/agents/src/live/fresh-pull.ts`, `services/agents/test/fresh-pull.test.ts`, `plan/PLANSY-BUILD-PLAN-2026-12-03.md`, `.handover/pex45-fix1.md`. Checked against the round 1 report, doc 20 part 5 and part 7, plan rows `pex45` and `pex45b`, and decision 19 (a).

The fix cures the exact lines round 1 gave, and the host guard is untouched. But the new page judge breaks the main "Done when" in a new way. On an event's own page it now misses a cancellation that the old code caught, whenever the page's wording of the title differs slightly ("Blankets and Wine" for a stored "Blankets & Wine"). Refund-policy text that the old code ignored now drops a live event. Two round 1 majors are still open in normal use: listings (the next card's "Cancelled" line), and the start compare (the stored start the catalog gives is UTC, so the fix's assumption does not hold).

## Findings

```
Round: 2
Findings: 10
Blockers: 0
Majors: 4
```

1. [major] services/agents/src/live/fresh-pull.ts:271-273, :289-301, :372 A cancelled event's own page is not read when the page's wording of the title is not exactly the stored title. The page gate (`titleOnPage`, :202) accepts 60% of the words. But the scope (`names`) needs the whole normalised title, both for "whole page" mode (in the page title) and for a sentence. So a stored "Blankets & Wine" (normalised "blankets wine") on a page that says "Blankets and Wine" passes the gate, has no sentence in scope, and "This event has been cancelled." is never seen: `still_on`, the cancelled card stays (probe S1). The same happens on the event's own page when its HTML title is generic ("Event details | Ticketsasa") and the notice is not the line right after a title-only line (S2), when the page carries JSON-LD for one related event (S3), and when a card's own "Cancelled" badge sits above its title (A2g). The round 1 code caught all four (`ended/cancelled`); this is a regression against the plan's "Done when". Fix: build the scope from the same fuzzy match as the gate (or normalise `&`/`and`, `@`/`at` and accept the gate's 60% match per sentence and line). Treat a page whose JSON-LD names this event, or whose first heading names it, as its own page even with a generic HTML title or other JSON-LD. Take the own block as the lines from the title line up to the next title-like line, and the line just above the title. Add the four probes as tests.
2. [major] services/agents/src/live/fresh-pull.ts:234, :238, :253-262 The clause hedge looks only before the cancel word, so refund and booking terms now count as a cancellation of tonight's event. On an event's own page (whole-page mode), these give `ended/cancelled` and drop a live event: "Tickets for cancelled events will be refunded within 14 days." and "When it rains, the show is called off." (both `still_on` in the round 1 code: regressions), and "Cancelled or postponed events are refunded in full.", "Refund policy" (heading) then "Cancelled events are refunded in full.", "Tickets can be cancelled up to 48 hours before the event." (wrong before, still wrong). Ticket pages carry this kind of terms text as standard. The fix's own test only covers "Refund policy: cancelled events ..." on one line, where "policy" comes first. Fix: a cancel word only counts when its subject is this event (the stored title, or "this/the event/show/night ...", or a bare status line such as "Cancelled"); a plural or general subject ("cancelled events", "tickets can be cancelled", "events that are cancelled") never counts. Keep the whole-sentence policy words (`refund(ed|s)?`, `policy`, `terms`, `can be`) as a hedge when the sentence has no such subject. Add "when" to `CONDITION_OPENER`. Test all five lines.
3. [major] services/agents/src/live/fresh-pull.ts:299 (round 1 major 2, still open) "The line after a line that is only the title" is very often the next listing. In a bulleted list ("- Jazz at Dusk / - Gospel Brunch (cancelled) / - Rooftop Beats", probe A2c) and in the common card layout with the date or a badge above the title (`<p>Sat 5 Dec, 18:00</p><h3>Jazz at Dusk</h3>` then `<p>Cancelled</p><h3>Gospel Brunch</h3>`, run through the real `htmlToText`, probe A2f), the neighbour's "Cancelled" is read as Jazz at Dusk's own block: `ended/cancelled`, a live event leaves the answer. This is the hand-over's second known limit; it is a normal listing shape, not an edge case. Fix: do not take the next line when it is a list item (`- `), when it names another event in the page's JSON-LD, or when it is followed by a title-like line; on a listing with no own block text, judge nothing (`still_on`) rather than a neighbour. Test both probes.
4. [major] services/agents/src/live/fresh-pull.ts:331-338 and apps/api/src/modules/ask/catalog.ts:400 (round 1 major 5, still open in the real path) The fix reads a page start with no offset in the stored start's offset, on the hand-over's belief that "the card's start carries +03:00". The catalog gives event starts as `new Date(r.startsAt).toISOString()`, which is UTC ("2026-12-05T15:00:00.000Z"). With that stored start, a page saying "2026-12-05T18:00" or "2026-12-05T18:00:00" (the same 18:00 in Nairobi) is still `changed`, with `now: "2026-12-05T18:00"` for the change rules to write back (probe A5, stored Z). A date-only page value is compared with the stored start's UTC date, so a 01:30 Saturday show (stored "2026-12-05T22:30:00.000Z") with page "2026-12-06" is a false `changed` too. The new tests use only a +03:00 stored start. Fix: give `check()` (or `StoredItem`) the city's time zone (the reply's `window.timeZone`, or `events.time_zone`/`cities.time_zone`); read a no-offset start in that zone and compare a date-only start with the stored start's local date in that zone. Test with a UTC stored start, as the catalog gives it.
5. [minor] services/agents/src/live/fresh-pull.ts:268 (round 1 major 1, fixed; one variant left) `OVER` still matches inside a sales line that names the event: "Online sales for this event ended at noon. Tickets at the door." and "Sales for the event finished." give `ended/over`. "Sales ended", "Online sales closed", "Registration closed", "Ticket sales have ended" and "Last week the event ended" are all `still_on` now. Fix: do not count `OVER` when "sales", "registration" or "tickets" come before "for this/the event" in the clause. Test both lines.
6. [minor] services/agents/src/live/fresh-pull.ts:256, :295 A sentence that names this event and also another event's cancellation drops this event: "Jazz at Dusk goes ahead on Saturday, but Koroga Festival has been called off." and "Jazz at Dusk is on Saturday and Koroga Festival has been cancelled." give `ended/cancelled` (probes A2d, A2e). The clause split finds the other event's clause. Fix: in a sentence that names the title, count only the clause that names it or points back to it. Test both lines.
7. [minor] services/agents/src/live/fresh-pull.ts:289, :372 Whole-page mode reads related-event text on the event's own page: page titled "Jazz at Dusk" with "You may also like / Gospel Brunch - cancelled" gives `ended/cancelled` (probe A2h). This is the hand-over's first known limit. Related-event boxes seldom print "cancelled" in text, so it is minor. Fix: in whole-page mode, skip a line that names another event (from the JSON-LD or after "You may also like / More events / Similar events").
8. [minor] services/agents/src/live/fresh-pull.ts:357-358, :381-389 (round 1 major 3, fixed; a side effect left) A place or thing to do is no longer ended or sold out from page text (probes A3a, A3b, A3d). But a place page with JSON-LD for its own event ("Blue Door Bar NYE Party", `EventRescheduled`) still matches the place by substring and gives the place `changed` with `field: status`, so a bar gets "Details changed: check before you go" (probe A3c). Fix: for a place or thing to do, ignore JSON-LD events (or match only `Place`/`LocalBusiness` types).
9. [minor] plan/PLANSY-BUILD-PLAN-2026-12-03.md:883 vs docs/product/20-explore-and-things-to-do.md:403, :553, :568, :589-590, :610 (round 1 major 6, fixed) Row `pex45b` now owns the migration `20261207123000_pex_08_item_rechecks.sql`, the `item_rechecks` table and purge path, the `tilly.reader` setting from `app_config`, one recheck row per page, the `pages` cost, the `agent_tool_calls` log, the finder and `index.ts` wiring and the single instance. Left: doc 20 still names `pex45` as owner in all six places; `pex46`, `pex47` (which reads the same allow-list setting, decision 19) and `pbp65` ("freshly checked") depend on `pex45`, not `pex45b`; and doc 20 :440 "a change goes through the normal change rules (`16`)" is owned by neither row. Fix: point doc 20 part 7 at `pex45b`, add `pex45b` to those three rows' dependencies, and add the change-rules hand-off to `pex45b`'s paths and done-when.
10. [low] .handover/pex45-fix1.md:2 The fix ran as "sonnet, medium". CLAUDE.md rule 4 gives Sonnet "small fixes"; this was a 148-line rework of the page judge, the logic round 1 flagged. Findings 1 to 4 are the kind a deeper pass catches. Fix: run round 2's fix at the build tier the plan row names.

## Round 1 majors: fixed or open

| Round 1 major | Status | Probe or test that shows it |
| --- | --- | --- |
| 1. Closed sales read as the event over | Fixed (one variant left: finding 5) | "Sales ended.", "Online sales closed.", "Registration closed.", "Ticket sales have ended.", "Registration for the event closed yesterday.", "Last week the event ended with a jam." are all `still_on` (old code: 5 of these 6 were `ended/over`). "Online sales for this event ended at noon" and "Sales for the event finished" are still `ended/over` |
| 2. Another listing's cancellation drops this card | Partly fixed, still open (finding 3) | Adjacent line (A2a) and top notice (A2b) are `still_on` now (old: `ended`). Bullet list (A2c) and card layout through `htmlToText` (A2f) are still `ended/cancelled` |
| 3. A place dropped for a cancelled party | Fixed (side effect: finding 8) | A3a place and A3b activity `still_on`; A3d `applyFresh` keeps the place card (old: removed) |
| 4. Common cancellation sentences missed by the hedge | Fixed for the three lines; regression (finding 2) | "cancelled and all tickets will be refunded", "cancelled; refunds will be sent by M-Pesa", "cancelled when the venue flooded" are `ended/cancelled` now. But refund-policy lines now drop a live event |
| 5. Start with no offset or date only reported as changed | Fixed for a +03:00 stored start only; still open in the real path (finding 4) | Stored "+03:00": "T18:00", "T18:00:00", date only are `still_on`. Stored UTC as the catalog gives it: "T18:00" and "T18:00:00" are `changed`; late show with date only is `changed` |
| 6. The doc 20 wiring had no owner | Fixed (doc and dependency mismatch: finding 9) | Plan row `pex45b` (plan:883) has the migration file, table and purge, setting, cost, log, finder and `index.ts` wiring and one instance, with a done-when that names each |

## Look for

1. Does the fix do what each major needed, and nothing extra? It does what each round 1 line asked, and nothing outside `fresh-pull.ts`, its tests and one plan row. But narrowing the scope and the hedge took away cases the old code handled (findings 1 and 2).
2. New bugs from the reworked judge: findings 1 (own-scope reading misses own-page cancellations), 2 (clause hedge), 4 (start compare), 6, 7, 8. The hand-over's known limits: the bare-title list is a normal case that drops a live card (finding 3, major); the title-named page read whole is minor (finding 7).
3. The social-host guard still holds. The diff does not touch `isRefusedHost`, `whyNotRead`, `guardedFetch`, `freshReader` or the pre-check in `one()`; `ref.kind` is only passed to the judge. The spy tests pass (see Tests).
4. Rules: no secrets; no personal data (test fixtures are made-up event and bar names, no phone numbers); no `main` change; no workflow change; commits carry no AI credit line.

## Probes

A temporary test file (`test/zz-probe-r2.test.ts`, about 45 cases) called `judgePage`, `applyFresh` and the real `htmlToText`. It ran once against the fix (59c90f50) and once with the round 1 file (5136c0a3) checked out for comparison, then the file was restored with `git checkout HEAD`. The probe file is deleted and not committed.

## Tests

Run from `services/agents`, each under `timeout 900`:

```
pnpm install --filter @tonightly/agents... --frozen-lockfile
  -> packages added; ends with "Ignored build scripts: esbuild@0.25.12, esbuild@0.28.2" (exit 1), as in round 1; the checks below ran fine after it
pnpm exec vitest run test/fresh-pull.test.ts test/live.test.ts
  -> Test Files  2 passed (2)   Tests  95 passed (95)   (includes the social-host spy tests)
pnpm exec tsc --noEmit
  -> no output (pass)
pnpm exec eslint src/live/fresh-pull.ts test/fresh-pull.test.ts
  -> no output (pass)
```

No database test touches this diff; none was run. The full suite and CI were not run (not asked for).

Tests: pass
Verdict: fix needed
