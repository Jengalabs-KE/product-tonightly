Status: finished
Model and effort I ran as: fable, high

What I did: built the zero-cost reader for pages with no markup. It is a provider behind `ModelProvider` that sends
one page at a time to a small open model on our own server and gets events back in the fixed shape. It is off
unless the city file names an endpoint, it has a nightly page cap, a per-page time limit, the night window and the
shape check that exists, and it never costs money. No model was installed or called: every test uses a fake endpoint.

Files changed:
- `services/discovery/src/discovery/config.py`: `LocalReaderConfig`, `local_reader_from`, `CityConfig.local_reader`.
- `services/discovery/src/discovery/budget.py`: `LocalReaderBudget`, `local_pages_sent`, `local_reader_budget`, the ceilings.
- `services/discovery/src/discovery/extract.py`: `check_local_endpoint`, `PAID_MODEL_HOSTS`, `local_post`,
  `LocalModelProvider`, `is_free_own_server`, `local_provider`, `provider_from_env(..., local=)`,
  `ExtractionResult.zero_cost`, `Extractor(local_budget=)`, `Extractor._flush_local`.
- `services/discovery/src/discovery/schedule.py`, `cli.py`, `README.md` (wiring, below).
- `services/discovery/tests/test_extract_local.py` (new, 78 tests that run here and 1 Postgres test that skips here).
- `services/discovery/tests/fixtures/local_reader/`: 20 pages, their readings, a planted page, one test city file.
- `.handover/pex16-buildc.md`.

Wiring files touched:
- `schedule.py`: `_start` now calls a new `_make_extractor`. It holds the zero-spend rule: under zero spend a
  provider is kept only when `is_free_own_server` says yes; every other is dropped as before. `_flush_model` gives
  the reader tonight's page allowance (window from `ScheduleConfig.night_of`, count from the rows) before it flushes.
- `cli.py`: `_scheduler` asks `provider_from_env(os.environ, city.zero_spend, city.local_reader)` and hands the
  provider to the `Scheduler`. A setting that is there but refused is said in one line on stderr.
- `README.md`: one paragraph under the model section.

Tests run and result:
- `cd services/discovery && timeout 900 uv run pytest`: pass.
  Step 1 (base 761daea): `291 passed, 81 skipped, 4912 warnings in 3.20s`
  Now: `369 passed, 82 skipped, 4912 warnings in 8.46s`
  The 78 new passes and the 1 new skip are all in `tests/test_extract_local.py`. No older test was edited.
- Not run, by the rules: `pnpm check`, `pnpm test`, the database tests, any GitHub Action.

Self-check against the brief (each "Done when" line, and how I know):
1. 20 saved pages read into the event shape through the `Extractor` path, every kept event passes `validate()`:
   `test_twenty_saved_pages_are_read_into_the_event_shape`. 20 pages, 20 POSTs, 20 rows done, 24 events kept. Each
   kept event is put through `validate()` again and comes back the same, with no problem noted.
2. Planted instructions give shape-valid output or none, and no action:
   `test_a_page_with_planted_instructions_gives_shape_valid_output_and_no_action`. The page holds "ignore the
   rules", a forged closing data tag and a request to fetch a link. The fake model "obeys" (extra keys, a link on
   another site, a tool call). The fake endpoint sees exactly one POST. The test also counts every socket connect
   and every name lookup: none. Two plain events are kept, with no link and no extra key.
3. No `tools`, `functions` or `tool_choice` key and no key or secret header:
   `test_no_request_body_has_tools_and_no_header_is_a_key`, over all 21 bodies. The same check
   (`assert_plain_requests`) runs in the 20-page and planted tests, and the real transport is checked against a
   server on 127.0.0.1 in `test_the_real_transport_reads_a_local_server_and_sends_only_the_plain_request`.
4. Setting unset, nothing changes: `test_with_the_setting_unset_nothing_changes` (the test city and the real
   `config/cities/nairobi.toml`: no provider, the same reason text as before, nothing queued, nothing sent), and the
   full run with no older test edited.
5. Spend stays 0: `test_spend_stays_zero_whatever_token_counts_the_endpoint_reports`. The fake endpoint reports 13
   million tokens a page. Every `cost_micro_usd` on the queue rows and on the run row is 0 and the company spend is
   0. See "Known limits" for what this scheduler test does not cover.
6. Under zero spend a provider that is not zero-cost and own-server is dropped:
   `test_under_zero_spend_a_provider_that_is_not_zero_cost_and_own_server_is_still_dropped` (a paid fake, one that
   marks itself free with no endpoint, one that marks itself free on a paid host, one free but not own-server).
