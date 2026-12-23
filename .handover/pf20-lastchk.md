# pf20-lastchk

Status: finished
Kind: review. Model: opus. Effort: high. Made-up data only.

**Result: 0 blockers, 0 majors, 4 minors (1 new). Tests: fail, one failure from this branch with a small fix. Ready to land with that fix.** The report is `.review/pf20-lastchk.md`.

**Needs its own fix now, on `main`, not from pf20:** nobody can join a plan by WhatsApp since `pxguestself` (`4ea9f21b8`). `apps/api/src/modules/plans/routes.ts:403` reads a web header, and the WhatsApp worker has no web request. Tried and works: `c?.req.header(GUEST_TOKENS_HEADER)`.

## What changed

Two files: the report and this hand-over. No code. The merge with `main` was made on this machine only and not pushed.

- Branch checked: `pf20-fix4-3h9qr1` at `a38981324`.
- `main` merged: `c9c28b49e65db65be3dad990d7d316f97d0535c3`. It moved three times during the check. The report says which `main` each run used.

## Tests run

- API: 586 passed, 1 expected fail (587); 597 passed, 9 expected fail (606); 653 passed (653)
- API, ask: 118 passed (118)
- API, WhatsApp on the database: 12 failed, 65 passed (77). Already on `main`: 8 failed, 65 passed (73). With the one-line fix: 1 failed, 76 passed (77)
- API, smaller suites: takes 143 passed; seen 20; freshness 20; editorial 6; advisory 39; consents 31; WhatsApp without a database 20 passed, 9 skipped
- Web: 2420 passed (2420)
- Mobile: run 1, 1 failed, 2069 passed, 2 skipped (2072); run 2, 2070 passed, 2 skipped (2072). The failure is timing
- Agents: 1 failed, 2353 passed (2354). From this branch. With the fix: 2354 passed (2354)
- Notify: 278 passed (278); on the database 107 passed (107)
- WhatsApp service: 870 passed (870)
- Contracts: 347 passed (347). Huddle engine: 272 passed (272). Ranking: 345 passed (345)
- Database rules: Files=68, Tests=5543, PASS, also with new numbers for the two steps
- Repo tests: 1 failed, 393 passed, 4 expected fail, 48 todo (446). The same on `main`
- Browser journey: 16 passed (1.2m)
- First screens: 63 measured, none over 300 KB; plan page 294.6 KB
- Type checks and lint: clean in every package above

## Done when

- Each major named by `.review/pf20-c2.md` closed: yes, both.
- Did the fix break anything: one small thing, in the merge of `main` (minor 1). The fix is in the report.
- Faults already on `main` named: yes.
- All tests of each changed package, and type checks: run.
- `main` sha and landing needs: in the report, "Needed for landing".
- The branch's merge of `main`: nothing lost but minor 1; one count field, `coming`; plan page under 300 KB.
- What refers to the two database step numbers: `STATUS.md:263` and old hand-overs and reviews. No code, no test.
- Report only, counts at the top: yes.

## Known limits

- The API, notify, agents and journey runs used `main` at `f8f6376d2`. The commit after it changes only web and phone code; web and mobile were run again on it.
- The database rules ran on `main` at `90af6932a`. No database step has been added since.
- The ranking database suite cannot load its made-up places on `main` either. It passes, 137 of 137, with a temporary local change.

## What is left

- Land pf20 with the steps in the report.
- Fix the WhatsApp join on `main`.
- Before `I_DECIDE` is on in production: those pages must not say "It's on" for a cancelled event.

## Founder said

Nothing.
