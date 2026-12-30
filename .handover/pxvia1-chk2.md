# pxvia1-chk2: check of the pxvia1 repair, round 2

Status: finished
Model and effort: opus, high. Branch: the one this session was given, from origin/main 467162255.

**Verdict: may it land: no.** 0 blockers, 3 majors, 3 minors (all low). The report is `.review/pxvia1-r2.md`.

## What changed

Two files, both new: the report and this hand-over. No code. Trial fixes were made in a scratch copy only and are not pushed.

## What was found

1. **Major.** A partner's name can still stand on somebody else's link when the partner is the only source on record: after staff publish a find that two sources sent, after the other source is deleted, or after staff change the link. Tried with the real reader and writer.
2. **Major.** "The same site" takes everybody on a shared platform for one site.
3. **Major.** While testers are on, the source link to a real venue stays in the answer, and an older test that is green on main goes red.

One small repair closes all three. It was tried: 43 orders, 0 wrong, where the reviewed commit has 6 wrong.

Round 1's findings 2, 4 and 5 are closed. Speed, page sizes, and older and newer apps are all fine.

## Tests run

Counts, on 8c6967372:

| What | Count |
| --- | --- |
| API, 39 files on events and sources | Tests 1 failed, 323 passed (324); 189 passed (189); 156 passed (156) |
| API, the other 142 files | 113 files passed at once; 29 again with a set-up mistake of mine put right: Tests 120 passed (120); 172 passed (172); 220 passed, 2 expected fail (222) |
| Contracts, whole | Test Files 30 passed (30), Tests 379 passed (379) |
| Website, events pages | Test Files 4 passed (4), Tests 25 passed (25) |
| Phone, event tests | Test Files 1 passed (1), Tests 6 passed (6) |
| New tests against round 1's source | API Tests 13 failed, 14 passed (27); contracts: the new one fails |
| Page sizes, main and now | 67 pages each, Budget kept |

The one failure is finding 3.

## Done when

- The report is pushed: yes, with this commit.
- No test runs any more: yes. The local database and Docker are stopped.

## Known limits

- The whole website and phone test suites were not run again.
- The three fixes together were not run on the whole API suite. With the fix for findings 1 and 2, 8 of the rule's 27 tests need the reader's stored find as well, or a new expectation.
- `turbo` does not start on this machine ("Exec format error"), so each package's own script was used.

## Left

The repair of findings 1, 2 and 3. This was the last round, so somebody has to decide how that repair is checked.
