# pxclosed-c2: round 2 check of the first pxclosed fix

Status: finished
Branch: `claude/pxclosed-c2-review-njonjb`
Model and effort: opus, high
Checked: `claude/pxclosed-fix1-wuktx5` at `9ca2246cc`, as it is. Main was not merged.

## Result

0 blockers, 0 majors, 4 minors (2 new, 2 left open from round 1). Both majors are closed for a true reason. Nothing that worked is broken. The report is `.review/pxclosed-c2.md`.

## What changed

Two files only: the report and this hand-over. No code.

## Tests run

```
agents            Test Files  49 passed (49)      Tests  2222 passed (2222)
API, part 1 of 3  Test Files  47 passed (47)      Tests  552 passed | 1 expected fail (553)
API, part 2 of 3  Test Files  47 passed (47)      Tests  571 passed | 9 expected fail (580)
API, part 3 of 3  Test Files  46 passed (46)      Tests  641 passed (641)
web, all          Test Files  150 passed (150)    Tests  2291 passed (2291)
web first screens First screens: 63 measured, 0 over 300.0 KB; biggest /me at 298.1 KB.
tests/            Test Files  1 failed | 25 passed (26)   Tests  1 failed | 393 passed | 4 expected fail | 48 todo (446)
```

API tests kept beside their modules: takes 143, advisory 39, consents 31, freshness 20, seen 20, editorial 6, whatsapp offline 20 (9 skipped) passed; ask 117 of 118; whatsapp 71 of 73. The four failures (one in `tests/`, one in ask, two in whatsapp) are not from this change. The report says why for each.

Types: clean for agents, API and web. Lint: clean for agents and the changed API and web files.

## Done when

- Are both majors closed for a true reason: yes. The first was shown from the page text to the curator's queue. The new tests fail with the old code.
- Did the fix break anything: no. It adds two small wording faults (new minors 1 and 2).
- All the tests of each changed package, and type checks: done (above).
- Report only, with counts and the tests line at the top: done.

## Known limits

- Not run: the phone, other packages, the browser journeys, the database's own SQL tests (no migration changed). No page was looked at by eye.
- The fix was not run together with today's main. Git finds no conflict.

## Left

- Four minors, if wanted: a wrong way out on a full open vote, "as written" on a start nobody wrote, and round 1's points 5 and 7.
- When landing: after pf20, run the API plan tests on the merge, because pxstale changed the same plan code.
