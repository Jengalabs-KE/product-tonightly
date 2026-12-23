# pfw4 hand-over (rows PF33 and PF34, group W4: web Me, Takes, Seen, Plus)

Status: finished

23 Dec 2026 (UTC). Ran as: the model set in the brief (named in the session's reply, not here), effort high. No helpers were started. Nilay typed nothing in this session.

Branch: the one assigned to this session.

## What must land before this

Nothing. pfw1 is already on main (`426e6c277`), so its branch was not merged. main was merged in up to pf27 (`f086470a8`).

## The four items

| Item | Fix | Test | Already on main, so left alone |
| --- | --- | --- | --- |
| M4-09 press | Stars, detail dots, the photo remove button and the two Plus payment choices now answer a press (`src/consumer/me/press.css`; dim only under Reduce Motion) | `takes/_tests/kept.test.tsx` "stars and detail dots answer a press"; the two Plus upgrade snapshots | Vibe chips, reaction chips, Me's rows and the Plus back link already answered (pfw1) |
| M6-13 the way back | Takes opens on the same tab and vibe with the same cards, Seen with the same feed; both read again behind and say so if that fails. Kept in memory only, never across sign-ins (`takes/_lib/kept.ts`) | `kept.test.tsx` "kept in memory" and "reading again behind a kept list" | One Take's page already came back at once (checked in a browser) |
| M8-11 reaction and name | A reaction shows at once and is put back if it fails. Your own card holds room for the place name | `kept.test.tsx` "a reaction shows at once" and "your own card holds the line" | |
| M9-12 loading | Grey blocks in the page's shape on Takes, one Take, Did you go, Seen, Find friends and a friend's invite; the composer holds its tag row and details; Me holds a row for the signed-in devices | `kept.test.tsx` "room held while things load"; `me/me-v3.test.tsx` devices row | `/me/plan` already does not move (pfw1's page skeleton), so no change |

Not done because another task owns the files: `NoAccountMe.tsx` (M4-09) and `me/privacy/` (M4-09, M9-12). `src/consumer/me/Privacy.tsx` is used by no page, so it was not changed.

## Measured, before and after

Chromium, 390 px wide, made-up data from a stand-in API, 600 ms a reply. "Before" is main at `0f6436e4c`. "Press" is taps that change look. "Shift" is how far the page jumps while loading.

| Page | Press before | Press after | Shift before | Shift after |
| --- | --- | --- | --- | --- |
| `/takes/new` | 17 of 29 | 27 of 29 | 0.067 | 0.003 |
| `/plus/upgrade` | 1 of 3 | 3 of 3 | 0.000 | 0.000 |
| `/takes` | 13 of 13 | 13 of 13 | 0.037 | 0.000 |
| `/seen/find` | 4 of 4 | 4 of 4 | 0.035 | 0.019 |
| `/me` | 16 of 18 | 16 of 18 | 0.000 | 0.000 |
| `/me/privacy` (not touched) | 25 of 25 | 25 of 25 | 0.321 | 0.321 |
| `/plus/not-open` | 2 of 2 | 2 of 2 | 0.008 | 0.008 |

`/me/plan`, `/plus`, one Take, Did you go and the invite were already full marks. The misses left on `/me` and `/takes/new` are text field labels. On `/seen` my script missed one link that wraps over two lines; pressed on its text it dims.

Also checked in the browser: a reaction shows 80 ms after the tap and goes back when the call fails; going back keeps the Takes tab, cards and scroll; a failed Takes load asks once, not in a loop; a held star shrinks, and only dims under Reduce Motion; loading shapes in light and dark.

## For whoever owns these (not fixed here)

- **Privacy** shifts 0.321: the "Who sees what" card lands late and pushes the consents down. Hold its place while the profile loads.
- **Me, on main too:** "Save" and both "Sign out" buttons look like plain text. The newer kit's button reset (`.p2 button`) overrides the older kit's `.tn-btn` on pages inside the plan theme.
- **`/plans/[id]` is at 299.5 KB of the 300 KB limit** (main alone: 299.4 KB). The next addition there fails the check.
- **Header (W1):** its right side moves 4 px when the session loads.

## Shared lines

No file outside group W4 was changed. `Plus.tsx` now imports `press.css`, and the Ask page (W2) imports `Plus.tsx`, so that small style loads there too. `STATUS.md` was not touched, because W4 does not own it. Suggested line: "pfw4 (web Me, Takes, Seen, Plus: M4-09, M6-13, M8-11, M9-12): finished, waiting for a check."

## Tests run

Only the tests of the changed folders and those beside them. The full suite was not run. No database tests: nothing there changed. After merging main:

```
apps/web  takes, seen, plus, me, test/account, test/consents, test/press, test/page-loading
          Test Files  14 passed (14)    Tests  144 passed (144)
apps/web  typecheck (tsc --noEmit): clean
apps/web  eslint on takes, seen, me, plus, src/consumer/me, src/consumer/plus: clean
apps/web  scripts/first-screen-check.mjs: 61 measured, 0 over 300.0 KB
```

## Done when

- **Each item listed with its fix and its test:** yes, above.
- **Type check clean:** yes.
- **What needs a real phone is listed, not claimed:** yes, below.

## Needs a real phone (not checked)

- Whether the press shows on a finger tap in iPhone Safari and Android Chrome. This goes for the whole web kit: it all uses `:active`.
- Going back by edge swipe in Safari: the kept list and the scroll place.
- Reduce Motion with the phone's own setting.
- Loading shapes against real fonts, long names and real tag lists; scrolling a long Takes or Seen feed.

## Known limits

- A reload forgets the kept lists. After sign-out nothing kept can be shown; it leaves memory when the page holding it closes, or at the next read.
- A second reaction on the same card while the first is saving does nothing, as on the place page.
- Coming back reads as many pages as were loaded before (at most 20 rounds).
- Find friends cannot know how many people are coming, so it holds two rows.
- All checks ran against a stand-in API, not the real one.
- The branch name carries a vendor name (decision 146). Rename it when landing.

## What is left

Nothing in W4 beyond the privacy and no-account files named above.