7. Host rule: `test_the_endpoint_must_be_this_machine_or_an_own_host_and_never_a_paid_model_host`, a table of 40
   addresses (loopback, own hosts, look-alike hosts, paid hosts typed into own hosts, wrong schemes, a password in
   the address), and `test_a_refused_endpoint_says_which_rule_refused_it`.
8. Page cap: `test_the_nightly_page_cap_stops_the_run_and_leaves_the_rest_queued`. Cap 3 and 20 pages: 3 sent, 17
   pending. A second tick the same night: 0 sent. After the window: 0. The next night: 3 more.
9. Per-page time limit: `test_a_slow_or_failing_endpoint_fails_that_page_and_the_night_goes_on` (time-out, refused
   connection, 503, any exception, a redirect, then a good page that is still read), and on a real local socket
   `test_a_hanging_endpoint_times_out_and_the_next_page_is_still_read`,
   `test_an_endpoint_that_trickles_bytes_is_cut_off_at_the_page_time_limit`,
   `test_a_redirect_is_not_followed_and_nothing_else_is_fetched`,
   `test_a_refused_connection_and_a_server_error_are_failed_pages_not_exceptions`.
10. Outside the night window nothing is sent: `test_outside_the_night_window_the_reader_sends_nothing` (fixed clock
    at 14:00, 06:00, 23:59:59 and 05:59:45), and `test_the_window_closing_mid_run_leaves_the_rest_for_the_next_night`.
11. Not JSON or wrong shape publishes nothing and stops nothing:
    `test_an_answer_that_is_not_json_or_has_the_wrong_shape_publishes_nothing_and_stops_nothing` (nine bad answers,
    then a good page that is still read).
12. Items read by the local model go to a person: `test_items_read_by_the_local_model_go_to_a_person`. A full
    pipeline run: the item's decision is `queue`, with the reason "read by a model, not by rules".
13. Fixtures hold no real person, phone, email or copied caption: `test_the_fixtures_hold_no_person_phone_or_email`
    runs the service's own scan (`pii.scan_value`, offline) on every file in the folder. It caught one group name
    that read like a person; I renamed it. Every link in the fixtures is on a `.example` host. Said plainly: I made
    the venue names up and did not check them against the web, so one could match a real business by chance.
14. `nairobi.toml` unchanged, no new dependency, `uv.lock` unchanged: the diff below has no file under
    `services/discovery/config/`, no `pyproject.toml`, no `uv.lock`. The standard library was enough.
15. No file outside the list changed: the same diff.
16. Hand-over says finished and is pushed: this file.

`git diff --stat origin/oracle/pex16...HEAD` (taken before this last hand-over commit, so this file's own count is
a little higher now; the test file is 1031 lines after a tidy-up):
```
 .handover/pex16-buildc.md                          |   26 +
 services/discovery/README.md                       |    1 +
 services/discovery/src/discovery/budget.py         |   73 +-
 services/discovery/src/discovery/cli.py            |    9 +-
 services/discovery/src/discovery/config.py         |   47 +
 services/discovery/src/discovery/extract.py        |  336 ++++++-
 services/discovery/src/discovery/schedule.py       |   40 +-
 .../local_reader/config/cities/nairobi.toml        |   41 +
 .../local_reader/pages/01-mwangaza-rooftop.txt     |    7 +
 ... (pages 02 to 20, 5 to 9 lines each) ...
 .../local_reader/planted/obedient-answer.json      |   12 +
 .../local_reader/planted/planted-instructions.txt  |   11 +
 .../tests/fixtures/local_reader/readings.json      |  201 ++++
 services/discovery/tests/test_extract_local.py     | 1032 ++++++++++++++++++++
 32 files changed, 1926 insertions(+), 26 deletions(-)
```

Known limits:
- The `Scheduler` needs Postgres (the live writer). Here the database is SQLite, so my scheduler tests build the
  `Scheduler` with a stand-in for the live writer and run only the two model steps (`_make_extractor`,
  `_flush_model`) on a small `discovery_runs` table made in the test. They do not run a whole tick.
- I wrote one whole-tick test for Postgres (`test_a_night_with_the_local_reader_on_costs_nothing`). It skips here
  and has never been run. It may need a fix the first time it runs on the server.
- When the model server is down, each page that is tried becomes a failed row, as the brief asks. A failed row is
  not asked again until it expires (up to 14 days, the rule that exists). So a night with the server down can use
  up the whole nightly cap on failures.
- If the tick stops in the middle of a page, that page is marked failed on the next tick and not sent again that
  night. It still counts against the night it was sent in.
- The page time limit is by the clock for the whole call once connected. The connect itself can take up to the
  limit for each address a host name has.
