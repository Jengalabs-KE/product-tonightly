# pfp6, review round 1: phone night and party feel

Round: 1
Findings: 6 (all minor)
Blockers: 0
Majors: 0
Tests: pass
Verdict: ready to land. No blocker or major. The minors can go in `STATUS.md` or a small follow-up. The real-phone checks below are still owed.

Reviewed: the pfp6 build branch at `2d123c156`, against `origin/main` `f086470a8`, on a local merge that was not pushed. The reviewer did not write it.
Paths are under `apps/mobile/src/features/` unless they start elsewhere.

## Merge

No conflict. The branch already contains the current `main`, so it can land by fast-forward. If `main` moves first and one of these files conflicts, keep both sides: the large diffs in `Night.tsx`, `HomeSafe.tsx` and `SquareUp.tsx` are mostly re-indenting inside `Appear`. Compare with `git diff -w`, keep `main`'s logic and put it back inside the `Appear` wrapper.

## Findings

1. [minor] `night/screens/Night.tsx:167-171, 309-310`. "We're here" looks finished as soon as it is tapped, so a person may leave at once. If the call then fails, nothing on screen says so. They only feel an `error` buzz, on whatever screen they are now on. When they come back, the plain "We're here" button is there with no reason given. On `main` the button showed it was still busy, and there was no buzz. Checked with a throwaway test: after leaving, the haptics were `success`, then `error`. The tick at once is what M8-05 asks for, and the page never claims the crew can see it, so this is minor. Smallest fix: while `marks.hereBusy`, add the caption "Sending to your crew…" that the other two marks have, and play `error` only if the screen is still open.

2. [minor, already on `main`] `night/data/useNightMarks.ts:49`. If the first `getNight` answer arrives after the `nightHere` answer, it overwrites it. The tick and "Your crew can see it" go away and the button comes back, although the server has the mark. A second tap puts it right. Checked with a throwaway test: the same on `main` and on the merge. It matters a little more now, because the promise is that the tick is taken back only when the server says no. Smallest fix: count marks sent in a ref, and ignore a `getNight` answer that started before the latest one. `askCrew` sets the same view, so use the same guard there.

3. [minor] `night/screens/HomeSafe.tsx:184-190, 280`. The "In danger? Call for help." block now waits for the phone's storage to be read. On `main` it was drawn as soon as the plan was. The wait is normally a few milliseconds, but if a read never answers, the emergency numbers never show. Checked with a throwaway test that holds the storage read: shown on `main`, not shown on the merge. Smallest fix: draw the emergency block outside the `ready` check, under the loading shape as well as under the content.

4. [minor] `night/screens/Night.tsx:309-310`. For a screen reader, the "We're here" button disappears when tapped and nothing is spoken. The new "You're here." line has no live region, while the "Ask the crew" and home safe lines both got `aria-live="polite"`. Also, `aria-live` speaks on Android only, so on iPhone none of the three is spoken. Smallest fix: wrap the notice in a view with `aria-live="polite"`, and on iPhone call `AccessibilityInfo.announceForAccessibility`, as `takes/Composer.tsx` does.

5. [minor, sizes already on `main`] `party/screens/NewParty.tsx:112` and `night/ui/Album.tsx:115`. Two touch targets on lines this change edits are under 44 points. The remove-question cross is 36 by 36 (icon 16, padding 10, no `hitSlop`). The album consent row has no minimum height. Smallest fix: `hitSlop={4}` or `padding: 14` on the cross, `minHeight: 44` on the consent row.

6. [minor, read from the code, needs a phone to confirm] `night/ui/Album.tsx:89` with `packages/ui-native/src/v2/base.tsx:216`. The server signs new photo links on every album answer, and the kit's `Photo` uses the link as its recycling key. So adding or removing one photo can blank every photo in the album, then load and fade them all in again. Smallest fix: when a new answer arrives, keep the link already on screen for a photo with the same `photoId`, unless it is close to its one-hour end.

## What was checked and holds

- **Nothing double-sent.** Two taps in the same instant on "We're here" and on "I'm home" each made one server call (throwaway test). "Ask the crew" keeps its own guard and its button is off while busy.
- **Leaving mid-send.** "I'm home" still gets through after leaving, and the screen says so on return (throwaway test). It is saved on the phone first, as before.
- **Home safe never claims too much.** "Your crew can see it" and the `success` haptic come only after the server has it. A failure or refusal gets its own words, and "Sending" is cleared even if something throws.
- **What is sent to the server.** No route, body, order or analytics event changed.
- **Reduce Motion.** The press keeps its dim and drops the scale, the content only fades, and the title carries no shared tag. The app's own switch counts too.
- **Party title.** The remembered row is matched on both account and plan, so one party's or one account's title cannot show on another's page. It is in memory only.
- **Loading shapes.** Each is one spoken "Loading" item, not a pile of boxes. Sheets inside the faded content open in their own window, so the fade does not trap them.
- **Square up.** The money steps, the confirm sheets and the split are unchanged apart from the wrapper and the row highlight.
- **"Ask the crew" says Sending instead of ticking at once.** This differs from the list on purpose. It is the right call, because it notifies friends.

## Tests

All on the local merge. Tests, typecheck and lint ran one after another; each test run was split into parts that ran side by side.

- Night and party (`src/features/night`, `src/features/party`), in two parts: `Test Files  7 passed (7)`, `Tests  86 passed (86)` and `Test Files  6 passed (6)`, `Tests  126 passed (126)`. That is 212, the same as the hand-over.
- Typecheck of `apps/mobile`, after a full install and building its workspace packages: clean, exit 0. A first try failed only because `apps/web` was not installed yet.
- ESLint on the two folders: clean, exit 0.
- Extra, the full `apps/mobile` suite, which the hand-over says was not run, in four parts:
  - `Tests  399 passed (399)`
  - `Tests  410 passed (410)`
  - `Tests  1 failed | 547 passed (548)`
  - `Tests  519 passed | 2 skipped (521)`
- The one failure is `src/features/me/__tests__/reskin.test.tsx`, "Take after a plan". The snapshot was taken before the tags had loaded. Run alone, that file passes on the merge, `Tests  35 passed (35)`, and on `main`, `Tests  35 passed (35)`. This change does not touch it. It looks like a timing weakness in that test when the machine is busy.

## Only a real phone can show

1. The party title moving from row to page and back on iPhone and Android: a long title that wraps in the row but is cut on the page, the back swipe, and a quick back tap before the page has loaded.
2. Whether the press is felt at once, and whether the haptics are light and not doubled.
3. Whether anything jumps when a loading shape becomes content, most of all Home safe and the three Square up layouts.
4. Album photos: square, two columns, the fade, and finding 6.
5. Reduce Motion from the phone's setting and from the app's switch.
6. VoiceOver and TalkBack on "We're here", "Ask the crew" and "I'm home": what is spoken, and where focus goes when the button disappears.
7. On Android, whether cards with shadows look right while the content fades in.
