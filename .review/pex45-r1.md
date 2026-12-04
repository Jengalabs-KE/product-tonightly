# Review: pex45 (fresh pull), round 1

Reviewer: a fresh session (opus, high). Diff `fb84ca2a..bc31a66f` on `oracle/pex45`: `services/agents/src/live/fresh-pull.ts`, `services/agents/test/fresh-pull.test.ts`, `.handover/pex45-build.md`. Checked against doc 20 part 5 (and part 7 rows for `pex45`), plan row `pex45`, decision 19 (a).

The host guard is solid. The page judge is not: in normal use it drops live events and keeps cancelled ones.

## Was the round earned? (decision 144 (6))

Yes. The build hand-over has a self-check against both "Done when" lines with named tests, the targeted test runs pasted (35 and 75 passed, `tsc`, `eslint`), and a list of known limits.

## Findings

```
Round: 1
Findings: 18
Blockers: 0
Majors: 6
```

1. [major] services/agents/src/live/fresh-pull.ts:249 `OVER` treats "Sales ended", "Online sales closed" and "Registration closed" as "the event is over", so the card leaves the answer. Ticket sites show these when online sales stop, often hours before a show that still happens tonight with door sales. A free meetup that has closed sign-up still happens too. The same pattern also drops a card for "Last week the event ended with a jam" (the hedge list knows "last year", not "last week"). Probe: all four gave `ended/over`. Fix: drop `sales?` and `registration` from `OVER`. At most, make closed sales a flag ("Online sales closed"), never a removal. Only count "this event has ended / has passed / is over" in the item's own scope. Add the four lines as tests.
2. [major] services/agents/src/live/fresh-pull.ts:254, :263, :266 `scopeOf` judges the first 600 characters of the page (2,000 when the title is not found exactly), plus 300 characters either side of the title. On a listing page (whatsonnairobi, kenyabuzz, a news round-up) with fewer than 3 JSON-LD events, that takes in the next listing or a notice at the top. "Jazz at Dusk - Sat 18:00 ... / Gospel Brunch - Sun 11:00. This event has been cancelled." drops Jazz at Dusk. So does "Notice: Saturday Blankets and Wine has been cancelled" at the top of a listing (probes D and E: `ended/cancelled`). The test at test/fresh-pull.test.ts:129 only passes because it puts 300 filler paragraphs and 3 JSON-LD events between the two events. Fix: on a page whose kind is listing or news, or that names other events, judge only the sentence or line that names the stored title, plus its own block. Ignore the page head. Add tests with an adjacent cancelled listing and a top notice, with no filler.
3. [major] services/agents/src/live/fresh-pull.ts:281 and :445 `judgePage` and `applyFresh` ignore the kind. A place or a thing to do whose own site says "Our New Year party has been cancelled. We are open as usual." is judged `ended/cancelled`, and `applyFresh` removes the place and counts it as `cancelled` (probes F and U). Bars and restaurants post event news on their home page all the time. Fix: only `kind: 'event'` can be `ended` or `sold_out` from page text. A place or thing to do is at most `still_on`, `changed` or `not_found`, unless a later rule reads "permanently closed". Test a place page with a cancelled event on it.
4. [major] services/agents/src/live/fresh-pull.ts:233 `HEDGE` drops a whole sentence on "will be", "refunds", "when" and similar words. So the most common way to announce a cancellation is missed, and the cancelled card stays: "This event has been cancelled and all tickets will be refunded.", "Sadly Jazz at Dusk has been cancelled; refunds will be sent by M-Pesa.", "... was cancelled when the venue flooded." (probes H, I and J: `still_on`). The build's test at :75 passes only because "Refunds" is in a separate sentence. Fix: apply the hedge only to the clause before the cancel word (a condition such as "if/in case/should ... cancelled"), not to the whole sentence. Split clauses on `;`, `,` and " and ". Test the three lines above.
5. [major] services/agents/src/live/fresh-pull.ts:305-308 The start compare uses `Date.parse` on the page's `startDate`. A start with no offset ("2026-12-05T18:00") is read in the server's zone (UTC). A date-only start ("2026-12-05") is read as midnight UTC. Both differ from the stored "2026-12-05T18:00:00+03:00", so an unchanged event becomes `changed`. It gets "Details changed: check before you go", loses its buzz, and the result carries `now: "2026-12-05"` for the change rules (16) to write back (probes L and M). Both forms are common in JSON-LD. Fix: read a start with no offset in the city's zone. Compare a date-only start by date only. Never report a less precise value as a change. Add both cases as tests.
6. [major] plan/PLANSY-BUILD-PLAN-2026-12-03.md:882 vs docs/product/20-explore-and-things-to-do.md:440, :553, :568, :589-590. Doc 20 gives `pex45` the migration `20261207123000_pex_08_item_rechecks.sql` (the `item_rechecks` table and its purge path), the `app_config` row `tilly.reader`, one recheck row per page, the `pages` service cost booking and the `agent_tool_calls` log. The row's paths are only `fresh-pull.ts` and tests, and no other row owns these. The setting is a code constant (`DEFAULT_FRESH_READER`) that nothing reads from `app_config`. If the row is marked done, these ship with no owner, including the takedown purge of recheck rows (hard rule 1: takedowns within 24 hours). Wiring into the finder and `index.ts` is also unowned. Fix: add a `pex45` wiring row (or a `pex45b`) with these paths and the migration file name. Its done-when: the setting is read from `app_config`, one `item_rechecks` row per page read, pages cost booked before the read, and a purge test.
7. [minor] services/agents/src/live/fresh-pull.ts:310 The price compare takes the first offer (`offers[0]`, page-reader.ts:297), not the lowest. A page that lists VIP first gives a false `changed` to 5000 (probe N). A price with no currency is assumed to be KES. Fix: compare only when there is one offer or a stated lowest price, and skip a price with no currency.
8. [minor] services/agents/src/live/fresh-pull.ts:342 `maxItems`, `budgetMs` and `cacheMs` come from the setting with no cap. A `tilly.reader` row with `maxItems: 10` reads 10 pages (probe T), breaking "at most 4 pages per Ask" and "under 8 seconds". Fix: clamp to at most 4 items, 8 s and at least 6 hours of cache, whatever the setting says.
9. [minor] services/agents/src/live/fresh-pull.ts:120-121 Setting hosts are not checked. A `kindHosts` or `extraHosts` entry of `co.ke` or `com` puts every such host on the allow-list (probe P). An entry with a trailing dot or a scheme silently matches nothing. Fix: when the setting is read, refuse a public suffix and anything that is not a bare host.
10. [minor] services/agents/src/live/fresh-pull.ts:362 `whyNotRead` is not wrapped in `one()`. An opt-out or stored-host lookup that throws (the database is down) rejects `check()` for all items (probe R: threw "db down"), when it should return `could_not_read` per item. Fix: wrap it in try/catch and return `could_not_read`, failing closed (do not read).
11. [minor] services/agents/src/live/fresh-pull.ts:398-402 A stored page that redirects to a refused host gets `skipped: not_on_allow_list` (Instagram: the reader's old list throws first, probe S) or `robots` (fb.me: the guard makes robots.txt unreadable). It should get `refused_host`. The log then says the wrong reason. Fix: run the refused and allow checks on each hop before `checkAllowed`, or give `LiveToolError` the skip code instead of matching message text.
12. [minor] services/agents/src/live/fresh-pull.ts:323 `FreshPull` takes any `PageExtract`, and its host checks are separate from the reader's. A caller that passes a plain `PoliteReader` (or `freshReader` built with other checks) loses the redirect guard: only the reader's old 8 hosts are then refused, so a stored page that redirects to `fb.me` or `t.co` would be followed. Fix: have `FreshPull` build its reader with `freshReader` from its own checks, or check the reader type. Test that both use the same checks.
13. [minor] services/agents/src/live/fresh-pull.ts:412, :459 A 404 or 410 adds the flag "Not re-checked yet". The page was re-checked and is gone, so the flag says the opposite. Fix: use a flag such as "Page gone: check before you go", or leave the card unflagged and log it. Ask Nilay or the copy owner for the wording.
14. [minor] services/agents/src/live/fresh-pull.ts:299, :445 Postponed leaves the answer like a cancellation. The plan's done-when names only cancelled, and a postponed event with a new date is a change. Fix: make postponed `changed` (field `status`), or name it as a decision for Nilay in the hand-over.
15. [minor] services/agents/src/live/fresh-pull.ts:288 The JSON-LD match accepts a substring either way. An event named "Jazz" with `EventCancelled` on the same page is taken as "Jazz at Dusk", and the card is dropped (probe O). Fix: prefer an exact normalised name match, and fall back only when one event is on the page.
16. [minor] services/agents/src/live/fresh-pull.ts:6-7 and page-reader.ts:361 Server redirects to another allowed host are followed (up to 3 hops). The spec says `check_fresh` "never follows a link off the stored page", and the code comment says nothing is followed. The hand-over states this. Fix: follow a redirect only on the same registrable domain, or record it in doc 20 as allowed.
17. [minor] services/agents/src/live/page-reader.ts:356, :401 The 8 seconds is not a hard limit: the reader raises a short remainder to 500 ms, and the DNS check in `checkAddress` has no timeout (`check()` itself never races the deadline). Fix: race `check()` against the deadline and return `could_not_read/timeout` for the items still open.
18. [low] services/agents/src/live/fresh-pull.ts:330 The 6-hour cache lives inside one `FreshPull`. If the wiring builds one per Ask, the cache never hits. Fix: note in the wiring row that one instance lives with the API, as the reader does.

## Done when

| Line | Verdict | Proof |
| --- | --- | --- |
| A stored event whose page now says cancelled leaves the answer | Met for the tested wording; not met for common wordings (findings 1-4) | test/fresh-pull.test.ts:73 passes: real reader over a fake web, then `applyFresh` gives `cards: ['ev_040']`, `leftOut: { cancelled: 1 }`. Probes H and I ("cancelled and tickets will be refunded") give `still_on`, so the card stays. Probes A-F drop live cards |
| Social hosts are never called (spy) | Met | test/fresh-pull.test.ts:242 (24 links from every family, 0 spy calls, even with all of them on the allow-list), :274 (redirects to Instagram, fb.me, maps.app.goo.gl, t.co: fetch spy sees only the ticket host), :289 (robots.txt). Mutation: with the pre-check in `one()` removed, 3 tests fail; with the `guardedFetch` check removed, 3 other tests fail. Probes: userinfo, upper case plus trailing dot, port 8443, full-width letters, `google.cat` and `m.facebook.com` are all `refused_host`; `ticketsasa.com.evil.example`, `evilticketsasa.com` and `[::ffff:7f00:1]` are `not_on_allow_list` |

## What holds

- The refused list matches the spec, item for item. It runs before opt-outs and the allow-list. Settings can add to it but not remove from it.
- The guard checks every fetch: the page, robots.txt and each redirect hop. Short links are never fetched. IP addresses and unknown hosts are not on the allow-list. Private addresses are still stopped by the reader.
- At most 4 items. 5 seconds between requests to one host (a second page on the same host waits; a third falls outside 8 s). 6-hour cache. A slow page keeps the card's old check time. Nothing from the page text reaches the result except a closed status, field names, and a parsed date and number.
- Rules: no personal data (the `wa.me/254700000000` link is a placeholder), no secrets, no `main` change, no workflow change.

## Tests

Run from `services/agents`, all under `timeout 900`:

```
pnpm install --filter @tonightly/agents... --frozen-lockfile
  -> packages added; ends with ERR_PNPM_IGNORED_BUILDS "Ignored build scripts: esbuild@0.25.12, esbuild@0.28.2" (exit 1); vitest, tsc and eslint ran fine after it
pnpm exec vitest run test/fresh-pull.test.ts test/live.test.ts
  -> Test Files  2 passed (2)   Tests  75 passed (75)
pnpm exec tsc --noEmit
  -> no output (pass)
pnpm exec eslint src/live/fresh-pull.ts test/fresh-pull.test.ts
  -> no output (pass)
```

Probes: a temporary test file (22 cases, labelled A to U above), run once and deleted. Two temporary mutations of `fresh-pull.ts`, reverted with `git checkout`. Nothing from them is committed.

Tests: pass
Verdict: fix needed
