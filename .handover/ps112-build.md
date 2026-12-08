Status: finished
Model and effort I ran as: opus, medium

What I did: Added `deploy/model-server.sh` (runs an already-installed llama.cpp server, or Ollama, on 127.0.0.1
only; never downloads) and `deploy/night-batch.sh` (runs the pages or categories job from a settings file outside
the repo). Added the T21 category job `category_batch.py`, reusing night_batch's guards, with spare hosts off by default.

Files changed:
- services/discovery/deploy/model-server.sh (new)
- services/discovery/deploy/night-batch.sh (new)
- services/discovery/deploy/night-batch.env.example (new)
- services/discovery/src/discovery/category_batch.py (new)
- services/discovery/src/discovery/night_batch.py (`tick_wait` moved to module level so the category job reuses it;
  `--endpoint/--model/--page-cap/--page-timeout` flags and `DISCOVERY_LOCAL_*` environment; a non-local endpoint
  from flag or environment is refused before the store opens)
- services/discovery/src/discovery/config.py (`local_reader_override`: flag > environment > city file; an endpoint
  given this way empties `own_hosts`)
- services/discovery/README.md (section "Small open model on our server (held)")
- services/discovery/tests/test_category_batch.py, test_night_batch_env.py, test_deploy_scripts.py (new)
- .handover/ps112-build.md

Wiring files touched: night_batch.py and config.py, as above. extract.py is NOT changed: `check_local_endpoint`,
`PAID_MODEL_HOSTS` and `local_provider` are used as they are.

Tests run and result:
- `cd services/discovery && uv run pytest tests/test_night_batch.py tests/test_extract_local.py tests/test_category_batch.py tests/test_night_batch_env.py tests/test_deploy_scripts.py`: pass
  `272 passed, 1 skipped in 9.68s` (the skip is an existing Postgres-only case)
- `bash -n services/discovery/deploy/model-server.sh`: pass (no output)
- `bash -n services/discovery/deploy/night-batch.sh`: pass (no output)
- ruff on the changed files: only import-order and style notes that match the base files' own style (base files
  already have the same findings, e.g. tests/test_night_batch.py has 10). Not a gate here.

Database tests owed: none. The new code writes no database; night_batch's database path is unchanged. If the
server gate wants it anyway: `cd services/discovery && DISCOVERY_TEST_DATABASE_URL=<test db> uv run pytest tests/test_night_batch.py tests/test_night_batch_env.py -m postgres`
(at present these files have no postgres-marked cases, so this is a no-op check).

Held for a person:
- Install llama.cpp's `llama-server` on jenga-cloud; download a 4-bit GGUF model by hand (README suggests Qwen3.5 4B
  or Gemma 4 E4B) and check its licence; write `~/.config/plansy/model-server.env`.
- Write `~/.config/plansy/night-batch-nairobi.env` from `deploy/night-batch.env.example`.
- The cron line in the README (example only) and a start-at-boot for the model server.
- Spare keys (Cloudflare account id + API token, OpenRouter key): no account exists; Nilay's decision. Workers AI
  bills beyond its free daily allowance on a paid plan; the daily cap (default 100 a host) limits this.

Self-check against the brief:
- model-server.sh --dry-run shows a 127.0.0.1-only command; missing program or model exits non-zero and downloads
  nothing: yes (test_deploy_scripts: dry run, missing program, missing model, Ollama missing model, fake curl/wget
  markers never written; start/stop touches only its own pid, a foreign pid in the pid file is left alone).
- night-batch.sh with no endpoint sends nothing; a non-local endpoint is still refused: yes (subprocess tests for
  pages and categories; night_batch main cases incl. own_hosts not widening an env endpoint).
- Category job: good, bad-JSON, unknown-category, low-confidence and no-answer replies each give a valid category or
  `needs_review`: yes (one parametrised case each, plus no_confidence and non-chat replies).
- Nothing sent outside 22:00-06:00 or under high load; a rerun does not re-send: yes (fake clock and load; tick
  slots and the shared tick lock too).
- Planted instructions change nothing, only the listed fields are sent: yes (instruction-like text is not sent and
  goes to `needs_review`; a planted text the filter misses stays one JSON string, system message unchanged; body
  assertion shows only id, name, source_categories, description, with phones and emails cut).
- Spare off by default, refuses a non-free model, stops at its cap and never logs a key: yes.
- No file installs, schedules or switches anything on: yes (test checks nairobi.toml has no `[reader.local]`,
  install-cron.sh does not mention the new scripts, scripts call no crontab/systemctl/curl/wget/pull;
  `git diff` shows nairobi.toml, install-cron.sh and tick.sh unchanged).
- Hand-over says finished and is pushed: yes.

Known limits:
- Tests were written alongside the code, not strictly before it.
- Disk and memory figures in the README are estimates from the research note, not measured on our server.
- `MODEL_MEMORY_MAX_MB` is an address-space limit (`ulimit -v`); llama.cpp maps the model file, so it is a coarse
  bound. With Ollama, threads are bounded only by `taskset` and `nice` (Ollama has no global thread setting).
- The instruction filter reuses `extract.INSTRUCTION_LIKE`; a harmless text with "act as" goes to review (safe side).
- The OpenRouter and Cloudflare default model ids may change; check them before adding a key.
- A category answer of `no_answer` is retried on the next run; all other answers (including needs_review) are final
  for that output file.

What is left or risky: nothing in code. Row 2.3 (mapping source categories, database, admin queue) should read the
category job's JSON lines output.

## Founder said
nothing
