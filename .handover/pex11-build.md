Status: finished
Model and effort I ran as: sonnet (Sonnet 5.5), high
What I did: Wrote `services/discovery/src/discovery/seedapply.py`: it reads the feed seed list and an optional finder proposal, picks the rows that may be used, and builds the `urls` of `ical:venues` and `rss:organisers` plus the generated block of the new markup list. It makes no network call.
Ran it for real on `ops/sources/event-feeds.csv` (no finder file): 66 sources chosen (ical 2, rss 55, markup 9), 3 left out.
Added 32 tests on made-up `.example` fixtures. Both feed sources are `enabled = false`; `jsonld:seeds` and `nairobi-jsonld.txt` are untouched.
Files changed:
- services/discovery/src/discovery/seedapply.py (new)
- services/discovery/config/cities/nairobi.toml (only `urls` and `enabled` of `ical:venues` and `rss:organisers`)
- services/discovery/config/seeds/nairobi-jsonld-proposed.txt (new; the hand-kept KICC line plus one generated block)
- services/discovery/tests/test_seedapply.py (new)
- services/discovery/tests/fixtures/seedapply/** (new: seed-list.csv, proposal.json, proposal-untouched.json, optout.json, config/cities/nairobi.toml and config/seeds/nairobi-jsonld.txt copies)
- .handover/pex11-build.md
Wiring files touched: none (`cli.py`, `config.py`, `seedprobe.py`, `optout.py`, `config/optout.json` and `ops/sources/event-feeds.csv` are unchanged; the live `config/seeds/nairobi-jsonld.txt` is byte for byte the same)
Tests run and result:
- `uv sync` in services/discovery: ok.
- `uv run pytest tests/test_seedapply.py`: pass. `32 passed in 0.57s`
- `uv run pytest` (whole offline suite): pass. `486 passed, 82 skipped, 4912 warnings in 10.00s` (the 82 skips are the Postgres tests; `DISCOVERY_TEST_DATABASE_URL` is not set. The warnings are old ones from `pages.py`.)
- `python3 -m py_compile src/discovery/seedapply.py`: ok.
- `git diff --stat 453b523 -- tests` shows only new files (there is no `origin/main` ref in this cloud clone, so the base commit 453b523 stands in for it). No GitHub Action or `gh workflow` command was run.
Real run (from services/discovery, no finder file, empty opt-out list as in `config/optout.json`):
- seed list rows: 69, none without a feed address
- chosen: 66 = ical:venues 2, rss:organisers 55, markup block 9
- left out: 3 = `robots-not-allowed` 2 (Business Today, Ghafla: the two `disallowed` rows), `no-parser-site` 1 (Meetup Nairobi: meetup.com is a site we never read)
- sources turned on: 0
Self-check against the brief:
- Only approved finder rows are used (`test_finder_row_needs_approval`): approved true and switch on is in; approved false is out.
- Off or loose approval never added (`test_off_or_loose_approval_is_never_added`): a row with approved true and switch off, `"true"`, `1`, a missing key, switch `"ON"` and switch `true` are all left out with reasons.
- Untouched proposal adds nothing (`test_untouched_proposal_adds_nothing`, plus `test_untouched_proposal_gives_the_same_files_as_no_proposal`): a real-shaped proposal with every row off and approved false gives zero finder sources, and the written files are byte for byte the same as with no finder file.
- Robots not allowed is left out, for the seed list and the finder (`test_robots_not_allowed_is_left_out`; `test_real_seed_list_gives_40_or_more_sources` checks the two real `disallowed` rows are out).
- Social, Google, opted-out domain and URL, held ticket host (on the site address and on the feed address alone) and no-parser site are each left out with their own reason (`test_refused_optout_held_and_no_parser_hosts`). The opt-out list is read from the file the caller names (`test_the_opt_out_list_comes_from_the_file_the_caller_names`); an entry added later removes the source on the next run (`test_optout_added_later_removes_source`).
- Types route to the right list; `webcal://` becomes `https://`; sitemap and unknown types and a non-web address (`ftp://`) are left out (`test_types_route_to_the_right_list`, `test_web_address_rules`).
- One source per address (host case, `www.`, trailing slash, fragment); the seed-list row wins over a finder row (`test_same_address_is_one_source`).
- The city file still loads, carries the chosen urls in order, both sources are `enabled = false`, and every other line is the same (`test_city_file_still_loads_and_only_named_keys_change`, comparing the text outside the named keys; `test_render_city_file_sets_enabled_when_the_key_is_there_or_missing`; `test_render_city_file_raises_when_a_table_is_missing`).
- The markup list keeps the hand-kept line, gets one generated block, and the hand-kept URL is not repeated in it (`test_markup_seed_block_keeps_hand_lines`, `test_render_markup_seeds_replaces_the_block_in_place`).
- Re-running changes no byte (`test_rerun_changes_nothing`); finder rows in the reverse order give the same files (`test_finder_row_order_does_not_change_the_lists`).
- A removed row leaves the lists and a hand-kept line stays (`test_removed_row_leaves_the_lists`).
- A failed apply changes no file: a city file with no `rss:organisers` table raises and nothing is changed or added (`test_failed_apply_changes_no_file`); a failed replace puts the first file back (`test_failed_replace_puts_the_files_back`).
- A dry run writes nothing and prints the report; `main` is a dry run unless `--write` is given (`test_dry_run_writes_nothing`).
- 40 or more real sources, none of the two `disallowed` rows: 66 (`test_real_seed_list_gives_40_or_more_sources`).
- No network and no model: the module's imports are standard library plus the service's own modules, with `urllib.parse` only (`test_no_network_no_model_imports`). Every test runs under the suite's network guard.
- No personal data: no email address or phone number in the fixtures or in the generated lines (`test_no_personal_data_in_output`, over the fixture output and the real output).
- The real result is committed and the live file loads (`test_live_city_file_loads_with_the_generated_lists`; `test_real_files_are_up_to_date` re-runs the apply as a dry run and sees no change). `git diff 453b523 -- services/discovery/config` shows only `enabled = false` and `urls` of the two feed sources, and the new proposed list.
- The whole suite passes with no existing test file changed (the count lines above).
Known limits (choices where the brief was silent or two lines disagreed):
- The brief says both "finder rows in their file order" and "the finder order is not part of the result". I followed the Done-when test: finder sources are sorted by address, so any order of the same rows gives the same files. The seed list keeps its own order and always comes first. When two finder rows spell one address differently, the first by address and spelling wins, not the first in the file.
- The brief's step 3 says to commit `config/seeds/nairobi-jsonld.txt`. The override wins: that file is not changed, and the markup list goes to `nairobi-jsonld-proposed.txt`. On a first run the proposed file starts from a copy of the live file's text, so it keeps the hand-kept KICC line; after that it is read and rewritten on its own. The live file is only ever read.
- `render_city_file` does not touch `jsonld:seeds` at all (the override), so `enabled` of `jsonld:seeds` stays as it was (it has no key, so it counts as on). A test fixes that.
- Dedupe ignores the scheme as well (`http://x/a` and `https://x/a` are one source), so one feed is not read twice. It only removes sources.
- A seed-list or finder row is checked on both its feed address and its site address for refused host, opt-out, held host and no-parser site. This can only leave out more, never add.
- `robots_status` must be exactly `allowed` after trimming spaces. A feed address with spaces, control characters, a login in it (`user:pw@`) or a bad port is "not a web address". A fragment is dropped from the address, since `#` starts a comment in the seed file.
- `webcals://` is also changed to `https://`.
- `apply_seeds` names its folder argument `city_dir` as asked; it is the config folder that holds `cities/` and `seeds/`, and it takes `city="nairobi"` as a keyword. `load_seed_rows` returns `(rows, skipped_count)`. `choose_sources` takes the city config (for `held_hosts()`) or the host names themselves.
- The real-list tests (`test_live_city_file_loads_with_the_generated_lists`, `test_real_files_are_up_to_date`) read the live repo files, so they go red if someone edits the seed list or the city file without running the apply again. That is on purpose.
- The proposed markup list holds 9 pages (Luma is in it; Luma's terms are still unread, which is part of decision 3). Nothing reads the list yet.
What is left or risky:
- The server part of row `pex11` is still open: the real night run. It waits for decision 3 (the terms of the public feeds). It turns `ical:venues`, `rss:organisers` and the markup list on (and wires `nairobi-jsonld-proposed.txt` into `jsonld:seeds`), and the night report must show 40 or more sources read, zero spend and zero blocked-host retries.
- On this branch the three sources are `enabled = false` for that reason: `ical:venues` and `rss:organisers` are switched off, and `jsonld:seeds` still reads only its one hand-kept line.
- Some of the 55 rss rows are `press leads` (news feeds), not events. Choosing them is the rule of this part; whether to read them all is for the server part and Nilay.
- This clone has no `origin/main` ref, so the diff checks used base commit 453b523.
Blocked on (only if blocked): nothing

## Founder said
nothing
