# pxjoin4, check round 3 of 3: what came after round 2

Reviewed commit: `00cdd2d45`, only the difference from `acbd9c0e1` (round 2: 0 blockers, 0 majors). Main is still `db6d0bc89`.
Blockers: 0
Majors: 0
Minors: 1 (one word in a document)
Tests: pass
Verdict: may it land: **yes**

The checker did not write this work. Report only: nothing was fixed. "Tried" means a throwaway test with made-up people; none is committed.

## Findings

1. **[minor, document] `STATUS.md`, the entry "a phone test that was red now and then".** It says five second taps are mended. The code and `.handover/pxjoin4-test.md` have six. Smallest fix: "Six".

## 1. The files

Under apps, packages, services, supabase and tests, six files. One is app code, with one line changed:

- `apps/mobile/src/features/onboarding/terms.ts` (the line)
- tests: `me/__tests__/pb6.test.tsx`, `me/__tests__/screens.test.tsx`, `me/__tests__/tillyStaysOpen.test.tsx`, `shell/__tests__/termsAsk.test.tsx` (phone), `services/agents/test/finder.test.ts`

The rest is documents: `STATUS.md`, `docs/OPEN-ITEMS.md`, `.handover/`, `.review/`.

## 2. The line

It is word for word the one that round 2 tried. The mark is set only while the question is still the current one, the same rule that already takes it off.

| Case | Result |
| --- | --- |
| Ordinary opening | As before: covered while our server is asked, then free or on to the terms step |
| Sign-out, same person again, the old read ends after | Free (the new test). Free as well when a new question had to be asked, with and without a record |
| The old read ends while the new question runs | The page stays covered for the new question, then free. Tried |
| Somebody else signs in | Covered for their own question only, then free. Tried |
| Two questions at once | One call to our server, covered until the answer, then free. Tried |
| An answer at once | Never left covered. The mark is set before any answer can be handled. Tried, with and without a record |

Its new test is red without the line (1 failed, 31 passed). The six tries also pass without it: they show that the line breaks nothing, and the new test alone shows what it cures.

## 3. The mended tests

- **pb6, screens, tillyStaysOpen:** no `expect` was changed, added or taken out. Six taps or answers now happen inside `act`. In "says when the answer could not be saved" the answer is now lost after the tap, not set to be lost before it. The person sees the same, and the same is expected.
- **finder.test.ts:** the new case is red when the guard on the "nothing found" answer is taken out (1 failed, 26 passed).

## 4. Tests, run once on `00cdd2d45`

    phone: termsAsk, tillyStaysOpen,
      screens, pb6, rootStack            Test Files  5 passed (5)   Tests  147 passed (147)
    services/agents: finder.test.ts      Test Files  1 passed (1)   Tests  27 passed (27)
    types of the phone app (both parts)  exit 0
    own tries, not committed             Test Files  1 passed (1)   Tests  6 passed (6)

Not checked: the whole runs (`.handover/pxjoin4-test.md` has the phone's), lint, how often the once unsteady test is red, a real phone.
