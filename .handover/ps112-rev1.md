# Hand-over: ps112 review, round 1

Status: finished
Model: opus, effort: high
Branch: claude/ps112-rev1-a1-yt9n76 (from origin/oracle/ps112 at dc1af33b)
Report: `.review/ps112-r1.md` (12 findings: 0 blockers, 1 major, 9 minor, 2 low; verdict: fix needed)

## Round 1 earned? (decision 144 (6))

Yes, all three items are there in `.handover/ps112-build.md`:
- "Done when" with a test per case: the build brief's lines each have named tests (test_category_batch,
  test_deploy_scripts, test_night_batch_env); I checked the names against the cases.
- Pasted output of the touched tests: yes (`272 passed, 1 skipped in 9.68s`, plus both `bash -n`).
- Self-check and known limits: yes, both sections present.

## Build "Done when", line by line

- model-server.sh --dry-run shows a 127.0.0.1-only command; missing program or model exits non-zero and
  downloads nothing; bounded threads, context and memory, low priority; stops only its own process: holds on the
  command line (host is fixed, no setting for it; nice 19, ionice idle, taskset, --threads, --ctx-size,
  --parallel 1, ulimit -v; no pkill or killall). Gaps: findings 2 (environment can still make llama-server
  download), 3 (two starts at once orphan a server), 4 (no check the server came up under the memory limit),
  5 (loose pid match).
- night-batch.sh with no endpoint sends nothing; a non-local endpoint is still refused: refusal holds (flag,
  environment and city-file own_hosts all refused; tested). "Sends nothing" is not true for the categories job
  with `CATEGORY_SPARE=1` and a key: finding 10.
- Category job writes a valid category or needs_review for good, bad-JSON, unknown, low-confidence and no-answer
  replies: holds for those five, but an HTTP 4xx or a bad host reply is written as a final `bad_json` review:
  finding 1 (major).
- Nothing sent outside 22:00-06:00 or under high load; a rerun does not re-send: holds (window, load before every
  place, tick lock, tick slots; tests fail if the load check is removed). Resume gaps: findings 7 and 8.
- Planted instructions change nothing; only id, name, source categories and short description sent (no phones or
  emails): holds (instruction-like text not sent; JSON-quoted data under a fixed system message; body has only the
  four fields). Handles and links still sent: finding 9.
- Spare off unless --spare and key, free models only (:free), daily cap, never logs a key: holds (tests fail if
  the :free rule is removed; the key test plants the key in an exception message). Cap and billing gap: finding 6.
- No file installs, schedules or switches anything on: holds. `nairobi.toml`, `install-cron.sh`, `tick.sh` are
  not in the diff; no `.github` change; no crontab, systemctl, curl, wget or pull in the scripts.
- check_local_endpoint, PAID_MODEL_HOSTS and night_batch's this-machine rule not loosened: holds. extract.py is not
  in the diff. An endpoint from flag or environment empties own_hosts (tests fail if that is removed). Local POSTs
  use http.client with no proxy and no redirects. Note (not new, unchanged): check_local_endpoint strips a trailing
  dot, so `localhost.` passes and is then resolved by the system resolver.
- Today's behaviour with nothing set: unchanged. `local_reader_override` returns the same object when no flag or
  environment value is given, so night_batch takes its old path.
- Venue pages: never sent to a spare host (spares exist only in category_batch); no people's names or handles are
  stored by the category job (it writes id, category, confidence, host, model, reason, time).
- CLAUDE.md: no secrets (only made-up keys in tests), no personal data, no `main` change, no GitHub Actions.
  Example paths `/home/ubuntu/...`: finding 12.

## Tests run (targeted only, each under `timeout 900`)

`uv sync` then, in services/discovery, with uv's default Python (3.13.18):
```
uv run pytest tests/test_night_batch.py tests/test_extract_local.py tests/test_category_batch.py tests/test_night_batch_env.py tests/test_deploy_scripts.py
======================== 272 passed, 1 skipped in 9.63s ========================
```
Again with Python 3.12 (the brief's version, `--python /usr/bin/python3.12 --isolated`):
```
platform linux -- Python 3.12.3, pytest-9.2.0, pluggy-1.7.0
======================= 272 passed, 1 skipped in 11.11s ========================
```
`bash -n services/discovery/deploy/model-server.sh`: no output (pass).
`bash -n services/discovery/deploy/night-batch.sh`: no output (pass).

Extra checks, in the scratch area only (nothing committed): a throwaway test confirmed finding 1 (404 and 401
cases) and finding 8 (torn line). A scratch copy with guards removed (load check, this-machine rule in the category
job, `:free` rule, own_hosts emptying, night_batch's refusal) failed 14 tests, so those guards are tested.

No model or model server was installed, no host was called, nothing was deployed.

## Founder said

Nothing.
