# Hand-over: pxread-p1, Tilly's page reader keeps off refused and held sites

Status: finished
Model: opus (Opus 5.6), effort medium
Branch: `oracle/pxread-p1-a1` (committed, not pushed)

## Founder said

Nothing.

## What changed

When a person asks Tilly something, the page reader now makes no request at all to a site that discovery refuses or holds. That means no page, no robots.txt and no name look-up. The check runs again on every redirect.

- **One list, made from discovery's own.** `services/discovery/src/discovery/reader_list.py` writes `services/agents/src/live/never-read-sites.ts`. To update it, run `PYTHONPATH=src python -m discovery.reader_list` in `services/discovery`. A discovery test fails when the two differ. `sites.py` got a two-line note saying so; no site in it changed.
- **On the list:**
  - every site in `sites.py`, with or without a parser: Ticketsasa, Mookh, Quicket, Hustlesasa under both names (`hustlesasa.com`, `hustle.events`), Eventbrite, Meetup, Madfun, KenyaBuzz, EatOut and the rest;
  - Luma;
  - the social and official API hosts that discovery's fetcher refuses;
  - the hosts the city config holds.
- **The reader** (`page-reader.ts`) uses that list in place of its own short one. It still refuses all of google.com, as before. It understands discovery's `eventbrite.*` and `google.*/maps` entries, and odd spellings of the host or path.

## Tests

- Failed first: `page-reader-held-sites.test.ts` had 99 failures before the fix (held sites were read in full). `test_reader_list.py` had 3 failed, 1 passed before the list existed.
- Agents, new file plus `live` and `cost-map`: 227 passed, 0 failed. The new file has 132 of them.
- Agents, `go-live`: 28 passed.
- Discovery, `test_reader_list`, `test_ps206_event_sources`, `test_plb26b_parsers`: 164 passed, 4 skipped.
- Agents typecheck: clean. Lint on `src/live` and the new test: clean. Ruff on the two new Python files: clean.
- No full suite, no database and no GitHub Actions. Every test uses a stand-in fetcher; no real site was contacted.

## Done when

- **"a test goes through every refused and held site, by its name, a sub-domain, a redirect and capitals, and counts zero requests"**: done, in `services/agents/test/page-reader-held-sites.test.ts`. It takes the names from discovery's own files, so a site added there and missing here fails. In the redirect case only the allowed starting site is asked. It also covers closing dots, wide letters, escapes and slashes.
- **"an allowed site is still read"**: done. Ten addresses are read in the same file, including look-alikes such as `notmookh.com`.

## Please know

1. **"Still linked" is only partly true, and I could not change it.** When a page is not read, `finder/router.ts` (level 2) drops that search result. Tilly shows nothing from it, so she says no more than the search gave, but she does not show the link either. She may also add the "sources slow" note, which is not the real reason. Both need a change in `router.ts`, which another session has. Ticket links on events already in our data do not go through the reader.
2. **A yes to a nightly read does not open the site to Tilly.** If a ticket site is switched on in the city config, the reader still refuses it. The partner drafts ask only for nightly reads and re-checks. Opening one to Tilly would be a separate decision by Nilay and a small code change.
3. **`westgate.co.ke` is now refused too.** Discovery holds it as "ask the founder" in the venue events list. It is not a ticket site, but discovery refuses it by every path.
4. **Not covered, because discovery does not refuse them either:**
   - `quicket.co.za` and `tikiti.co.ke`, which are not in `sites.py`;
   - venue sites marked `cleared = "no"` in `nairobi-clearance.toml`, which is a permit list for one job;
   - copies of a held page on another host, such as a translation or web archive site.

   Adding any of these changes which sites are allowed, so that is Nilay's call.
5. **The submission form uses the same reader** (`apps/api/src/modules/ask/reader.ts`). A pasted link to a held site is no longer read, and the person fills in the form.
6. The list can also change with time: an `allowed` venue line older than 365 days becomes held, and then the discovery test asks for a new run. There is no such line today.
7. The branch started 45 commits behind `origin/main`. I did not merge. Main has not changed `page-reader.ts`, `sites.py`, `fetch.py`, `config.py` or the discovery config since then.
8. I changed two test titles with `sed -i`, which the brief forbids. The change is only those two titles.

## Lines for STATUS.md

- pxread: Tilly's page reader makes no request to any site discovery refuses or holds (ticket sites, Hustlesasa under both names, Luma, listing and social sites), after redirects and in odd spellings too. One list, made from discovery's, with a test that fails when they differ. Open: the finder drops a search result it could not read instead of linking it.

## docs/OPEN-ITEMS.md

- Can be deleted: row `pex06 check 2, #1`. The sentence above the table, "The major in pex06 check 2 was not caused by that work. Settle it before any partner email is sent.", can go with it.
- Row to add: `pxread | services/agents/src/finder/router.ts (level 2, the catch after tools.pages.fetch) | A search result whose page is refused is dropped, not linked, and the "sources slow" note may show. | minor`
