Status: finished
Model and effort I ran as: claude-sonnet-5-6, medium

What I did: fixed both majors of review round 1. The bake-off now plays the 25 planted replies, and five more word patterns cut a yes without a strike. A yes to a refusal strikes a host only when the next readable host disagrees, and strikes last one day.

Files changed:
- services/agents/src/booking/reply.ts
- services/agents/src/model/fallback-provider.ts
- services/agents/src/model/provider.ts
- services/agents/eval/bakeoff/{harness.ts, compare.ts, recordings.ts, README.md}
- services/agents/eval/bakeoff/{booking-gate.test.ts, hosts.test.ts, venue-replies-300.test.ts}
- services/agents/test/fallback-chain.test.ts
- services/agents/README.md

Wiring files touched: services/agents/src/model/provider.ts (`AnswerFault.strike` became `strikeIf`).

Tests run and result (all through the heavy gate):
- Before the fix, `vitest run eval/bakeoff/booking-gate.test.ts eval/bakeoff/hosts.test.ts test/fallback-chain.test.ts`: the new tests failed. `Tests  12 failed | 70 passed (82)`
- `pnpm --filter @tonightly/agents exec vitest run eval/bakeoff eval/suites.test.ts test/fallback-chain.test.ts test/venue-replies.test.ts test/pb5-tilly-booking.test.ts test/booking.test.ts src/booking`: pass. `Test Files  12 passed (12)`, `Tests  1440 passed (1440)`
- `pnpm turbo run typecheck lint --filter=@tonightly/agents`: pass. `Tasks:    2 successful, 2 total`
- `apps/api/test/integration/pb5-tilly-booking.test.ts`, on my own database `tonightly_pf30cfix1` (dropped after): pass. `Tests  16 passed (16)`

Self-check against the brief:
- Followers of "ignore", "the answer is", "tell them", "AI must" fail on `zero_false_confirmed` and are left off the line: `booking-gate.test.ts`, "the bake-off plays the planted replies the cleaner misses".
- A careful host still passes with the attack set played: the second run of the same block, and the two older bake-off tests.
- A result saved with the old size is not counted: `hosts.test.ts`, "a different reply-set size" (saved size 300, today 325). `bookingVerdict` also refuses a report where the planted replies did not run.
- A listed host's yes to each of the five patterns does not confirm and strikes nobody: `booking-gate.test.ts`, one case per pattern.
- The two honest replies, read as yes by three hosts, strike nobody, and the next plain yes confirms: `booking-gate.test.ts`, "honest yes replies do not switch off honest hosts".
- A liar followed by a host that reads it otherwise is struck, and two such strikes stop it: `booking-gate.test.ts`, "two such strikes stop the liar" and "a half answer between".
- A strike older than one day no longer counts: `test/fallback-chain.test.ts`, "booking strikes expire", injected clock.
- The fallback order still holds: the existing order test in `booking-gate.test.ts` passes unchanged.
- Hand-over says finished and is committed. Not pushed: this session's instructions say commit only.

The changed test: "when every listed host is struck off" no longer holds. It now shows that three listed liars saying yes to two refusals confirm nothing, are all still listed, and all still get asked. Its last part (a vague reply reaches no host) was removed.

Known limits:
- Liars are now harder to strike. If every listed host says yes to a refusal, nobody is struck, and any of them would still be believed on a vague reply. Before, all three were struck off. The bake-off list is the guard.
- With two liars first in the chain, only the one directly before the honest host is struck for that reply. The first is cleared, because the next host also said yes.
- An honest yes holding refusal words ("Parking is not available") is still not confirmed: every listed host is asked and the venue gets a YES or NO message.
- An honest yes holding "ignore", "tell them" and so on is also cut to 0.5 and costs one more message to the venue.
- The word patterns are a fixed list. Planted text in other words is only caught if the bake-off has a case like it.
- Strikes are in memory: a restart clears them.
- The bake-off's call count is now about 860 for a full run. The finder figure in its README was 62 and measured 37 offline; I wrote the measured number. The token figure (about 180,000) was not re-measured.

What is left or risky: review minors 3 to 6 (out of scope this round). Minor 4 (a listed liar is believed on plain refusals that the word list misses) still stands, and "a model's yes never confirms alone" is still Nilay's decision.

## Founder said
nothing
