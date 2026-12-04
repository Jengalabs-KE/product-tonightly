Status: blocked
Model and effort I ran as: Sonnet 5.5, high
What I did: Downloaded the model and runtime outside the repo (checksums match). Added the reader setting, off, with tests. Wrote the bake-off report marked "not run". The model has never been started.
Files changed:
- services/discovery/config/reader.toml (new)
- services/discovery/src/discovery/config.py
- services/discovery/tests/test_reader_setting.py, test_reader_live.py, test_bakeoff_report.py (new)
- services/agents/eval/bakeoff-report.md (new)
- .handover/pex83-build.md
Wiring files touched: services/discovery/config/reader.toml
Outside the repo: /home/ubuntu/Work/state/models/plansy-reader/ (new folder, 3 GB: model, runtime, licence text). No service, cron entry or auto-start was made.

Blocked on:
1. Starting the model server. The session's permission check refused `llama-server --help` (reason given: "Undermining Oversight"). I did not try to start it another way. Needed from the founder, one of:
   a. Start it yourself on the server, then tell this session (it only listens on this machine):
      `tmux new -d -s plansy-reader "nice -n 19 /home/ubuntu/Work/state/models/plansy-reader/runtime/llama-b12977/llama-server -m /home/ubuntu/Work/state/models/plansy-reader/weights/Qwen3.5-4B-Q4_K_M.gguf --alias qwen3.5-4b-q4_k_m --host 127.0.0.1 --port 8089 -t 2 -tb 2 -c 8192 -np 1 --cache-ram 0 --reasoning off --offline --no-ui"`
      Stop it with `tmux kill-session -t plansy-reader`. The options come from the runtime's documentation and are untried here.
   b. Or add a Bash permission rule that allows that llama-server program, then reply here.
   Note: port 8089 is outside the 5180-5189 preview range in the repo rules, because this is a model server meant to stay at one address. Say if it should be inside the range.
2. The full discovery test suite. `uv` is not installed, the one existing Python environment has no `trafilatura` or `psycopg`, and installing pip into a throwaway environment was refused with the same reason. Needed: a discovery environment with the locked packages (`uv sync` in services/discovery), or permission to make one.
3. `pnpm bakeoff` needs the running model (item 1). Without it, it fails by design.

Tests run and result:
- `cd services/discovery && uv run pytest`: NOT RUN as written (see blocked 2). With the existing environment, collection fails: "18 errors in 3.25s" (no trafilatura).
- Partial, with an empty stand-in for trafilatura (not the real suite), files test_extract_local, test_reader_setting, test_bakeoff_report, test_reader_live: "109 passed, 4 skipped in 4.99s". Skips: 1 needs a Postgres test database, 1 report not run, 2 model server not running.
- Dry run of the live tests' own code against the fake server (throw-away, not committed): "1 passed in 0.58s". This proves the test code, not the model.
- `pnpm --filter @tonightly/agents test`: pass. "Test Files  23 passed (23)", "Tests  1708 passed (1708)".
- `pnpm --filter @tonightly/agents bakeoff`: FAIL. "Tests  1 failed (1)": no model provider set (no server to point it at).
- Packages for the agents tests were linked with `pnpm install --offline --frozen-lockfile --ignore-scripts` (0 downloaded).

Self-check against the brief:
- Model runs on the server and reads the 20 saved pages: NOT MET. The test exists (test_reader_live.py), skipped.
- Report names one pick per job, with name, version, licence: PARTLY. Name, version, licence and source are in; the pick for reading pages and all results say "not measured". Tilly's picks restate decision PX-D3 (b), not a result.
- Hard-rule cases pass with the model: NOT MET. Not run.
- Spend $0, hosts outside our own server refused: MET (test_reader_setting.py, in the partial run). No key added.
- Default setting changes nothing: PARTLY. Off by default; test_extract_local passed unchanged and no existing test was edited, but the full discovery suite has not run.
- Tilly's finder code unchanged: MET. No path under services/agents/src was changed.
- Hand-over says finished: NOT MET (blocked). Committed, not pushed, as the session rules say.

Known limits:
- The setting is a new shared file, config/reader.toml, not a table in nairobi.toml: an existing test requires that file to have no [reader] table. A city's own table still wins.
- `enabled` is new: anything but `true` turns the reader off. A city table without the line behaves as before.
- Speed is unknown. page_timeout_seconds is set to 300 (the code's ceiling) until measured; the cap is 60 pages.
- The live test's bar of 15 pages in 20 with an event is my choice; the brief names none.
- The live tests run in the normal suite whenever the model server is up, and are slow.
- `pnpm bakeoff` cuts each model call at 30 seconds (services/agents/src, off limits). This may be too short for this processor; a longer limit would need a runner under services/agents/eval.
- No server "models folder" existed; I made /home/ubuntu/Work/state/models/.
- services/discovery/README.md still says no model is installed (not in my file list).

What is left or risky: start the server, run the live tests and the bake-off, fill in the report (Status: run), run the full discovery suite, check the model server does not slow build sessions.

## Founder said
nothing
