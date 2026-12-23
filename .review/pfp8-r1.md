# pfp8, review round 1: premium feel on phone Ask and onboarding

Round: 1
Blockers: 0
Majors: 0
Minors: 5
Tests: pass (one known timing flake, and the database tests could not run here; see Tests)
Verdict: ready to land, but only after pf20 is on `main`. The minors can go in `STATUS.md` or a small follow-up. Finding 1 is worth a one-line fix first: people see it the first time they use Tilly.

Reviewed: `pf8-build-wytz70` at `c0d989c33`. The hand-over says it is built on pf20, so I reviewed only its own commits (`0b5d3b393..c0d989c33`) and did not merge `main`. I did not write this code. Report only; nothing was fixed.
Judged against: rows M3-03, M3-17, M8-07, M8-08 and M9-08 of `docs/design/PREMIUM-FEEL-SCORES-2026-12-22.md`, `design/MOTION.md` and the hand-over. The pfp8 brief itself is not in the repository.
Paths are under `apps/mobile/src/features/` unless they start elsewhere.

## Database steps

- **This branch's own commits: none.** No new library and no lock file change either.
- **It carries pf20's two**, because it is built on pf20: `20261222200000_pf20_01_place_verified_at.sql` and `20261222200100_pf20_02_privacy_promises.sql`. They land with pf20. Their numbers are lower than nine steps already on `main` (the latest there is `20261224000100`), so check that the tool that applies them accepts older numbers. That is for the pf20 landing.

## Landing

- pf20 was not on `main` when I finished.
- `main` moved to `01bb0f4c5` during the review. A dry merge gives one conflict, in `STATUS.md`. Neither new commit on `main` touches the Ask, onboarding or Me folders. I did not test that merge.

## Findings

1. [minor] `ask/AskScreen.tsx:247-250`. **A typed question turns into the words "Voice note" as the AI question comes up.** Open Ask with a typed question before answering "Allow and ask". The header shows the question, changes to "Voice note", then fades to Tilly.
   - Measured in Chromium on a live-Tilly build: "Voice note" was at full strength about 60 ms after the change and gone after about 180 ms. A throwaway test shows the same.
   - Cause: the shape on its way out reads `asked ?? thread.turns[0]?.text`. Both are empty while the AI card is up, so it falls back to "Voice note".
   - Everyone who opens Ask with a question before giving that answer sees it.
   - Smallest fix: add `?? openedWith` before the fallback, in the words and in the label. Add a test with the AI question unanswered.

2. [minor] `ask/components/TurnView.tsx:122-123`. **Only the first cards fade in.** All cards share one fade box. Cards that come in a later batch (the web search after our own places) appear at once, at full strength. Measured with a made-up stream: first card 0 to 1 over about 110 ms, second card at 1 in its first frame.
   - It is no worse than before this branch. M9-08 and `design/MOTION.md` ask for content to fade in.
   - Smallest fix: put the `Appear rise={0}` around each card, not around the list.

3. [minor] `ask/components/TurnView.tsx:94-103`, `ask/anywhere/TillyAnywhere.tsx:263-281`. **The held place still moves, more than the hand-over says.** It names one move, about 24 points down. Measured in Chromium at 390 wide:
   - The skeleton drops 34 when the "Rooftop", "6 people" tags arrive above it (120 to 154, one row of tags; two rows drop it further). The real API sends the tags after "thinking", so this is the normal case. The made-up Tilly sends them at once, which hides it.
   - When the answer ends, the cards moved 28 down with the made-up Tilly, and 30 up with a one-line answer.
   - In the Tilly sheet the first answer also shifts 4 when the search starts (gap 12, then 8; by reading).
   - What does work: the card lands within 1 point of the skeleton, and the skeleton replaces a bigger push than before.
   - Smallest fix: keep a row's height for the tags while thinking, use the same gap in the sheet, and correct the comment "nothing moves".

4. [minor, tests] **Four of ten deliberate breaks were not caught** by the new tests and the Tilly sheet's tests: the header swap with no fade at all; turns in the Tilly sheet with no arrival; the header keeping the question while the AI card is up; "Skip" set to show no press.
   - The M3-17 test only checks which `Pressable` is imported, so a tap set to `feedback="none"` still passes.
   - The six that were caught: Reduce Motion in onboarding, the 600 ms hold, turns arriving on Ask, the card fade, the question in the first frame, and the tick on the box.

