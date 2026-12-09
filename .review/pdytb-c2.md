# Check: pdytb, after round 2

Reviewer: a fresh session that did not write or review this code. Model: opus. Effort: high.
Fix read: `git diff 251c948f 3969f7c0` (merge of part fix2), `.handover/pdytb-fix2.md`, findings 1 and 2 of
`.review/pdytb-r2.md`. Other code read only where the fix calls it: `match.normalise`, `_find_name`,
`looks_like_person`, `build_query`, the `CANDIDATES` query, `private.admin_takedown_hold`,
`private.admin_add_optout`, `private.admin_remove_listing`, `admin_publish_candidate` (b21_01:348) and
`events_has_venue` (b08_04:52).

Check: 2
Fixed: 2
Still open: 0
Tests: pass

1. [major] supabase/migrations/20261209114000_pdytb_youtube_counts.sql:118 New, not brought by the fix and not one of round 2's two named cases: an event does not follow its place's own opt-outs by id. `ranking.youtube_optouts` ('place', id), which `takedown --place <id>` writes (youtube_db.py:182, YOUTUBE.md:199 "so no later run reads it"), and `ranking.buzz_optouts` ('place', id) are checked only for the place itself. After the fix an event is searched only when its title is its venue's name plus event words, so every searched event's query is the venue's name: "Jazz Night at Kiza Lounge" at an opted-out Kiza Lounge is still searched and its counts kept. A takedown with `--request` is covered by the hold; one without, and every buzz opt-out, is not. Fix: in the event branch add `or exists (select 1 from ranking.youtube_optouts o where o.kind = 'place' and o.id = e.place_id) or exists (select 1 from ranking.buzz_optouts o where o.kind = 'place' and o.id = e.place_id)`, and in `ranking.on_optout_youtube` also delete the counts of events at that place when `new.kind = 'place'` (as `on_removed_youtube` now does). One test each.
2. [minor] services/ingest/tonightly_ingest/youtube.py:330 A name in a non-Latin script vanishes in `normalise` (it keeps ASCII only), but `build_query` (:463) sends the raw title. "Kiza Lounge Live አበበ", "Kiza Lounge Live عمر", "Kiza Lounge Live Αλέξης" and "Kiza Lounge Live 周杰倫" (venue Kiza Lounge) all give `why_not` = None and the name goes to YouTube in the query. Rare in Nairobi listings, so minor. Fix: build an event's query from the venue's name (the words already matched), not the raw title; or skip an event whose title has letters `normalise` drops (compare `len(re.findall(r"\w", title))` before and after).

## Major 1 (person's name searched beside a place word or venue name): fixed

`event_is_only_its_venue` (youtube.py:321) now needs a linked venue whose name passes `looks_like_person`, finds
that name in the title, and skips the event if any word outside it is not an event, activity, filler or joining
word. A place word no longer clears anything. Checked with `why_not` and `build_query` (no request made):

- All six round 2 titles are skipped ("event title names no place"): "Bien Live at Kiza Lounge", "Nviiri Live at
  Carnivore", "Nyashinski Live at Alchemist Bar", "Otile Brown Album Launch at Kiza", "DJ Kalonje Live at Kiza
  Lounge", "Mejja Birthday Bash Club Edition".
- Person-like venue names skipped: "Mama Rocks", "Wanjiku's". "Mama Oliech Restaurant" passes, as it does as a place
  (same person check as places; not a change in rule).
- Names among filler and joining words skipped: "The Kiza Lounge Live and the Nviiri Show", "Kiza Lounge x Sauti
  Sol", "Kiza Lounge ft Bien", "The Bar Live with Bien".
- Accents and punctuation: "Bién Live @ Kiza-Lounge!" skipped; "Kiza-Lounge Live!!!", "KIZA LOUNGE: LIVE",
  "Café Deli Jazz Night" (venue Café Deli) searched, correctly.
- Repeated and partial names: "Kiza Kiza Live", "Kiza Lounge Kiza Lounge", "Kiz Live", "Kiza Lounge Bar Live"
  skipped (safe side); "Jazz Night at Kiza" (venue Kiza Lounge) searched, correctly.
- A listed performer in the title is still skipped ("could be a person's name").
- No venue (venue_text only) is never searched, as the fix hand-over lists.
- The one way round it: a name in a non-Latin script (finding 2, minor).

## Major 2 (event branch did not follow its venue): fixed for (a) and (b)

Every name checked against the schema: `public.events(venue_text, place_id, title, organiser_name,
listing_status)` (b08_04), `public.places(listing_status, name)`, `private.admin_takedown_hold(text, uuid)`,
`public.source_optouts(pattern, scope)`, `public.discovery_optouts(kind, value)`. A null `place_id` gives
`admin_takedown_hold('places', null)` = null, so no error and no false block.

- (a) venue_text only: `lower(btrim(e.venue_text))` is now compared with `source_optouts` (scope venue) and
  `discovery_optouts` venues (:126-133). Counts go at once: the statement triggers `pdytb_source_optout_youtube`
  and `pdytb_discovery_optout_youtube` run `youtube_delete_blocked`, which uses this rule; `admin_add_optout`
  writes both tables. The job also sweeps on every run.
- (b) removed place: `p.listing_status = 'removed'` blocks (:123); counts go at once through
  `pdytb_places_removed`, whose function now also deletes the counts of the place's events (:156-159).
  `admin_remove_listing` updates `listing_status`, so the trigger fires.
- (b) takedown hold on the place: `admin_takedown_hold('places', e.place_id)` blocks (:124); counts go at once
  through the statement trigger `pdytb_takedown_youtube` (insert or update of state, targets). This is the same
  rule the app uses to refuse publishing at a place (b21_01:348).
- Can the new code make an app remove or takedown fail? No: the place trigger only deletes from
  `ranking.youtube_counts` (no foreign key points at it, its own triggers are insert and update only), it is
  `security definer` with `search_path = ''`, and nulls give false.

## Did the fix break anything

- Earlier tests: `test_event_with_a_real_place_word_or_known_venue_is_still_searched` was replaced; it asserted
  the unsafe case of round 2. "Sunday Brunch Garden Party" is no longer searched (listed as a known limit). The
  `event()` helper now has a default venue and two pick-order titles changed; the order check is unchanged.
- Round 2 finding 3 (setup): fixed by reading. Test events always have a `venue_text` or a place, and only
  `pdytb_takedown_youtube` is disabled, so `takedown_requests_due` still sets `due_at`.
- The new database cases read correctly against the schema; ids, columns and function signatures match.

## Checks

- Ran: a probe of `why_not` and `build_query` on 34 titles (above). No request made.
- Ran, in `services/ingest`: `python3 -m pip install -r requirements-dev.txt`: ok.
- Ran: `timeout 900 python3 -m pytest -q -p no:cacheprovider tests/test_youtube.py tests/test_youtube_db.py`:
  `86 passed, 14 skipped in 0.26s`. The 14 skipped are all of `test_youtube_db.py` (no `DATABASE_URL` here).
- Ran: `ruff check tonightly_ingest tests`: `All checks passed!`.
- Owed to the server gate (no database here): the 14 database pytest cases, including the 4 new ones for
  major 2, and pgTAP `supabase/tests/pdytb_youtube_counts_test.sql`. Read against the schema only, not run, so
  the SQL of major 2 is fixed by reading, not yet proven.
