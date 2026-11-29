# Status

## B02 discovery pipeline (branch `oracle/tonightly-discovery`, 30 Nov 2026)

### Done and working

- `services/discovery/`: Python 3.12 package (uv, pytest). 71 tests pass offline in about 2 seconds.
- Six adapters behind one interface (`fetch() -> list[RawItem]`), each recording source, URL, licence and fetched_at:
  - Luma city and calendar iCal feeds. **Live:** the public Nairobi city feed returned 9 real events.
  - Generic iCal and RSS/Atom feeds. **Live:** one public Luma organiser calendar read through it.
  - schema.org Event and LocalBusiness JSON-LD from a seed list. **Live:** two public Luma event pages read.
  - Vendor import in Apify Google Maps format, from a JSON file.
  - Poster to event: interface, stub reader, output checks, second pass.
  - User, venue and promoter submissions.
- Normaliser to the Event and Place shapes in docs 16 and 08 (KES, 10-category taxonomy, age limit, area, source links, our own one-line description).
- De-duplication with merge records that keep every source link and can be undone. On fixtures, one party seen on Luma, the venue's calendar and a ticket page becomes one event with 3 sources.
- Confidence score exactly as in doc 16, plus recency, and the publish / human check / reject rules, including every "always human" case in doc 16.
- Freshness re-check job (cancelled, sold out, moved, removed, closed), the doc 16 schedule, the stale rule, and `last_checked` on every item.
- Takedown (item, domain, URL, venue, organiser) that hides the item and its sources at once and adds the target to the opt-out list; vendor kill switch (`purge-source`).
- SQL for the sources, items, item sources, merges, queue, history, opt-outs, takedowns and re-checks tables in `services/discovery/sql/`. Applied twice without errors on Postgres 17 with PostGIS (the Supabase image already on the server, in a throwaway container).
- CLI: `discovery run --source luma --city nairobi --dry-run` prints what would be published, queued or rejected. Also `recheck`, `queue`, `resolve` (including merging a duplicate), `undo-merge`, `takedown`, `purge-source`, `sources`.
- `services/discovery/README.md`: adapters, scoring, freshness, takedown, how to add a source.

### Results

- Offline, all adapters (`--fixtures tests/fixtures --now 2026-12-03T09:00+03:00`): 27 raw items, 24 records, 2 merges. 2 published (0.97 each: a party seen on 3 sources, a restaurant whose own page agrees with the vendor), 17 to a person, 5 rejected or held. robots.txt block, bot-check page and opt-out all honoured.
- Live, Luma Nairobi (30 Nov): 9 events, all to a person, because a new source's first 20 items always go to a person. Score 0.68 to 0.72. Hosts who may be private people are withheld.

### Reviews (repo rule 7: repeat until clean)

- Round 1 (Opus): 2 blockers, 5 major, 7 minor. Blockers: a purged source came back on the next run; the next run could undo a re-check (a "moved" event could go live without a person). All fixed.
- Round 2 (Opus): 3 major, 3 minor, all from round-1 fixes (reinstated events stuck as cancelled, the "merged" resolution, one bad form field stopping a run). All fixed.
- Round 3 (Opus): clean, no blocker or major. Its 3 minor points are fixed too.
- Every finding has a regression test in `services/discovery/tests/test_review_regressions.py`.

### Stubbed

- **AI poster reader:** no AI key. `StubPosterReader` reads saved readings. Plug in a real model via `PosterReader.read()`.
- **Vendor data:** no vendor key or account. The adapter reads an Apify export file from `var/vendor/`.
- **Known venues:** only published places in the store plus a state file. B01's verified places should feed it.

### Assumptions (no questions asked mid-run)

- uv was not installed on the server and the system Python has no pip. uv was installed with pip into a scratch virtual environment outside the repo; nothing system-wide changed. Install uv properly on the server (free) before the next workstream.
- Starting reliability for types doc 16 does not name: organiser calendar 0.8, vendor 0.8, venue form 0.75, promoter form 0.7, forwarded poster 0.4.
- Organiser names are kept only when they look like a business or group, or come from the venue or promoter. Names that may be a person are withheld. Business events with no named organiser then go to a person.
- Vendor places are not forced to a person as "new venues" (it is a bulk base load), but they usually score 0.6 to 0.9 until a second source agrees. Agreement with B01's Overture places should lift most to publish.
- Online-only events are rejected (Tonightly lists places to go).
- "Busy venue" (weekly re-check) means 200 or more reviews until we have our own usage data.
- Fixtures are synthetic: fictional venues and organisers in the same formats as the real feeds, no personal data.

### Next

1. Merge: move `sql/001_discovery_queue_and_history.sql` into `supabase/migrations` after B01, and switch the store to Postgres.
2. Feed B01's verified Overture places into the venue registry, and match vendor places to them.
3. Ops: check the first 20 Luma items so `luma:nairobi` can be onboarded; build the seed list of venue, organiser and ticketing pages (robots.txt checked).
4. Plug in a real poster reader (vision model) and the vendor key when the founder decides.
5. Two doc 16 always-human rules are not built: "brand-new domain" for business events (needs a WHOIS or domain-age check) and "18+ with explicit imagery" (we never download images, so it needs the poster reader).
6. Schedule `run` and `recheck` (cron on jenga-cloud) once the database is shared.

## Founder said

- 29 Nov 2026: carry out brief B02 fully in this worktree on `oracle/tonightly-discovery`; commit and push the branch after every finished step; record anything the founder says here.

## 29 Nov 2026

- Done: repo, knowledge base (old Respia record + 2026 research), working name.
- Running: product docs, business plan, brand.
- Next: visual presentation, build plan (Fable), build workstreams.
