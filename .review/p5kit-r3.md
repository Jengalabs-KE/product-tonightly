Round: 3
Findings: 9
Blockers: 0
Majors: 1
1. [major] packages/ui-web/src/v2/play.ts:158 (byte-for-byte copy in packages/ui-native/src/v2/play.ts:158; used by ReactionSummary in ui-web playParts.tsx:508 and ui-native playParts.tsx:674) `reactionLine` gives the wrong count when there is no first name. `if (!first || count === 1)` sends every nameless call to "1 person found this yummy", whatever the count. Probe: `reactionLine(undefined, 12)` and `<ReactionSummary people={[]} count={12} />` both say "1 person found this yummy". This is a real case: people is empty when none of the reactors are friends who share with you, so a Take with 12 reactions from strangers says 1. That breaks the "real counts only" guardrail (#42) this part promises. Fix: handle `!first` on its own (`count === 1 ? "1 person …" : "${count} people …"`) and add tests for (undefined, 1), (undefined, 12) and ("", 3).
2. [minor] packages/ui-web/src/v2/playParts.tsx:421 and :516 (native playParts.tsx:561 and :687) Motions that should play when a part first appears never play. `Pop` skips its first render, but the drop's Pop mounts only in the open branch, and the pill's Pop mounts only when count goes above 0. Probe: DropCard re-rendered from wrapped to open keeps class `pl-pop pl-block` (no bounce) on web, with 0 Animated calls on native. NewFromFriendsPill going from 0 to 3 also does not animate. So the drop reveal (motion 7) and the pill's "450 ms in" (motion 13) never run. Rank up (motion 14, "you open the board after passing someone") cannot play on open either: Pop's trigger is the row index, and that does not change on mount. Fix: keep one Pop mounted across the wrapped and open states (or trigger on mount when the motion is an entry), and add a test for each motion.
3. [minor] packages/ui-native/src/v2/playParts.tsx:84 The native `Pop` effect runs on every trigger change, including a change back to 0. It also re-runs when `reduced` changes. Probes: (a) in ReactionBar, tapping Yummy and then Helpful runs 3 springs, because Yummy's trigger goes from 1 to 0 and Yummy pops again; (b) when the system Reduce Motion answers true after mount, every Pop on screen fades in once with no trigger change (1 timing call). That is motion for exactly the people who turned it off. Web does not have (a). Fix: play only when the trigger changes to a new non-idle value; leave `reduced` out of the play condition (read it from a ref); add tests for both.
4. [minor] packages/ui-native/src/v2/haptics.tsx:15 The doc comment says the play parts buzz "streak rigid, XP fill soft, rank up light". No part calls rigid, soft or the rank-up light. Probe: StreakCard re-rendered from count 3 to 4 played no haptic. MOTION-AND-PLAY.md also asks for `impact(.soft)` as a Stamp lands. Only the reaction (light), Stamp (success), Unwrap (medium), cheer and pill haptics exist. Fix: play rigid when the streak count rises, light on rank up and soft when the XP fill ends (all on change, never on mount), or correct the comment and the hand-over.
5. [minor] packages/ui-web/src/v2/playParts.tsx:471 (native playParts.tsx:625) ReactionBar throws away the user's tap whenever the `reactions` prop is a new array. Probe: with `reactions={[{ key: "yummy", count: 3 }]}` written inline, and an onToggle that re-renders the parent, the tap fires onToggle(yummy, true), but the button snaps back to "Yummy, 3" and not pressed. A second tap sends `on: true` again. Fix: reset local state only when the counts or `on` values change (compare by value), or make the bar fully controlled; document which, and add a test.
6. [minor] packages/ui-web/src/v2/playParts.tsx:353 (native playParts.tsx:480; podium web :339) Each crew board row puts its spoken text ("2. You, 590 XP, up 2") in `aria-label` on a div or View with no role. Screen readers ignore a label there and read the parts instead. Probe: the row's role is null; the text read is "1 W Wanjiru 5-week streak … 640"; the move shows only as an aria-hidden caret and a bare number. So the direction ("up 2", "down 1") is lost. Fix: give the row a role that takes a label (listitem in a list, or `accessible` on native), or add visually hidden "up"/"down" text, and add a test.
7. [minor] packages/ui-web/src/v2/playParts.tsx:251, :286, :555, :571 (native :353, :392, :751, :771) ChallengeCard, ChallengeList rows, ChallengeFeedCard and LevelChip are buttons whose `aria-label` replaces their content. Screen readers do not hear the sub line, "4,812 joined", the friends, the XP, the note ("A Take on Skyline Terrace would do it") or the level progress. This is the same pattern round 1 rated major on the Take card and round 2 left open as a minor on plan and photo cards. Fix: drop the override and let the content name the button (as on the Take card), or add the missing parts to the label, and add a name test like the Take card's.
8. [minor] packages/ui-web/src/v2/v2.css:241 The Stamp ring spin (24 s, infinite) is gated only by the browser's prefers-reduced-motion. The in-app switch (`reduceMotion` prop on StampEarned) does not stop it, though the same prop stops the drop, shine and confetti. Fix: add a reduced class (for example `.pl-fade .ring { animation: none }`) and test it.
9. [low] packages/ui-web/src/v2/playParts.tsx:104 (native ProgressBar) and play.ts:128, :231. ProgressBar draws a 2% fill at 0, so "0 of 1" looks started. The XP row "A place new to you" has the sub line "First Take on a place: +50 more", which repeats the row above and reads oddly. The drop-reveal motion records easing "bounce" only; the spec says standard for the flip and bounce for the rise. Fix: 0 width at 0; sub "On top of the Take" or nothing; note both easings.
Tests: pass
Verdict: fix needed

## Scope
Part ui2 only, as the brief's rule says: `git diff a1737fb aa995bc` (the merge of claude/p5kit-ui2-a1-nzx740 into oracle/p5kit). It changes 23 files: play.ts, playSample.ts, playParts.tsx, playStories.tsx and play tests in both kits; base, haptics, index and stories; v2.css; the tokens test; snapshots; and the hand-over. Read against design/prototype-v2/MOTION-AND-PLAY.md and screens-game.js on main.

## Earlier blockers and majors
- Rounds 1 and 2 had no blocker.
- Round-1 major 1 (web Sheet focus on re-render): still FIXED. ui2 does not touch structure.tsx or cards.tsx in either kit. The focus tests ("keeps focus in a field when the parent re-renders with a new onClose", "you can type in a field inside an open sheet") pass.
- Round-1 major 2 (Take card as one button hiding its parts): still FIXED for the Take card in web and native; its name tests pass. ui2 adds new buttons with the same override pattern (finding 7, minor, as in round 2).
- Round 2 had no major. Its minors (plan-card label, Sheet focus trap, stacked Esc, native Sheet haptic, round-1 minors) are untouched by ui2 and still open. They go to OPEN-ITEMS.md.

## What the change gets right
- All 90 prototype screen ids are in the hand-over map. I extracted the ids from `screens-*.js` on origin/main and diffed them with the table: identical.
- play.ts and playSample.ts are identical in both kits, and a test enforces it.
- The motion table matches the spec's durations, haptics and Reduce Motion fades (100 to 250 ms). The token test checks the durations and easings against prototype tokens.css.
- The crew board uses no error colour, which matches the prototype (grey down, green up).
- Stamp success plays once across re-renders, even with an inline engine. The effect leaves out `play`, so round 2's haptic minor does not repeat here.
- Snapshots: additions only (native 252+/0-, web 240+/0-).
- Sample people are first names only, with no faces, phones or places tied to a person.
- No path outside the three packages and the hand-over; no buzz/ path, secret or hard-coded path. Commits are by Jenga Labs.

## What ran (cloud container, branch at aa995bc = oracle/p5kit after ui2)
- `pnpm install --frozen-lockfile`: installed; it ended with the known ignored-builds note (esbuild, sharp).
- tokens: typecheck exit 0, lint exit 0, test 2 files, 11 passed.
- ui-native: typecheck exit 0, lint exit 0, test 8 files, 668 passed.
- ui-web: typecheck exit 0, lint exit 0, test 7 files, 615 passed; build exit 0.
- Round-1 regression tests re-run on their own: web focus and Take tests 12 passed; native Take tests 9 passed.
- Throwaway probe tests in both kits (findings 1 to 7), run once and deleted, not committed.
- No CI, no workflow and no `main` change.
