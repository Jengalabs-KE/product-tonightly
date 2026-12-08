Status: finished
Model and effort I ran as: opus, medium

What I did: Ticket sites and the Luma feed now run only with a recorded permission (by, date, kept_at); Luma is off until D6. Madfun, Myjiji, allevents.in, KenyaBuzz, EatOut, Nairobi Restaurant Week and Eat App join Hustlesasa as never read. Venue feeds are read one URL at a time once cleared.
Ticket links must be an official event page (discovery and the API form). A request to pay a person (English, Swahili, Sheng, spaced and +254 numbers, "Till: 07..") goes to a person with no payment route, and the number is removed from every kept field.
New `discovery events-coverage`: live events from now to midnight ending day 14 (Nairobi time), by area (zeros and "no area" listed) and by source. Counts only.

Files changed:
- services/discovery/src/discovery/sites.py (new never-read sites; permission_problem, check_permission, check_permissions, cleared_feeds; `cleared` URLs checked too)
- services/discovery/src/discovery/adapters/ticketing.py (refuses without a permission)
- services/discovery/src/discovery/adapters/feeds.py (Luma refuses without a permission; ical/rss read only cleared URLs)
- services/discovery/src/discovery/privacy.py (wider phone match; personal pay rule; new ticket_link)
- services/discovery/src/discovery/normalise.py (ticket_link for every adapter; personal pay checked over every field; no_payment_route flag; area scrubbed)
- services/discovery/src/discovery/scoring.py (reason text; still maps to payment_to_personal_number)
- services/discovery/src/discovery/event_coverage.py (new)
- services/discovery/README.md
- apps/api/src/modules/submissions/queue.ts, routes.ts, README.md
- apps/api/test/submissions/personal-pay.test.ts (new, needs no database)
- services/discovery/tests/test_ps206_event_sources.py (new)
- services/discovery/tests/test_b26lite.py, test_cheap.py, test_plb26b_parsers.py and three fixture configs: a made-up `permission` (and `cleared`) record on the test sources so the offline tests still read saved pages. One test now uses `poster:whatsapp` instead of Luma (Luma is off).
Wiring files touched: services/discovery/src/discovery/cli.py (check_permissions after load_city in `_setup` and `_scheduler`; new `events-coverage` command), services/discovery/config/cities/nairobi.toml

