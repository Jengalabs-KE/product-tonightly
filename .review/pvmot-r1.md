# Review PVMOT, round 1: animation and motion

Round: 1
Blockers: 0
Majors: 0
Minors: 2
Tests: pass

Reviewed: branch `pvmot-animation-motion-3qhiu1` at `d99dfa60d`, merged locally with `origin/main` at `c9c28b49e65db65be3dad990d7d316f97d0535c3`. No conflicts. The merge was not pushed.
The browser checks below ran on the merge with the main of an hour earlier, `f8f6376d2`. Main then moved, so every test, type check and the first-screen check was run again on `c9c28b49e`.
Reviewer: a session that did not write this code. Report only, nothing fixed. Made-up data only.

In short: all four fixes do what the hand-over says. With Reduce Motion on, nothing moves and a short fade stays. No tap is blocked. It can land. Watch `/me`: it is at 299.1 KB of 300.

## Findings

1. **[minor, new here] `packages/ui-web/src/styles/kit.css:23`. With Reduce Motion on, changing the theme makes the text hard to read for a moment, and costs a slow phone more work.**
   - Why: the rule fades the fill of every element on the page. The text colour changes at once. So dark text sits on a dark card, or light on light, until the fill catches up.
   - Trigger: Reduce Motion on, page open, change light to dark (the theme choice on Me; by reading, also when the device changes by itself). Measured in Chromium on the built app, slowed 6 times, by setting the theme on the page:

     | Page | Several texts under 2:1 contrast, main | The same, merged | Longest frame, main | Longest frame, merged |
     | --- | --- | --- | --- | --- |
     | `/explore` (451 elements) | never | for 95 to 227 ms | 51 to 112 ms | 95 to 158 ms |
     | `/me` | never | for 30 to 113 ms | 22 to 36 ms | 30 to 67 ms |
     | `/p/FRIDINNER` | never | for up to 65 ms | 18 to 41 ms | 19 to 41 ms |

   - Why minor: people change theme rarely, it lasts under a quarter of a second, and only with Reduce Motion on. A chosen chip has the same effect for one frame at most, as the newer kit already has without Reduce Motion.
   - Smallest fix: fade the fill only on buttons and links, and only opacity on everything else. Tried in a throwaway run: the text is never under 2:1 on the three pages. The frame times came down only partly (72 to 115 ms on `/explore`).

2. **[minor, mostly already on main] `/me` has 0.9 KB left under the 300 KB limit.** It is at 299.1 KB on this merge. This branch adds about 0.1 KB to each page; the rest was there.
   - Trigger: almost any further change to `/me` or to the shared code fails `pnpm --filter @tonightly/web test`. Landing another branch first could do it.
   - Smallest fix: none needed here. Run the first-screen check again at landing, and give `/me` a trim soon. `/plans/[id]` has 3.5 KB left.

## The questions asked

| Question | Answer |
| --- | --- |
| Does motion respect Reduce Motion? | Yes. Read back in Chromium for 18 parts of both kits and the guest page: every keyframe animation left is a 150 ms fade, or the spinner appearing with no spin. Transitions are opacity and fill only |
| Does anything block or delay a tap? | No. The new rules add no layer over the page and do not touch taps. On `/explore`, slowed 6 times, chips answered in the same range as on main (80 to 256 ms, and 63 to 238 ms on main; one run each, so read it as "no clear change"). The guest browser tests pass on phone and desktop with Reduce Motion on |
| Are low-data phones worse off? | No. About 0.1 to 0.3 KB more per page, no new file, no new script on a page |
| Are older phones worse off? | No, better. Without `linear()` the guest moon and tick now move; on main they did not. The only added work is finding 1 |
| Is the plan page under 300 KB? | Yes: `/plans/[id]` 296.5 KB, guest plan page `/p/[code]` 276.6 KB. 63 pages measured, none over |

## The four fixes

| Fix | Checked |
| --- | --- |
| 1. A short fade stays under Reduce Motion | True. It also mends the newer kit's button spinner, which never showed on main (opacity stayed 0) |
| 2. Browsers without `linear()` | True with the function renamed so Chromium rejects it. The fallback block is in the built CSS, and Reduce Motion still wins over it. Not tried on a real old Safari |
| 3. No snap at the end of a web spring | True by the numbers. Only the guest moon and tick use these curves today. Sheets and vote cards work out their own path and already ended without a jump |
| 4. The web motion gallery | True. It reads the times from the kit |

The branch's new tests are real: on main's code they give 21, 1 and 1 failures (`ui-web`, `tokens`, `apps/web`). The token files were built again from the source and nothing changed.

## Tests, on the merge with `c9c28b49e`

```
packages/tokens     Test Files  3 passed (3)      Tests  22 passed (22)
packages/ui-web     Test Files  19 passed (19)    Tests  1368 passed (1368)
packages/ui-native  Test Files  19 passed (19)    Tests  1342 passed (1342)
apps/web            Test Files  152 passed (152)  Tests  2386 passed (2386)
apps/web first-screen: 63 pages, 0 over 300.0 KB. Budget kept.
```

Type checks and lint: clean for the four packages. Type checks of `apps/admin` and `apps/mobile`, which use them: clean. `apps/admin` unit tests: 125 passed.
Guest browser tests, on the merge with `f8f6376d2`: 32 passed on the phone size, 32 passed on the desktop size.

One failure was seen and then not again. In the first full `apps/web` run, with a build running beside it, `src/consumer/test/pf27fix.test.tsx` ("a refused refresh clears kept plans and opened links") failed once: 1 failed, 2374 passed. Alone it passed 3 of 3 on the merge and 3 of 3 on main, and the next full run gave 2375 of 2375. It tests sign-out, which this branch does not touch. Main has since changed that test file.

## Not checked

- No real phone, no real Safari, no screen reader.
- The signed-in browser tests (`src/consumer/e2e`) need a database and were not run.
- Page to page changes still have no fade under Reduce Motion. The hand-over says so, and it is on purpose.

## For landing

- The branch name has a vendor's name in it. Rename when landing (decision 146). The commits are clean.
- `STATUS.md` is not updated on the branch. The hand-over has the wording.