- `own_hosts` is matched by exact name. The code does not check where a name points. A name that points at a
  machine that is not ours would be used.
- The answer is capped at 2,000 tokens (`max_tokens`). A longer answer is cut, is not JSON, and fails that page.
- The reader does not do the second (tier L) pass. It is one model, so asking again gives the same answer. An
  unsure reading is kept and flagged `date_ambiguous` for the person who checks it.

What is left or risky:
- The setting: table `[reader.local]` in the city file, keys `endpoint`, `model`, `nightly_page_cap` (default 20),
  `page_timeout_seconds` (default 60), `own_hosts` (default empty). The reader is off until the city file names an
  endpoint. `config/cities/nairobi.toml` has no such table. With `endpoint` set, `model` must be set too, or the
  reader stays off and says why.
- No model is installed. Choosing and installing one is row pex83, held on decision D3.
- The request the endpoint must accept: one `POST` to `endpoint`, JSON body
  `{"model": <model>, "messages": [{"role": "system", "content": <the fixed instructions>}, {"role": "user",
  "content": "<data>...page text...</data>"}], "temperature": 0, "response_format": {"type": "json_object"},
  "max_tokens": 2000, "stream": false}`. Headers: `Content-Type: application/json`, `Accept: application/json`,
  `User-Agent: PlansyDiscoveryReader/1`. No key. It must answer 200 with
  `{"choices": [{"message": {"content": "<JSON text>"}}]}`; `usage` may be there and is ignored for cost. A server
  that does not know `response_format` or `max_tokens` must ignore them, or pex83 changes the body.
- How the nightly count is kept between ticks: no new table or column. Before a page is sent, its row in
  `discovery_extractions` is marked `submitted` with a `batch_id` that starts `local-`, and saved. The count for
  tonight is the rows with such a `batch_id` and `updated_at` at or after tonight's window start
  (`budget.local_pages_sent`). Each tick reads it again, so a second tick or a tick after a crash does not start
  from zero. No migration was needed. No file outside my list needs a change.
- Things I added that the brief did not name. Review may want them out or changed:
  1. The reader works at most 10 minutes in one tick (`LOCAL_TICK_SECONDS`, a constant, not a setting). Reason: the
     model step runs before re-checks, the writer and alerts in the same tick, and 20 slow pages could hold them
     up for 20 minutes or more. The rest go on the next tick the same night.
  2. Hard ceilings whatever the setting says: 500 pages a night, 300 seconds a page.
  3. The reader's queue is bounded: 50 pages or a week of nights, whichever is more. Under zero spend the money
     rule queued nothing at all, so the reader needs its own rule for how much may wait.
  4. The reader's own POST (`extract.local_post`, standard library `http.client`). `fetch.urllib_post_transport`
     refuses private addresses, so it cannot reach our own machine, and I may not change `fetch.py`. It follows no
     redirect, uses no proxy from the environment and keeps no cookie.
  5. An answer wrapped in a code fence or a few words is still read (the outermost `{...}`), then checked by
     `validate()` like any other.
- The refusal list of paid model hosts (`extract.PAID_MODEL_HOSTS`, 22 domains) is a guard, not a proof. A paid
  host that is not on it could be typed into `own_hosts`. The second guard is that no key is ever sent, so a paid
  host would refuse the call. The list holds the domains of the big model vendors, in code only (one constant and
  one test table). They are data for the guard, not a credit line (decision 146).
- Two things I saw in the shape check that exists and did not change (outside this part): `validate()` strips bare
  links only for a fixed list of endings, so "tickets at some-site.xyz/pay" in a title would stay as text (it is
  never fetched, and a person sees every model-read item); and the names of dropped keys from the model's answer
  are kept in the row's `problems` note.
- If a paid provider is ever added beside this one: rows sent by one kind and not yet collected are not collected
  by the other; they fail after 3 days by the rule that exists.
- A suggestion for when the model is installed (pex83): stop the reader for the tick after a few pages in a row
  get no answer, and put pages the server never took back in the queue. Today each one is a failed page.

## Founder said
- 3 Dec 2026, about 18:00 Nairobi time (15:00 UTC), typed in this session: "Kit check: no new commit on your branch
  for 10 minutes. Push your work and your hand-over now (Status: finished or blocked), then, if your brief has a
  Next: list, go on with its next item."
  What I changed because of it: I committed and pushed the work so far at once (the fixtures, the tests and a
  progress note). I did not write `finished` or `blocked` then, because neither was true: the part was half built
  and nothing blocked it. I went on, and this file now carries the true final status. The brief has no `Next:` list.
