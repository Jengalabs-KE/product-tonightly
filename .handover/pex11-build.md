Status: finished
Model and effort I ran as: sonnet (Sonnet 5.5), high
What I did: Wrote `seedapply.py` (offline: seed list + optional approved finder rows -> `urls` of `ical:venues` and `rss:organisers`, and the generated block of a new markup seed file), with 28 tests on made-up fixtures.
Ran it for real on the repo with no finder file: 66 sources chosen, 3 left out. Both feed sources are `enabled = false`; `jsonld:seeds` and `nairobi-jsonld.txt` are untouched (the override in the brief).
Files changed:
- services/discovery/src/discovery/seedapply.py (new)
- services/discovery/config/cities/nairobi.toml (only `urls` and `enabled` of `ical:venues` and `rss:organisers`)
- services/discovery/config/seeds/nairobi-jsonld-proposed.txt (new; read by nothing yet)
- services/discovery/tests/test_seedapply.py (new)
- services/discovery/tests/fixtures/seedapply/** (new: seed-list.csv, finder-proposal.json, finder-untouched.json, optout.json, a fixture city file and markup seed file)
- .handover/pex11-build.md (new)
Wiring files touched: none (`cli.py`, `config.py`, `seedprobe.py`, `optout.py`, `ops/sources/event-feeds.csv`, `config/optout.json` and `jsonld:seeds` are not changed; no existing test file is changed).

Tests run and result:
- `uv run pytest tests/test_seedapply.py`: pass. `28 passed in 0.34s`
- `uv run pytest` (whole offline service suite): pass. `482 passed, 82 skipped, 4912 warnings in 8.13s` (the 82 skips are the `postgres` tests, no database URL set, as the brief says)
- `python3 -m py_compile src/discovery/seedapply.py`: ok
- No GitHub Actions, no `gh workflow`, no CI run.

The real run (`python -m discovery.seedapply --seed-list ../../ops/sources/event-feeds.csv --city nairobi --write`, no finder file, live `config/optout.json`):
- chosen 66: `ical:venues` 2, `rss:organisers` 55, markup seeds 9
- left out 3: Business Today and Ghafla (robots.txt `disallowed`), Meetup Nairobi (a site we never read)
- 69 rows read from the seed list, 0 finder rows, 0 rows without a feed address
- `git diff 453b523 -- services/discovery/config` shows only added `urls` lines, added `enabled = false` lines, and the two removed `urls = []` lines. `nairobi-jsonld.txt` is not in the diff.

Self-check against the brief:
- Only approved finder rows used: `test_finder_row_needs_approval` (approved true + on is in; approved false is not, reason "not approved").
- Off or loose approval never added: `test_off_or_loose_approval_is_never_added` (switch off; `"true"`, `1`, no key; switch `"ON"`, `"true"`, `1`, `True`, `None`, `""` all refused). The check is `approved is True` and `switch == "on"`.
- Untouched real-shaped proposal adds nothing: `test_untouched_proposal_adds_nothing` (4 rows, all off/false, zero finder sources; result equals the no-finder result).
- Robots not allowed left out with reason, from both files: `test_robots_not_allowed_is_left_out`; the real list's two `disallowed` rows are checked in `test_real_seed_list_gives_40_or_more_sources`.
- Social, Google, opted-out, held ticket host, no-parser site, each with its reason: `test_refused_optout_held_and_no_parser_hosts`. The opt-out file is the one the caller names, and a later entry removes the source on the next run: `test_optout_added_later_removes_source`.
- Types go to the right list, webcal becomes https, non-web address left out, sitemap and unknown type left out: `test_types_route_to_the_right_list`, `test_web_address_and_address_key`.
- One address is one source, seed list wins over finder: `test_same_address_is_one_source`.
- City file stays valid, only named keys change, line by line: `test_city_file_still_loads_and_only_named_keys_change` (reads back with `load_city` and `tomllib`; `jsonld:seeds` table is byte for byte the same text). `test_render_city_file_empty_lists_and_errors` covers empty lists, missing table, and a quote in a URL.
- Markup file keeps the hand line, one block, hand URL not repeated: `test_markup_seed_block_keeps_hand_lines`, `test_render_markup_seeds_first_run_and_errors`, `test_missing_markup_file_is_created_with_a_header`.
- Rerun changes nothing (bytes and even modification time): `test_rerun_changes_nothing`. Finder row order does not change the files: `test_finder_row_order_does_not_change_the_lists`.
- Removed row leaves the lists, hand-kept line stays: `test_removed_row_leaves_the_lists`.
- Failed write leaves files as they were: `test_failed_apply_changes_no_file` (missing `rss:organisers` table raises, no file and no temp file changes), plus `test_failed_replace_puts_the_first_file_back` and `test_new_city_file_is_checked_before_it_is_put_in_place`.
- Dry run writes nothing and prints the report, `main` default: `test_dry_run_writes_nothing`, `test_main_reports_a_failure_and_changes_nothing`.
- Real list gives 40 or more, none of the two disallowed rows: `test_real_seed_list_gives_40_or_more_sources` (66; empty opt-out list, live city file).
- No network, no model: `test_no_network_no_model_imports` (the module's own imports are an allowed list: standard library plus `.config`, `.optout`, `.seedprobe`, `.sites`) and the suite's `no_network` guard runs in every test.
- No personal data: `test_no_personal_data_in_output` (no email or phone-like text in fixture output, fixtures, or the real generated lines).
- Real result committed and loads: `test_live_city_file_loads_with_the_generated_lists` (live `load_city("nairobi")`, lists equal to what a fresh run gives, `jsonld:seeds` still on its one hand-kept line and still `enabled` by default, the new file holds the markup list, and a dry run on the live files says "nothing would change").
- Whole suite passes, no existing test file changed: the count lines above; `git status` shows only new test files.

Known limits (choices where the brief was silent or two lines disagreed; each is fixed by a test):
- The brief's order rule says finder rows come "in their file order", but its test line says finder file order must not change the result. I sort finder rows by their normalised address (a stable sort, so the same address twice keeps file order and the first wins). Seed-list rows keep file order.
- `city_dir` in `apply_seeds` means the service's config folder (it holds `cities/<city>.toml` and `seeds/`). The markup file is `seeds/<city>-jsonld-proposed.txt`; if it is missing it is created with a short header. In the real repo I created it first with the header and a copy of the one hand-kept KICC line from `nairobi-jsonld.txt`, so it is ready to replace the live list later. `nairobi-jsonld.txt` itself is not read or changed.
- Override applied: `render_city_file` does not touch the `jsonld:seeds` table at all (the brief's "enabled = false in all three tables" is read as "unchanged" for it).
- Dedupe key: scheme and host in lower case, `www.` ignored, trailing slash and fragment ignored; the query stays in the key (`?ical=1`) and the path keeps its case; `http` and `https` are different addresses. One address is one source across all lists.
- Checks per row, in order: finder approval, robots result, web address, refused host (feed host or site host), opt-out (feed or site address, and the source name as a venue or organiser), held ticket host (feed or site host), no-parser site (feed address), type, repeated address. The first failure is the reason. I also check the opt-out venue and organiser names; that only removes sources, never adds one.
- The edit is text-based: a table must have a `urls` key (else it raises); the old `urls` value is replaced including any comment on that line; `enabled` keeps its own trailing comment; `enabled = false` is added after `cadence` when missing. Multi-line TOML strings inside these two tables are not supported (none exist). Before any write, the new file is parsed and compared to the old one: only `urls` and `enabled` of the two sources may differ.
- Writing: temp files in the same folder, checked with `tomllib` and `load_city`, then `os.replace`; if the second replace fails, the first file is put back. A power cut between the two replaces is not covered.
- `test_live_city_file_loads_with_the_generated_lists` fails when the seed list or opt-out list changes and the lists were not regenerated. That is on purpose: it says to re-run the apply. When the server part later applies finder rows to the live files, that test needs to name the finder file.
- `STATUS.md` is not updated: it is not on this part's file list.

What is left or risky:
- Row `pex11`, the server part is still open: the real night run. It waits for decision 3 (the terms of the public feeds, including the Luma and Meetup rows), then turns `ical:venues`, `rss:organisers` and (via the new `jsonld:seeds` seed file) the markup list on, and must show 40 or more sources read, zero spend and zero blocked-host retries in the night report. This part makes no network call and does not do any of that.
- The three sources are `enabled = false` on this branch for that reason: `ical:venues` and `rss:organisers` are off with their new `urls`, and `jsonld:seeds` is unchanged and still reads only the one hand-kept line in `nairobi-jsonld.txt`. The new `nairobi-jsonld-proposed.txt` is read by nothing; the server part wires it in (the `seeds_file` change is not made here).
- The 9 markup pages and 55 RSS feeds are still `off` in `ops/sources/event-feeds.csv` (a person opens each row before it is switched on). The finder's real proposal is not applied here: no finder file exists in git.
- The branch name starts with `claude/` as assigned by this session; the repo's CLAUDE.md asks for `cloud/tonightly-<task>`. The brief says the assigned branch wins.

## Founder said
nothing
