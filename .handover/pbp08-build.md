Status: finished
Model and effort I ran as: sonnet, high
What I did: Wrote the cost map (`cost-map.ts`): 6 model tasks and 6 paid tools, each with rung, token budget or unit price, and breaker service; 6 free tool methods listed with a reason.
The test reads `src/` and `eval/` and fails on any model call, `Costed` tool method or outbound network file the map does not list, and on any map line the code no longer backs (tier, output limit, call files, prices).
Files changed: services/agents/src/guardrails/cost-map.ts (new); services/agents/test/cost-map.test.ts (new); .handover/pbp08-build.md
Tests run and result (in `services/agents`, no GitHub Actions; the `heavy` wrapper does not exist in this cloud box, so I ran the plain commands):
- `pnpm run lint`: pass (no output after `eslint .`; one unused-variable error in my first draft was fixed)
- `pnpm run typecheck`: pass (`tsc --noEmit`, no output)
- `pnpm run test`: pass: `Test Files  17 passed (17)` and `Tests  418 passed (418)` (16 of them are the new `cost-map.test.ts`)
Self-check against the brief:
- "The map lists every task found on main": test `lists every model task, paid tool and network file, and every line is true` passes on the real code; `finds the model tasks that are in the code today` pins the six names (finder.classify, finder.extract, booking.read_reply, plan.read_message, review.draft, discovery.read_poster).
- "A made-up task added in a test makes the check fail": test `fails on a made-up model task` adds a file with task `finder.made_up` and expects `model task "finder.made_up" is not in the cost map`. Same file also covers a new paid tool method, a new network file, a changed tier or output limit, a hidden task name, and a task dropped from the map.
- "The package's tests pass": counts above.
- "Hand-over committed": this file.
Known limits:
- Two paid tools have no breaker service because the code has none: `WhatsAppSend.send` (booking messages are never cut, plan 6b) and `MapsTravel.travelMinutes` (a mock today; the plan names no maps service). They are `breaker: 'none'` with a written reason, and the test requires the reason. `pbp88`/Nilay can add a service later.
- `tier_l` has no task using it today (every call is `small`), so the map has no line for it.
- Rungs are placed from plan section 6a. `finder.classify` still calls the model first on main; the map gives it rung d, the rung `pbp74` moves it to. The rung for maps travel (a) is my choice; the plan does not say.
- Input-token budgets for booking, plan and poster are estimates from the prompt text and character limits (classify, extract and review.draft equal `finder/limits.ts` step estimates, and a test checks that).
- The scan reads source text with regular expressions, so a call built in an unusual way (a task name from a variable, a request passed through) fails the check on purpose rather than slipping by.
- `pnpm install` was needed in this box to run the tests; it changed no tracked file.
What is left or risky: nothing for this row. `pbp82` (task-to-tier map) will touch the five call sites and must update `calledFrom` and the call patterns here, or this test will tell it to.

## Founder said
nothing
