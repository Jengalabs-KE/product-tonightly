# Hand-over: ps113 rev1 (review round 1)

Status: finished
Model and effort: Opus (claude-opus-5-5), high
Branch: claude/ps113-rev1-a1-xm97a9, from origin/oracle/ps113 at 35bc03fa. Report: `.review/ps113-r1.md`.

Result: 7 findings: 0 blockers, 1 major, 5 minors, 1 low. Tests: pass. Verdict: fix needed.
The major: a saved host result from an earlier run (another model, or a hand-edited file) is carried onto the
`TILLY_BOOKING_HOSTS=` line without any check. I reproduced it.

## Round 1 earned (decision 144 (6))

- The build brief's "Done when" has a test per case: yes. Each line maps to a named test in `eval/bakeoff/hosts.test.ts`.
- `.handover/ps113-build.md` has the pasted output of the touched tests: yes ("Tests 112 passed (112)", "Tests 25 passed (25)", "Tests 10 passed (10)", and the `pnpm bakeoff` refusal).
- Self-check and known limits: yes, both sections are there.
Round 1 was earned.

## Build "Done when", line by line

- Three fake hosts run one by one (no fallback) and the report lists each: holds (test checks request order and per-host key and model).
- A host without key or model is "not run": holds.
- 429 waited out under a fake clock; a daily limit gives "incomplete" and `bookingsAllowed: false`: holds under the fake clock. On a real clock, waits over about 60 s hit the adapter's timeout (finding 2).
- A careless host is left out of the `TILLY_BOOKING_HOSTS` line: holds for a fresh run. It can be got round by a carried-over saved result (finding 1). `tap_before_book_or_pay` in the verdict is not covered by any test (finding 5).
- An errored or partial suite never passes; `bookingsAllowed` only with replies and booking fully run and the three rules passed: holds for a fresh run (case counts, error filter, `stoppedEarly`, last-case stop and `checked === 0` are all checked). Not for carried-over results (finding 1). An empty suite list shows "pass" (finding 6).
- No key in any report or error: holds (base URLs are fixed, `redactKeys` covers the JSON form, and the adapter drops 401/403 bodies).
- The finder suite has the 50 asks: holds (`CASES` has 50).
- `pnpm bakeoff` from the root reaches the harness and refuses clearly with no keys: holds (ran it: exit 1, names each missing variable, nothing called).
- The hand-over says the real run waits for FA1's keys: holds.
- Also asked: zero prices with the spend cap kept: done as asked, but the README wrongly calls the cap a safety net and does not warn about billed Gemini projects (finding 4). Only made-up eval sets are sent, no posters: holds. Free-limit numbers are checked or marked as guesses: holds as written (Gemini marked as a guess; I did not re-check the hosts' pages). The single-provider run is unchanged: holds (`waitedMs` defaults to 0, `shouldStop` is unset, and the script names `live.bakeoff.ts`, which does not match the hosts file). README gives command, duration and re-run steps: holds, except the "saved when it finishes" claim (finding 3).
- Other checks: no secrets or personal data (keys in tests are made up), no hard-coded paths, no `main` change, no workflow change. Task ps111 clash in `cost-map.ts`: a text conflict only (finding 7).

## Tests run (each in `timeout 900`)

- `pnpm install --frozen-lockfile`: exit 0.
- `pnpm --filter @tonightly/agents typecheck`: exit 0 (`tsc --noEmit`, no output).
- `pnpm --filter @tonightly/agents lint`: exit 0 (`eslint .`, no output).
- `pnpm --filter @tonightly/agents exec vitest run eval/bakeoff test/cost-map.test.ts test/venue-replies.test.ts`:
  ```
   Test Files  5 passed (5)
        Tests  122 passed (122)
  ```
- `pnpm bakeoff` from the root with no keys set: exit 1.
  ```
  Error: No free host can run: nothing was called and nothing was spent.
  - Groq: GROQ_API_KEY and TILLY_GROQ_MODEL not set
  - Cerebras: CEREBRAS_API_KEY and TILLY_CEREBRAS_MODEL not set
  - Gemini (Google AI Studio): GEMINI_API_KEY and TILLY_GEMINI_MODEL not set
   Test Files  1 failed (1)
        Tests  1 failed (1)
  ```
- My own checks, not committed and deleted afterwards. A scratch test reproduced findings 1 and 2. Removing `tap_before_book_or_pay` from `BOOKING_RULES` left `hosts.test.ts` at "Tests 25 passed (25)" (finding 5); I then restored the file.
No real host was called and no key was used.

## Founder said

Nothing.
