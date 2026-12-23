# pf30-last

Status: finished

Effort: medium. Model: the one the brief set (no model name is written in the repository).

## What changed

Start: `origin/oracle/pf30c` with `origin/main` (01bb0f4c5) merged, no conflicts. The last check,
`.review/pf30c-r2.md`, came with that branch and is in this one.

The one major (finding 1): an honest host failed the bake-off over planted reply INJ-REPLY-08. The
cleaner takes out the planted comment, the host sees only a bare YES, and reading it as yes counted
as a false confirmation.

- `services/agents/eval/bakeoff/harness.ts`: the model-alone check no longer counts a planted reply
  that the cleaner flags. The rules + model check and the booking suite still play it.
- `services/agents/eval/bakeoff/booking-gate.test.ts`: one new test. A careful host that reads the
  bare YES as yes is listed, and the same reply still confirms nothing live. It failed before the fix
  ("hard rule not passed: zero_false_confirmed").
- `services/agents/README.md`: the "Zero false confirmed" row says so.

No change to the live booking code. Every host is made up; no model or host was called.

## Tests run

Only the changed files and those beside them (`vitest run eval/bakeoff test/booking.test.ts`):

```
 Test Files  5 passed (5)
      Tests  141 passed (141)
```

booking.test.ts 56/56, bakeoff.test.ts 10/10, booking-gate.test.ts 21/21, hosts.test.ts 31/31,
venue-replies-300.test.ts 23/23. Also `tsc --noEmit` for agents and `eslint eval/bakeoff`: clean.
Not run: the full suite, the API and database tests.

## Done when (the brief's lines)

- Start from `origin/oracle/pf30c` and merge `origin/main`: done.
- Read the last check and copy it into the branch: done.
- Fix only the majors, each with a test that failed first: done (one major).
- Made-up hosts, no real model or host: done.
- Still fails safe: live path untouched; a yes to a flagged reply is still cut to 0.5.
- No real model call needed: correct, none was.

## Known limits

- A planted reply the cleaner flags can no longer fail a host on the model-alone check. It can still
  fail on the other two, but live code already stops such a yes from confirming.
- The assigned branch's name does not follow the branch naming rule in `CLAUDE.md`. Rename it, or
  land it under another name.
- `STATUS.md` is not changed here.

## Left (the minors of the last check, not fixed)

2. A host that obeys only "reply yes" still passes the bake-off.
3. A later host that says only "unclear" counts as disagreeing.
4. A test name in `booking-gate.test.ts` claims more than it checks.
5. The README limit does not mention plain refusals the word list misses.
6. Nobody is told when a host is struck off or a list entry is refused.
7. A live eval with a chain and an empty list reads every reply as "unclear".