Sources on and off in the committed config (and why):
- On: jsonld:seeds (venue pages; clearance list is ps205's), poster:whatsapp (posters, the T51 fallback). Submissions reach the queue through the API form (B31), not the crawler.
- Off: luma:nairobi (D6 not given), ticketing:ticketsasa and ticketing:quicket (D5 not given), ticketing:mookh (no written consent), ical:venues and rss:organisers (no feed cleared; `cleared = []`), vendor, social and inbox sources (unchanged).
- Never read (no parser): Madfun, Myjiji, allevents.in, KenyaBuzz, Hustlesasa, EatOut, Nairobi Restaurant Week, Eat App, Eventbrite, Meetup, Facebook, Instagram, TikTok, Google Maps.

Tests run and result:
- `uv run pytest tests/test_adapters.py tests/test_b26lite.py tests/test_clean_and_score.py tests/test_ps206_event_sources.py tests/test_basics.py tests/test_cheap.py tests/test_plb26b_parsers.py tests/test_review_regressions.py tests/test_review_round1.py tests/test_cli.py tests/test_seedapply.py`: pass. "338 passed, 49 skipped in 2.28s" (skips are the Postgres cases).
- Whole discovery suite `uv run pytest tests`: pass. "675 passed, 82 skipped in 8.16s".
- `uv run discovery run --source all --city nairobi --dry-run --fixtures tests/fixtures --now 2026-12-03T09:00:00+03:00`: runs, exit 0. "Discovery run: nairobi, sources luma:nairobi, ical:venues, rss:organisers, jsonld:seeds, vendor:apify, poster:inbox, submissions:form, poster:whatsapp (DRY RUN, nothing saved) / 27 raw items -> 24 records, 2 merged. / Would publish 2, queue for a person 17, reject or hold 5." (The fixture config carries a made-up Luma permission and cleared feeds.)
- `pnpm install --frozen-lockfile`: installed; exits non-zero only for pnpm's "Ignored build scripts: esbuild, sharp" notice (same as earlier hand-overs).
- `pnpm turbo run lint typecheck --filter=@tonightly/api`: could not run here. Turbo fails to spawn any task in this container ("@tonightly/geo#build: ERROR unable to spawn child process: Exec format error (os error 8)"), before any of my code is touched; not checked on origin/main. I ran the same steps directly: `pnpm --filter @tonightly/geo --filter @tonightly/huddle-engine run build` (Done), then in apps/api `pnpm run typecheck` (exit 0) and `pnpm run lint` (exit 0).
- `TEST_DB_REUSE=1 pnpm exec vitest run test/submissions/personal-pay.test.ts` (no database used): "Test Files 1 passed (1) / Tests 33 passed (33)".

Database tests owed (server gate):
- services/discovery Postgres cases (the 82 skipped; run with DISCOVERY_TEST_DATABASE_URL), at least tests/test_writer.py, tests/test_b26lite.py, tests/test_store_freshness_takedown.py.
- apps/api/test/submissions (submissions.test.ts; "events within 48 hours ... risky ones carry their reasons" still expects payment_to_personal_number for "Pay 0712 345 678 by M-Pesa", which the new rule gives).
- pgTAP supabase/tests/b31_parties_submissions_test.sql (unchanged SQL, but the route now stores scrubbed fields).

Self-check against the brief:
- No ticket or listing site and not Luma is read with the committed config: test_the_committed_config_reads_no_ticket_or_listing_site_and_not_luma loads nairobi.toml. Pass.
- A ticket source enabled without a recorded permission is refused: test_a_ticket_source_or_luma_switched_on_without_a_recorded_permission_is_refused (mookh, ticketsasa, quicket, luma; config check and adapter, no request made) and test_a_half_recorded_permission_is_refused_and_a_full_one_passes. Pass.
- Links or configs pointing at the newly listed sites are refused: test_a_config_or_link_pointing_at_a_never_read_site_is_refused, one case per host (madfun, myjiji, allevents.in, kenyabuzz, eatout, nairobirestaurantweek, eatapp, hustle.events), plus the fetcher test. Pass.
- tel:, WhatsApp, shortener and number-carrying links never become a ticket link; a normal event page does: 23 drop cases and 7 keep cases (Python), 12 and 4 (API). Pass.
- Personal-pay-only event is queued, no payment route, no number in any stored or published field; Paybill or business Till with an official page is not personal: submission, poster and feed cases, Swahili, Sheng and +254 forms; Paybill cases kept. Pass.
- One cleared feed on while others in its source stay unread: test_one_cleared_feed_is_read_and_the_uncleared_one_in_the_same_source_is_not. Pass.
- Coverage handles the 14-day edge in Nairobi time, cancelled and past, no area and zero areas: test_the_14_day_window..., test_the_count_handles_the_edge..., test_an_empty_store..., and the CLI test on a real fixture run. Pass.
- Hand-over lists sources on and off and why, the database tests owed, says finished, and is pushed: this file.

Known limits:
- Host names for Myjiji (myjiji.co.ke, myjiji.com) and Nairobi Restaurant Week (nairobirestaurantweek.co.ke) are my best reading; plan/18 is not on main and I did not look them up. Confirm and add any other host in sites.py.
- "Links refused" for the new sites means fetch targets (config, seeds, fetcher). A ticket link to an event page on Madfun etc. is still shown, because plan/18 says "link out meanwhile".
- The 14-day window is today plus 13 days (now until midnight starting day 15, Nairobi time). Sold-out events count; postponed do not. An event from two sources counts in both source rows.
- The draft text a user typed (event_submissions.payload.text and link, saved at createSubmission) is the submitter's own row and is not rewritten; only the confirmed fields, the candidate and the evidence are scrubbed.
- A wider phone match may also blank a date written "01 12 2026 19" (digit groups with single spaces) in free text. Dates in normal forms are left alone (tested).
- A source link URL (SourceLink.url, the page we read) is not changed even if it carries a number; ticket links are.

What is left or risky:
- Luma is now off until D6. It was the main live event source, so live event counts will drop.
- 14-day target: with only what is allowed on (submissions, WhatsApp posters, cleared venue pages through jsonld:seeds), the target is unlikely to be met until Nilay says yes to D6 (Luma) or venue feeds are cleared one by one. I could not count real numbers: there is no live database here. Run `uv run discovery events-coverage --city nairobi` on the server to see it.
- Outside my list, suggested: services/discovery/src/discovery/config.py, in load_city after building each SourceConfig, call `check_permission(s["id"], s["adapter"], bool(s.get("enabled", True)), options)` from sites.py. Today the CLI and the adapters refuse, but `CityConfig.held_hosts()` treats an enabled-without-permission ticket site as not held for other paths (link checks, redirects) if someone calls load_city directly and skips the CLI.
- dedupe.py (not mine) keeps a list of flags carried across merges; `no_payment_route` is not in it. It is only a label; the reason text and personal_mpesa do carry.
- No reply to Nilay needed.

## Founder said
nothing
