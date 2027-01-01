# pxsteady1-fix1: the small repair after check round 1

Status: finished.

- Model: the one set in the task brief (not named in this public file). Effort: medium.
- Start: the round 1 work (`f21574e90`) joined with `origin/main` (`ac1681562`). `main` moved during the work (web app, hand-overs, `STATUS.md`, `docs/OPEN-ITEMS.md`) and is joined too; nothing under `apps/mobile` or `packages` changed with it.
- Tests only: no file of the app outside `__tests__` changed. No new package. No saved picture changed.

## What changed, by finding (`.review/pxsteady1-r1.md`)

1. **Winner test:** closed. It waits one turn and then asks for the tap. With the page's tap made late on purpose (temporary change, not committed): 0 ms green, 300 ms red, 1500 ms red.
2. **"Follow back":** closed as asked, with no change of the page: a row in `docs/OPEN-ITEMS.md`, one true sentence in `.handover/pxsteady1.md`, and a comment at the wait in `me/__tests__/reskin.test.tsx`.
3. **One-turn waits:** the comments in `listening.ts` and `reads.ts` now say that they rest on the order of turns. **`listening` was not put in place of `hookedUp`:** tried at all ten single-element presses, it left 9 tests red with React made late, both ways of doing it. There the element already listens and only its press is the old one, which `listening` cannot see. The row presses that it does mend used it already.
4. **Album:** the untrue comment and the wait that never waited are gone.
5. **Empty opacity:** read as 1 in `plan/premiumFeel`. With the press taken away, the 5 press tests are red.
6. **"a Take":** the case says that it stays green when the reader keeps the old copy.

## Every wait this work put in: does it cover something a person would see?

How the saved pictures were looked at: a temporary probe (not committed) recorded what each page says before the wait and after it, with all replies 400 ms late and then one at a time (replies 1 to 12, 14, 16).

| Wait | Covers something a person sees? | Why |
| --- | --- | --- |
| `me/reskin`, `answered`: someone's profile | **Yes, and it says something untrue** | "Follow back" for somebody you follow already, until the list of who you follow is in. The row in `docs/OPEN-ITEMS.md`. The same wait also holds back "Follows you" and the place name of a Take: parts not there yet, nothing untrue. |
| `me/reskin`, `answered`: Me, Take, Activity, Seen, Takes, Crews, Settings, Write a Take | Yes, nothing untrue | Counts, chips, notices and parts that are not there yet, or a loading mark. "How was this place?" before the name is in. |
| `plus/plus`, `answered` | Yes, nothing untrue | The Me page without its counts yet. |
| `ui/screens`, `answered` | Yes, nothing untrue | A loading mark or a part not there yet. Event: "About the venue" before the venue's name. Place: "Plan this" until your plans are in, then "Pitch to ...": the button changes, and both are things you can do. |
| `ui/screens`, Explore's held rows | No | The picture is of the rows loading, as on `main`. |
| `onboarding/reskin`, saves counted | Yes, nothing untrue | A "not counted yet" mark in the row's name, then the count. |
| `search/screen`, this search asked and answered | Yes, nothing untrue | The old row stays under the new chips, marked "Searching…". |
| `plan/premiumFeel`, `listening` (5 presses); `night/album`, `listening` (consent) | No | The gap between drawing and listening, under one frame. |
| `plan/premiumFeel`, winner, `hookedUp` | No | One turn, and the tap is asked for right after it. |
| `explore/screens`, `hookedUp` (pitch, two reactions) | No | The same gap: the press is still the old one for under one frame. |
| `night/album`, `hookedUp` (Remove) | No | The same gap. |
| `onboarding/ageDeclared`, `twoPeople`, `hookedUp` | No | The same gap. |
| `settings/phoneData`, `phoneSettings`, `thing` (2), `hookedUp` | No | The same gap. |
| `me/tillyLate`, `hookedUp` | No | The same gap, after the wait for calm that was there before. |
| `me/goneFromScreen`, `answered` | No | It lets the first visit end before the test holds the next read. |
| `shell/notTold`, `hookedUp` | **Yes, in a very narrow case** | The sign-out question starts listening one turn after it shows. If the crew is told inside that turn, the question stays up and says the crew has not been told. Nobody has to press there, so it is not the same as a lost press. Seen only in the test with React made late. A row in `docs/OPEN-ITEMS.md`. |

"Under one frame" is with no forced delay; the round 1 check agreed that a person cannot press inside it.

## Tests run

Phone app, web rendering, made-up data.

The 16 test files this work changes, ten times each, four at a time, beside a busy loop on each of the 4 processors:

```
run 1 to run 10, each:   Test Files  16 passed (16)   Tests  343 passed (343)
```

The whole phone app once, with the newer `main` not yet joined (it changes nothing the phone app uses):

```
Test Files  204 passed (204)
Tests  3404 passed | 2 skipped (3406)
Duration  585.40s
```

With forced delays (temporary files, not committed):

```
React 100 ms late, the 16 files:                 Test Files 16 passed (16)   Tests 343 passed (343)
saved pictures, replies late (15 runs), each:    Tests  43 passed | 37 skipped (80)
only React late, the 16 files (not the real order, before the comments):   Tests 19 failed | 324 passed (343)
```

The last line is finding 3: the one-turn waits rest on the order of turns.

Types (`tsc --noEmit`, `tsc -p tsconfig.node.json`): exit 0. Lint, the changed files: exit 0.

## Done when

- 1 closed: yes.
- 2 closed: yes (row, sentence, comment; the page itself is another piece's).
- 3 closed: the comments yes; `listening` in place of the one-turn wait no, for the reason above.
- Counts in this file: yes.
- Pushed: yes.
- No test runs any more: yes (checked in the process list).

## Known limits

- The seven tests named in `.handover/pxsteady1.md` can still go red now and then.
- The probe covered the saved pictures. The other waits were judged by reading the test and the page.
- Not run: a phone, a browser walk, the phone app's database tests, other packages' tests, GitHub Actions.
- The branch is the one the session was assigned. Its name does not follow the repository's branch naming rule (decision 146), so land the commits under another name.
- `STATUS.md` was not changed: it is outside this task's files.

## What is left

- Land the branch.
- The three `pxsteady1` rows in `docs/OPEN-ITEMS.md`.
