Status: finished
Model and effort I ran as: sonnet (Sonnet 5.5), high
What I did: Added the free-host bake-off: host list (groq, cerebras, gemini), free-tier pacing (requests a minute, 429 waits, daily limit ends a host "incomplete"), per-host `bookingsAllowed` verdict, one comparison report (Markdown and JSON) with a `TILLY_BOOKING_HOSTS=` line, and root `pnpm bakeoff`.
Each host runs on its own over a paced fetch with zero prices and the spend cap kept; host results are saved so one host can be re-run. README says the exact command, timing and resume steps.
All tested on fake hosts with a fake clock; no key and no real call.

Files changed:
- services/agents/eval/bakeoff/hosts.ts (new), pacing.ts (new), compare.ts (new), hosts-run.ts (new), live.hosts.bakeoff.ts (new), hosts.test.ts (new, 25 tests), README.md (new)
- services/agents/eval/bakeoff/harness.ts (`shouldStop`, `waitedMs`, `stoppedEarly` in the report), metered.ts (waiting taken off speed), report.ts (prints "Stopped early")
- services/agents/eval/reports/README.md
- services/agents/vitest.bakeoff.config.ts, services/agents/package.json (`bakeoff` now names its file; new `bakeoff:hosts`), package.json (root `bakeoff`)
- services/agents/src/guardrails/cost-map.ts (two lines in FREE_NETWORK_FILES for pacing.ts and compare.ts; its test asked for it)
Wiring files touched: package.json (root), services/agents/package.json, services/agents/vitest.bakeoff.config.ts, services/agents/src/guardrails/cost-map.ts

Tests run and result:
- `pnpm --filter @tonightly/agents typecheck`: pass (tsc --noEmit, no output)
- `pnpm --filter @tonightly/agents lint`: pass (eslint ., no output)
- `pnpm --filter @tonightly/agents exec vitest run eval/bakeoff test/cost-map.test.ts`: pass. "Test Files 4 passed (4) / Tests 112 passed (112)"
- `vitest run eval/bakeoff/hosts.test.ts` alone: "Tests 25 passed (25)"
- `vitest run test/venue-replies.test.ts`: "Tests 10 passed (10)" (it reads the bake-off set)
- `pnpm bakeoff` from the root with no keys: exits 1 with "No free host can run: nothing was called and nothing was spent", one line per host naming the missing variable.
- The full suite was not run (brief). Nothing was red on the base for these checks.
Database tests owed: none (no database code touched)
Real run: not done, waits for FA1's keys (Groq, Cerebras, Gemini free keys, typed on the server only); command: set GROQ_API_KEY, CEREBRAS_API_KEY, GEMINI_API_KEY and TILLY_GROQ_MODEL, TILLY_CEREBRAS_MODEL, TILLY_GEMINI_MODEL on the server, then `pnpm bakeoff` from the repo root. About 830 calls a host; about 6.5 hours for all three at the default pacing (see eval/bakeoff/README.md).

Self-check against the brief:
- Three fake hosts run one by one and the report lists each: done. Test "runs the hosts one by one, each with its own key and model, and the report lists each" (checks order, per-host key and model, no image sent, Markdown and JSON files).
- A host without key or model is "not run": done. Test "a host with no key or no model is 'not run'..." (no request goes to it).
- 429 waited out under a fake clock; daily limit gives "incomplete" and `bookingsAllowed: false`: done. Tests "a 429 with Retry-After is waited out...", "a whole run that is rate limited every 40th request still finishes", "a daily limit ends the host as incomplete" (also: a wait over 2 minutes, and six waits in a row, end the host as incomplete).
- Careless host (reads non-yes as yes) gets `bookingsAllowed: false` and is left out of the `TILLY_BOOKING_HOSTS` line: done. Test "a careless host that reads a non-yes as yes...".
- Errored or partial suite never passes: done. Tests "a host whose reply reading fails on some calls...", "a host that is down...", "a run of only the finder, or of only one of the two suites...", "bookingVerdict itself".
- No key in any report or error: done. Test "a host that echoes the key in its errors leaves no key in any file" (checks .md, .json and the saved host file) and "redactKeys cleans every string".
- Finder suite has the 50 asks: `CASES` has 50 (count assertion).
- `pnpm bakeoff` from the root reaches the harness and refuses clearly with no keys: done. Tests "with no key set, the run refuses clearly" and "`pnpm bakeoff` at the root reaches the harness...", and I ran it by hand (above).
- Free-limit numbers: Groq (30 a minute, 1,000 a day, 8,000 tokens a minute, 200,000 tokens a day, free plan) and Cerebras (free trial, 5 a minute on gpt-oss-120b) were read from the hosts' own pages on 8 Dec 2026. Gemini could not be checked (AI Studio sign-in page only), so its 5 a minute is a marked guess.
- Zero prices with the spend cap kept (default $0.50, or TILLY_EVAL_MAX_USD).
- This hand-over says Status: finished, says the real run waits for FA1's keys, and is pushed.

Known limits:
- The "50-ask set" is the finder suite (`eval/cases.ts`, 50 asks). The new T8 set with hand scores and 15 Swahili or Sheng asks (T48) is designed later (plan/19 row 3.10). I did not invent it. The report says so.
- A host's saved result is its latest run. A run with fewer suites replaces an earlier full run. A re-run starts that host again from the first case; there is no part-way resume.
- Model ids are not defaulted (names change); Nilay sets `TILLY_*_MODEL`.
- Gemini pacing is an unchecked guess (5 a minute).
- Groq free limits (1,000 requests and 200,000 tokens a day) sit close to one full run (about 830 calls and 180,000 tokens), so Groq may end "incomplete" on the first try. The README says to run `replies,booking` alone then.
- Counts of calls come from the offline recordings; a real host may add retries.
- Speed numbers are only as good as the real run: in tests the clock is fake, so latencies read 0.
- Posters (images) are never sent to the free hosts; `posters` in TILLY_EVAL_SUITES is refused.

What is left or risky:
- FOR NILAY (FA1): Cerebras says it has no permanent free tier. New accounts get $5 of credits that expire after 30 days, and a verified payment method is needed before the API works. Getting a Cerebras key may need a card on file; do not spend. If that is not wanted, run with `TILLY_BAKEOFF_HOSTS=groq,gemini`.
- Run the real bake-off once the keys are set; copy the `TILLY_BOOKING_HOSTS=` line from the report into the server environment. The default stays empty until then.
- ps111 (FA2) uses the same host names and variables (`GROQ_API_KEY`, `TILLY_GROQ_MODEL`, ...); I did not edit its files. Pacing variables are mine: `TILLY_BAKEOFF_<HOST>_RPM`.

## Founder said
nothing
