Status: finished
Model and effort I ran as: sonnet, high
What I did: Built `check_fresh`: it re-reads the one stored page of up to 4 results with our polite reader (no key, no model) and sorts each into still on, changed, sold out, ended (cancelled, postponed or over), not found or could not read.
`applyFresh` takes cancelled, postponed and over events out of the reply and counts them in `leftOut`. A sold-out result stays with a "Sold out" flag and loses its buzz label.
Refused hosts (Google, Meta, TikTok, X, full list from the spec) are never called, not even on a redirect or for robots.txt; the allow-list is decision 19 (a).

Files changed:
- services/agents/src/live/fresh-pull.ts (new)
- services/agents/test/fresh-pull.test.ts (new)
- .handover/pex45-build.md

Wiring files touched: none. Not wired in on purpose (off limits): `services/agents/src/index.ts` should export `FreshPull`, `freshReader`, `applyFresh`, `DEFAULT_FRESH_READER`; the finder router (`finder/router.ts`) should call `check` on the top 4 cards after `find_things` and `applyFresh` on the reply.

Tests run and result (from `services/agents`, root `node_modules/.bin`):
- `vitest run test/fresh-pull.test.ts`: pass. `Test Files 1 passed (1)`, `Tests 35 passed (35)`.
- `vitest run test/fresh-pull.test.ts test/live.test.ts` (the older reader tests still pass): `Test Files 2 passed (2)`, `Tests 75 passed (75)`.
- `tsc --noEmit` (typecheck of services/agents): pass, no output.
- `eslint src/live/fresh-pull.ts test/fresh-pull.test.ts`: pass, no output.
- Not run: the full suite, any database test (none needed: this part has no database code), CI.
- Setup note: `pnpm install --filter @tonightly/agents... --frozen-lockfile` was run in this cloud session to get vitest; it reported "ignored build scripts" for esbuild but the tools worked.

Self-check against the brief:
- "A stored event whose page now says cancelled leaves the answer": test "a page that says the event has been cancelled takes it out of the reply and counts it" (real `PoliteReader` over a fake web, then `applyFresh`: card gone, `leftOut: { cancelled: 1 }`). Also the structured `EventCancelled` status, postponed and over.
- "Social hosts are never called (spy)": test "a spy reader is never called for any refused link" sends 24 links across the Google (country domains, goo.gl, g.page, share.google, YouTube), Meta, TikTok and X families, and the spy reader makes 0 calls even when every one of those hosts is put on the allow-list. Other tests: a refused link stored first is passed over and the good second link is read; a stored page that redirects to Instagram, fb.me, maps.app.goo.gl or t.co is not followed (fetch spy sees only the ticket host); the guard also stops robots.txt calls to a refused host.
- Decision defaults named below.
- Status `finished`, pushed.

Decision defaults applied:
- Decision 19 (which pages Tilly may read live): applied the recommended **(a) allow-list**: known ticketing, listing, news and blog hosts, plus hosts already stored as sources (supplied by the caller as `isStoredHost`), plus hosts added by hand. Social is never on it. Order: refused list, then opt-outs, then allow-list. Change it in one place: `DEFAULT_FRESH_READER` in `services/agents/src/live/fresh-pull.ts` (`kindHosts`, `extraHosts`, `refusedExtra`, `maxItems`, `budgetMs`, `cacheMs`). It has the same shape as the `tilly.reader` setting (`FRESH_READER_SETTING_KEY`), so the database row can replace it later with no change to the code.

Known limits:
- The reader is not wired into the finder or exported from `index.ts` (off limits). `check` takes a `stored(ref)` function that gives the stored links; the API row must supply it from `event_sources`, `place_sources`, `discovery_item_sources` and the activity's sources.
- No `discovery_rechecks` / `item_rechecks` writes: the result carries `link`, `status`, `changed`, `checkedAt` for the caller to write. The `item_rechecks` table is a later migration (pex45 in the spec table of doc 20, not in this part's paths).
- Four pages from one host cannot fit in 8 seconds (the reader keeps 5 seconds between two requests to one host); the later ones come back `could_not_read` with `skipped: timeout` and keep their old check time.
- The page is judged by rules on plain sentences. A listing page that names the event only in a side note, or an unusual wording ("called off" is covered; "will not go ahead" is not), can be missed (the card then stays, with its old check time). A hedged line ("if the event is cancelled", refund and policy lines, last year's sell-out, one sold-out ticket tier) is deliberately not counted. A page that does not name the item at all is not judged.
- Postponed counts as `ended` (leaves the answer) and a moved start or new price is `changed` (stays, flagged "Details changed: check before you go"). The spec only says cancelled leaves; postponed leaving is my call, easy to flip in `applyFresh`.
- A redirect from the stored page to another allowed host is followed (at most 3 hops, each checked); the spec's "never follows a link off the stored page" is met for links on the page (none is followed), not for server redirects.
- Flag wording ("Sold out", "Details changed: check before you go", "Not re-checked yet") is in `FRESH_FLAGS`; the last one is the spec's own phrase, the others are mine for Nilay or the copy owner to change.

What is left or risky:
- If every card leaves, `applyFresh` returns an empty `cards` list and does not write the `empty` sentence; the finder must build it.
- `isRefusedHost` here is the full spec list; `pex47` (shared link) and `pex82` should reuse it rather than make their own. `page-reader.ts` itself still refuses only its old 8 hosts; this part guards at the fetch, as the reader is not in its paths.
- Re-plan (`pbp65`) can use `applyFresh(...).removed` (kind, id, why) as the cancelled signal.

## Founder said
nothing
