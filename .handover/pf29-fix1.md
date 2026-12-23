Status: finished
Model and effort I ran as: Sonnet 5.6, medium
What I did: fixed the 4 majors of review round 1 (wish read as refusal, loose budget, dated "jioni" read as today, booking ignored "not this"), each with tests seen failing first.
Committed on oracle/pf29-fix1-a1; not pushed (server session).

Files changed:
- services/agents/src/finder/rules.ts
- services/agents/src/booking/assistant.ts
- services/agents/test/pf29-rules.test.ts
- services/agents/test/pb5-tilly-booking.test.ts
- .handover/pf29-fix1.md

Wiring files touched: none

Tests run and result:
- `npx vitest run eval test/pf29-rules.test.ts test/finder.test.ts test/finder test/explore-rules.test.ts test/rules-first.test.ts test/rules-share.test.ts test/pb5-tilly-booking.test.ts test/booking.test.ts test/guardrails.test.ts src/booking` (in services/agents, through the heavy gate): pass
  - `Test Files  23 passed (23)`
  - `Tests  1809 passed (1809)`
- `pnpm turbo run typecheck lint --filter=@tonightly/agents...` (through the heavy gate): pass
  - `Tasks:    2 successful, 2 total`
- Before the fixes, the new tests gave `Tests  39 failed | 99 passed (138)`.

Self-check against the brief:
- Wishes give no avoidTags, clear refusals still do: pf29-rules.test.ts, "a wish that sounds like a refusal". It covers every sentence in finding 1 on `ruleParse` and on `withExploreWords` over a model parse.
- The lowest budget wins (1000, 1500, 1000, 1000): "the lowest budget said wins". The booking input drafts the KSh 900 venue: pb5 "keeps the lowest budget said".
- Dated asks and "mchana mwema" set no day; "leo jioni" and bare "jioni" are today: "a part of the day beside a date the rules cannot read". The table ask asks for the time: "a table on a date asks for the time".
- "sio rooftop" and "not a rooftop please" never pick or draft a rooftop; a named venue is still picked: pb5 booking tests.
- The 50 asks and 20 booking scripts pass: `vitest run eval` is in the run above.
- Status finished and committed: this file. The orchestrator pushes.
- No English ask reads worse: I compared about 50 made-up inputs of my own with the base (76cfb9e5c). None of the English ones read worse.

Known limits:
- The refusal rules are word rules. A wish phrased some other way can still be read as a refusal, and an unclear refusal ("I can't drink and hate karaoke") hides nothing. The model reads those when it is asked.
- "We don't need a rooftop, any bar is fine" hides nothing, but still searches for rooftop, as the base did.
- With two budgets the lowest now wins even if it was said about something else ("under 2000, max 500 bob for parking" reads 500). The base took the first "under" figure.
- A number beside "jioni" sets no day unless it follows "saa", "watu", "tuko" or "for", or is a head count. "tukutane 6 jioni" therefore asks for the time.
- "tarehe 31 usiku" and "December 31 mchana kutwa" still read as today or tonight, as on the base. Finding 3 did not cover them.
- No Swahili or Sheng speaker has checked the new wording.
- The API tests were not run: no API or ranking file changed.

What is left or risky: findings 5 to 10 (minor, low) are not part of this round.

## Founder said
nothing