5. [minor] Commit `0b5d3b393`. **Its message holds the full branch name, which names an AI vendor** (decision 146). The hand-over says so. `scripts/ci/commit-message-check.sh` does not catch it. Smallest fix: land as one squashed commit with its own message. No history needs rewriting.

## The five items

| Item | Result |
| --- | --- |
| M3-03, onboarding under Reduce Motion | Done. Every step fades. The phone's setting and the app's own switch both count. |
| M3-17, taps that show nothing | Done. No plain `Pressable` is left in either folder, except the box behind the code cells, which only moves the cursor. Ticks match the table in `design/MOTION.md`. |
| M8-07, first open | Done. 600 ms measured (it was 1.6 s). A tap goes on at once. |
| M8-08, turns and header | Done, with finding 1. A turn rises 8 and fades; under Reduce Motion it only fades. The header stayed 44 high. |
| M9-08, skeletons | Done, with findings 2 and 3. No spinner is left in the two folders. |

## Also checked, and holds

- No route, request, consent rule or analytics event changed. Terms and consent boxes keep their role, label and checked state.
- The header swap copes with a swap back half way. The shape on its way out takes no touch and is hidden from screen readers.
- Skeletons are silent; the words beside them are still read out.
- A failed or stopped turn leaves no skeleton behind.
- The merge commit `0b5d3b393` is exactly what git makes from its two parents. Nothing was slipped in.
- Snapshot changes are the clear row background only, as the hand-over says.
- No secrets, no personal data, made-up places only.
- In the browser there is a blank of about 0.3 s between first open and welcome. This branch did not cause it: the untouched step before it (start page to first open) shows the same blank. Look for it on a phone.

## Tests

On `c0d989c33`, after a full install and building the shared packages. Only `apps/mobile` is changed by this branch's own commits. My very first run was before that build and failed on missing packages; it says nothing about the branch and is not counted.

- `apps/mobile`, all tests, half 1: `Test Files  64 passed (64)`, `Tests  878 passed (878)`.
- `apps/mobile`, all tests, half 2: `Test Files  1 failed | 63 passed (64)`, `Tests  1 failed | 1153 passed | 2 skipped (1156)`.
  - The failure is `me/__tests__/reskin.test.tsx`, "Take after a plan": the snapshot was taken before the tags loaded. It is the flake already noted in `.review/pfp6-r1.md`.
  - Half 2 again, in two parts: `Tests  593 passed (593)` and `Tests  561 passed | 2 skipped (563)`, no failure.
  - That file alone, four times on this branch and once on its base: `Tests  35 passed (35)` each time.
- Type check, all packages: `26 successful, 27 total`. `apps/mobile` is clean. The one that fails is `tests`, with 5 errors in `services/agents/src/live/config.ts` and `model/config.ts`. The base gives the same 5, and this branch changes neither file.
- ESLint on `apps/mobile`: clean, exit 0.
- Web first-screen check: `First screens: 63 measured, 0 over 300.0 KB; biggest /me at 298.0 KB.` `/me` has 2 KB left. This branch adds nothing to the web app.
- Commit message check: `Commit messages are clean (6 checked).` Secret scan: `No secret patterns found.`

**Not run**

- The two phone test files against the real API (`shell/__tests__/api.integration.test.ts`, `me/__tests__/b17.integration.test.ts`). They need the local database, and its image could not be downloaded here (`Data limit exceeded`). Both load, then stop at `connect ECONNREFUSED 127.0.0.1:54422`. Run `pnpm --filter @tonightly/mobile test:api` on the server before landing.
- The tests of the other packages that pf20 changes (API, web, notify, WhatsApp, agents, database). They belong to pf20's own review.

## Only a real phone can show

The hand-over's list is right. Add:

1. The Reduce Motion fade's length. The screen library sets the time on iPhone only, and not for the food consent sheet, so "150 ms" may not hold on Android or for that sheet.
2. Whether a blank shows between first open and welcome.
3. Card shadows while a turn fades in on Android.
