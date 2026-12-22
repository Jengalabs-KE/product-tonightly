# pf20-chk: check of the second fix for the high-harm screen claims (round 2)

Status: finished

Model and effort: opus, high (as set in the brief).

Result: 0 blockers, 1 major, 8 minors. **Not ready to land.** The review is `.review/pf20-c1.md`.

- Majors 1, 2, 3 and 5 of round 1 are closed.
- Major 4 is closed on the four screens, but the "It's on" push and WhatsApp message still go out for an event that was cancelled during the vote. Proved on the test database. The fix is small.
- The merge has four text conflicts and breaks one web test. The review says exactly how to settle each.

PF14, PF24 and WA_PEOPLE_FLOW should wait until finding 1 is fixed and the branch has landed.

## What changed

Two files: this one and `.review/pf20-c1.md`. No code. The merge was local and was not pushed.

## Tests run (count lines, on the merge of `765fb7f6` into `76cfb9e5`)

| Suite | Result |
| --- | --- |
| Database (pgTAP) | Files=63, Tests=5336 ... Result: PASS |
| contracts | Tests  304 passed (304) |
| huddle-engine | Tests  238 passed (238) |
| ranking | Tests  345 passed (345) |
| ranking, database | Tests  136 passed (136) |
| notify | Tests  268 passed (268) |
| notify, database | Tests  98 passed (98) |
| whatsapp | Tests  846 passed (846) |
| agents | Tests  2183 passed (2183) |
| API, half 1 | Tests  616 passed \| 6 expected fail (622) |
| API, half 2 | Tests  2 failed \| 772 passed \| 4 expected fail (778); chance, all 21 in that file pass on a fresh database |
| API takes, database | Tests  130 passed (130) |
| API WhatsApp, database | Tests  51 passed (51) |
| API WhatsApp, offline | Tests  20 passed \| 9 skipped (29) |
| API ask, database | Tests  1 failed \| 91 passed (92); fails on `main` too |
| web | Tests  1 failed \| 1812 passed (1813); from the merge, one line to fix |
| phone | Tests  1832 passed \| 2 skipped (1834) |
| ui-native | Tests  1342 passed (1342) |
| First screens | 58 measured, 0 over 300.0 KB; biggest `/plans/[id]/booking` at 299.3 KB |

Typecheck clean in ten packages. Lint clean in nine (not run in ui-native).

## Done when, line by line

| Line of the brief | Done |
| --- | --- |
| Check the branch against `main` on a local merge, not pushed | Yes |
| Say if each of the five majors is closed | Yes. Four closed, one partly |
| Look for breaks nearby and in pfw5, pf21, pfp1 | Yes. Findings 2, 5, 6 and 8 come from pf21 meeting this branch |
| Say how to settle each conflict | Yes, four files, tried here |
| Migrations have their own numbers after `main`'s latest | Yes: `20261222200000` and `20261222200100` |
| Tests, database tests, typecheck, first-screen check | Yes, above |
| Write `.review/pf20-c1.md` with the report lines | Yes |

## Known limits

- `main` moved to `e6318315` (pfjobs: job units and the discovery service) during the check. A dry merge gives the same four conflicts. The tests were not run again on it.
- Not run: a real phone or app build, a real WhatsApp number, the browser tests, the phone's own API tests, the ranking SQL files, GitHub Actions.
- That WhatsApp also says "It's on" for a cancelled event is by reading. The push was proved.
- This branch has the vendor's name in it. The brief assigned it, so it was kept. Rename it when it lands (decision 146).

## What is left

1. Fix finding 1, with a test, then a short check of that alone.
2. Land with the merge steps in the review, and finding 2 in the same commit.
3. For Nilay: may a cancelled event win a vote at all? Today it can.

## Founder said

Nothing.
