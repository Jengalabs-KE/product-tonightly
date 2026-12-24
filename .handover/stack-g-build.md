# stack-g-build

Status: finished

Ran as: the model and effort the brief set (effort high). The name is left out, so that no vendor name goes into the repository.

Base: `origin/main` at `350d3fca9`, still main's last commit when this ended. Kind: build-plus.

## Result

All five pieces are in, one squashed commit each. The full record is `.handover/stack-g.md`: every clash, every count, what was not run and the verdict.

**Verdict: ready for the merge session.**

## Founder said

Nothing typed in this session beyond the brief.

## What changed

- Five pieces, then one commit: status, open items, these notes.
- Two database steps, renumbered: `20261224070300`, `20261224070400`.
- One joining written here: the phone's food-needs yes at sign-up (`FoodConsent.tsx`).
- Two rows added to `docs/OPEN-ITEMS.md`.

## Tests run

```
pgTAP, all                 75 files, 5842 ok, 0 not ok
WhatsApp service           Test Files  30 passed (30)   Tests  881 passed (881)
API whatsapp               Test Files  12 passed (12)   Tests  101 passed (101)
API whatsapp offline       Test Files  1 failed | 4 passed (5)   Tests  39 passed (39)
  again, server stopped    Test Files  1 failed | 4 passed (5)   Tests  29 passed | 10 skipped (39)
  on a new test server     Test Files  5 passed (5)     Tests  39 passed (39)
API admin, auth, parties   Test Files  15 passed (15)   Tests  335 passed (335)
API guests and others      Test Files  19 passed (19)   Tests  296 passed (296)
API contract part          Test Files  39 passed (39)   Tests  675 passed (675)
API integration, worker    Test Files  17 passed (17)   Tests  223 passed (223)
API takes                  Test Files  11 passed (11)   Tests  154 passed (154)
API ask                    Test Files  18 passed (18)   Tests  145 passed (145)
API seen                   Test Files  2 passed (2)     Tests  20 passed (20)
API consents               Test Files  1 passed (1)     Tests  31 passed (31)
Phone, first part          Test Files  50 passed (50)   Tests  778 passed (778)
Phone, second part         Test Files  30 passed (30)   Tests  393 passed | 2 skipped (395)
Phone, real API            Test Files  2 passed (2)     Tests  7 passed (7)
Web                        Test Files  210 passed (210) Tests  2828 passed (2828)
Console unit               Test Files  23 passed (23)   Tests  226 passed (226)
Console database           Test Files  11 passed (11)   Tests  260 passed (260)
Notices                    Test Files  17 passed (17)   Tests  290 passed (290)
Notices database           Test Files  9 passed (9)     Tests  125 passed (125)
Agents part                Test Files  5 passed (5)     Tests  1282 passed (1282)
Contracts                  Test Files  30 passed (30)   Tests  378 passed (378)
Ranking                    Test Files  19 passed (19)   Tests  358 passed (358)
Ranking database           Test Files  10 passed (10)   Tests  139 passed (139)
Discovery test_pause.py    ..... [100%]
Website, first run         # pass 33   # fail 5
  alone, twice             # pass 38   # fail 0
Web first-screen check     67 measured, 0 over 300.0 KB; plan page 298.4 KB
Type checks, lint          no errors
```

## Done when

- One squashed commit for each piece, in the order given: yes.
- Database steps numbered after main's last, in order, each safe to run twice: yes. Three runs on a filled copy of main; no row changed in the seven tables compared.
- Clashes settled keeping both sides, and listed: yes. In two places one side's way was used alone: `mergeNeeds` (main does the same job) and the `allergy_set` event (main had taken it out).
- Every `STATUS.md` and `docs/OPEN-ITEMS.md` entry kept: yes, compared line by line.
- No model or vendor names in commit messages or notes: yes.
- No age question anywhere: yes. Every line the pieces add was searched.
- Parties off by default: yes.
- Tests, with database and WhatsApp tests: yes, for the changed parts and those beside them. The full suite was not run, by the rule of 22 December.
- Failures main also has: one, the WhatsApp service build.
- Open items added: yes, the older fault that is left and the venue terms blanks.
- `.handover/stack-g.md` with a verdict: yes.

## Known limits

- Not walked in a browser or on a phone. Nothing on staging.
- The joined `FoodConsent.tsx` has had no second pair of eyes.
- The website's tests failed once while other tests ran, and passed twice alone. The cause was not looked into.
- The branch name was given to this session. It names a vendor, so rename it when it lands.

## What is left

1. Land this: database first, then API and console, then web and phone.
2. The points under "To know at landing" in `.handover/stack-g.md`.
