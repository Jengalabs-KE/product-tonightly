# Review: pui11b, round 2

Diff reviewed: `git diff 16b8ccc4 25725a35 -- apps` (all under `apps/mobile/src/features/ask/anywhere/`), with
`.handover/pui11b-fix1.md`.
Reviewer: fresh session, opus, effort high. Did not write this code or do round 1. Report only; nothing fixed.

Round: 2
Findings: 2
Blockers: 0
Majors: 0
1. [minor] apps/mobile/src/features/ask/anywhere/__tests__/links-sheet.test.tsx:237 The "read once" check in "a poster card keeps its edits…" counts the fake API's calls that mention "submission" or "poster". In this test the sheet runs in fixture mode, so the poster port is the in-memory fixture and makes no API call at all: the count is 0 before and 0 after, and line 257 would pass even if the image were read on every turn. The hand-over (line 22) says this count proves the image is read once; it does not. The behaviour itself is right (my own spy on the fixture port's `readPoster` counted 1 read across three Asks, see below), and the edit-survival check in the same test does prove there is no remount. Fix: count `readPoster` calls directly (wrap `fixturePosters` in a `vi.mock` of `../../poster/posterPort`, as my probe did), and drop the API-call count.
2. [low] apps/mobile/src/features/ask/anywhere/shared/PosterCard.tsx:157 When nothing was read, the form still has the heading "Check what we read", right above "I can't read images yet. Add the details…". The two lines say opposite things. Fix: when `unread`, use a heading such as "Add the event's details".
Tests: pass
Verdict: minors only

## Round 1 blocker and major

- **Blocker 1: fixed.** `posters.ts:32` now keeps the port's draft and empties its fields when the reading is
  `"nothing"` or has no read field; `PosterCard.tsx:79` shows the `Check` form with `unread` and the line "I can't read
  images yet. Add the details and a person on our team will check them." (`PosterCard.tsx:160`). The live server's
  `confirmSubmission` (`apps/api/src/modules/submissions/routes.ts:193`) accepts the draft once title, category, start
  and venue are given, which is what the form requires before Send turns on. The no-port line no longer promises a
  person will look. Attack re-run (throwaway test in the real sheet, signed in, `holiday.png` which the fixture cannot
  read): the line shows, every box is empty, the kind of event is the person's to pick, Send stays off until the needed
  fields and the rights switch are set, `confirm` is called 0 times before the tap and 1 time after, with
  `{ title: "Rooftop night", venueName: "Lantern House", category: "nightlife", priceFromMinor: 150000 }`, and the
  "Thanks" line shows. The builder's own test with a live-shaped port returning `readFrom: "nothing"` passes too.
- **Major 2: fixed.** `useLinksAndPosters.tsx:157` `interleave` draws turns and cards in one flat array with stable
  keys (turn `id` and card `id`, both `uuid()`), and `TillyAnywhere.tsx:224` uses it, so a card never changes parent.
  Attack re-run: (a) the builder's two new tests fail on the round-1 code (I put back the round-1 `TillyAnywhere.tsx`
  and `useLinksAndPosters.tsx` for one run: "expected 'Amapiano Friday with DJ Kito Wave' to be 'Edited name'" and the
  link answer node was rebuilt), then pass on the fix; (b) my probe: a card made after turn 1 with typed Name and the
  rights switch on, then two more Asks: the order is `turn, card-poster, turn, turn`, the Name and switch are kept,
  `readPoster` was called once, and React logged no key warning; (c) a link card made before any turn stays first and
  is the same DOM node after two Asks.

## The new logic, attacked

- Empty form checks: needed fields, price ("15.5" turns Send off, "1500" on), rights switch, organiser choice ("I'm the
  organiser" turns Send off until a poster choice is picked): all hold. Signed out: the photo button gives the sign-in
  card; the picker is not opened and nothing is read.
- Double send: two clicks on "Send to Plansy" in the same tick, with a slow `confirm`: 1 call (web). On a phone the
  button turns off on the next render, as in the old flow; the server answers a second confirm with 409 "You've already
  sent this one." (`routes.ts:198`), so no second event is made. Not counted.
- No-port line: only reachable in tests; `useAppPosters` always gives a port in the app. The words are true.
- Keyed list: keys unique and stable; turns are only ever added in the sheet (no `reset` dispatch), so a card's `at`
  stays right; with no turns every card is drawn after the (absent) turns; closing and reopening the sheet unmounts the
  panel, so cards go with the turns and nothing is read again (checked: still 1 read). `tail` is still built each
  render for the test harness only; harmless.
- Sign-out with a card open: the card turns into the sign-in card while the sheet stays open; signing in again remounts
  the reader and reads (uploads) again, and now also loses typed details. This is round 1's minor 9, left open on
  purpose; not counted again.
- `onPasteLink` return: online, a lone link makes a card and empties the field; a link with words makes a card and
  keeps the words; offline, no card and the link stays (builder's test). The `links-cards` harness still ignores the
  return value; harness only.
- Round 1 minors claimed fixed: minor 3 (trailing dots, new table rows pass) and minor 6 (offline lone link, new test
  passes): fixed.
- Rules: no `main` change, no secret, personal data or machine path; fixture hosts are `.example`. No GitHub Actions.

## Tests run (diff only, each under `timeout 900`)

- `pnpm install --frozen-lockfile`: packages installed; pnpm ended with `ERR_PNPM_IGNORED_BUILDS` (esbuild and sharp
  build scripts not approved), as in round 1. Nothing below needed them.
- `pnpm run build` in packages/analytics, fixtures, geo, huddle-engine: pass.
- `apps/mobile`: `pnpm exec vitest run src/features/ask/anywhere`: `Test Files  6 passed (6)`, `Tests  238 passed (238)`.
- `apps/mobile`: `pnpm run typecheck` (`tsc --noEmit && tsc -p tsconfig.node.json`): pass, no errors.
- `apps/mobile`: `pnpm exec eslint src/features/ask/anywhere`: pass, no output.
- Throwaway checks, removed and not committed: the builder's remount tests against the round-1 code (2 failed, as they
  should); my probe file in the real sheet (`Tests  8 passed (8)`).
- Not run: `shots-pui11.mjs` (its `poster-cant-read` check now matches the line inside the form by reading the code);
  anything on a device or the live API. Database tests: not run: no database (none touched by this diff).
