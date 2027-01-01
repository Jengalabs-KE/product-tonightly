# pxsteady1, check round 1 of 2

Reviewed commit: `f21574e900963f9218bf79141c7f6add4c8bc0cd`, against main `62f5eddc1`
Blockers: 0
Majors: 2
Minors: 4 (2 of them main has in full too)

The work does what it set out to do. Both known reds are explained and gone, and both whole runs were green. Two things need a small repair first: one test now holds less than before, and one wait covers a false word on a page, which the hand-over says was not there.

## 1. Findings

| No. | Severity | Where | Trigger and what is wrong | Smallest fix | Tried | Main too |
|---|---|---|---|---|---|---|
| 1 | major | `apps/mobile/src/features/plan/__tests__/premiumFeel.test.tsx:254` | "shows the winner with no forced wait, one success tap": the tap may now come up to 5 seconds after the winner. Make the page tap 300 ms or 1500 ms late: main's test is red, this one is green. The test is there to hold that nothing is held back. | Wait one turn, then ask: `await hookedUp(); expect(felt).toHaveBeenCalledWith("success");` | yes: green as it is, green with React 100 ms late, red with the tap 300 ms late | no |
| 2 | major | `apps/mobile/src/features/me/__tests__/reskin.test.tsx:83`, for the page `apps/mobile/src/features/me/People.tsx:66` (and `:141`) | The wait hides a fault of the page. Someone's profile says "Follow back" for a person you already follow, until the list of who you follow is in. If that read is refused it says so for good, with no word about the failure. The Followers list does the same. The hand-over says no such fault was found. | In this branch: the row below in `docs/OPEN-ITEMS.md`, and one true sentence in the hand-over. On the page, later: do not draw the button while that list is loading or was refused (`follows.lists.following`). | yes, fault and page fix (profile only; the nearest tests stay green) | the page fault yes, the hiding no |
| 3 | minor | `apps/mobile/src/shell/__tests__/listening.ts:15`, `reads.ts:30` | `hookedUp` and `answered` wait one turn. They do not look at a condition. It works because React's work stands in the same queue, before it. If only React's turn is made late, 16 tests are red again. On a busy machine this did not happen. | Say in the comment that it rests on the order of turns. Use `listening` where a press on one element is meant. | fault yes, fix no | no |
| 4 | minor | `apps/mobile/src/features/night/__tests__/album.test.tsx:213-214` | The comment says Remove is still off when the new photo shows. It is not: both change in one drawing, and the wait never waits. `hookedUp` on the next line is what mends the test. | Take out the comment and the wait. | yes | no |
| 5 | low | `apps/mobile/src/features/plan/__tests__/premiumFeel.test.tsx:97`, `:109`, `:123` | An element with no press feedback at all has an empty opacity, which reads as 0, so "less than 1" passes. | Read an empty opacity as 1, as the album test does. | fault yes, fix no | yes |
| 6 | low | `apps/mobile/src/features/me/__tests__/goneFromScreen.test.tsx`, the case "a Take" | Stays green when a 404 no longer takes the old copy away in the reader. The page itself shows the error in place of the copy, so no person sees it. The other four cases go red. | None needed; or say so in the case. | yes | yes |

## 2. Each changed test: does it hold what it held?

I took the guarded thing out of the source, one at a time, and ran the test.

| Test | Taken out or changed | Result |
|---|---|---|
| plan row; Reduce Motion; occasion and crew card; who; a person to add | the press no longer dims | all 5 red |
| plan row | a buzz is added | red |
| a person to add | no highlight; no tick | red, red |
| the winner | two taps | red |
| the winner | the tap 300 ms and 1500 ms late | **green, main's test red** (number 1) |
| album: consent tick; links kept | no feedback; new links used; Remove stays off | red, red, red |
| pitch warning private | the words "Only you see this" | red |
| dishes and a reaction | the reaction can not be taken off | red |
| the old copy goes (5) | the old copy is kept | 4 red, "a Take" green (number 6) |
| two questions | the second is lost; the second goes at once | red, red |
| account with no age answer | another name sent; another page opened | red, red |
| what a no cleared | a cleared need comes back | red |
| search chips | open now not asked; old rows stay | red, red |
| after a save | the page still counts as changed | red |
| voice button | it asks for the microphone | red |
| both "starts a plan" | no card sent; its own time lost | red, red (both tests) |
| sign-out question | it stays | red |
| saved pictures: Event, Me, Me with the plan row, Me without an account, someone's profile, Explore | one word or count of each | all red |

No saved picture was changed by the branch.

## 3. The cause, and the forced delay

- **React 100 ms late, the 16 files:** main's versions 27 red, among them the first known red. The branch: none.
- **One reply 400 ms late, saved pictures, with the new wait switched off** (reply 1 to 7): the venue's reply turns the Event page red, as reported. Also Today, Explore, Me, profile, Take and others.
- **Every reply 400 ms late, with the new wait:** 43 of 43 green.
- **A busy machine** (8 busy programs on 4 cores), the 16 files: all green.
- **Fixed time, or again until green:** no new fixed wait and no retry. The 50 ms in the winner test and the 40 ms in the two questions test are main's own. `answered` repeats only while a read is out, and fails after 5 seconds.
- The lost presses are inside one turn between drawing and listening. A person can not press there. I agree with the hand-over on that.

**What the pages say while a reply is late.** I read the differences for reply 1 to 7. All but one leave the late part out, or show it loading, which is true: a count, a venue, chips, a plan card. The one that says something false is number 2.

## 4. No source file changed

True. The branch changes test files, two new test helpers, its hand-over and one row in `docs/OPEN-ITEMS.md`.

## 5. Tests

Tests: pass

The whole phone app, twice, one after the other, nothing beside it, on the reviewed commit:

```
run 1   Test Files  194 passed (194)   Tests  3085 passed | 2 skipped (3087)   457 s   exit 0
run 2   Test Files  194 passed (194)   Tests  3085 passed | 2 skipped (3087)   459 s   exit 0
```

The shorter runs:

```
React 100 ms late, 16 files, branch:           Test Files 16 passed (16)   Tests 343 passed (343)
React 100 ms late, 16 files, main:             Tests 27 failed | 316 passed (343)
every reply 400 ms late, 3 picture files:      Tests 43 passed
busy machine, 16 files, branch:                Test Files 16 passed (16)   Tests 343 passed (343)
only React late, 14 files (not the real order): Tests 16 failed | 253 passed (269) (number 3)
```

Types (`tsc --noEmit`, `tsc -p tsconfig.node.json`): exit 0. Lint, the changed files: exit 0.

A first start of the whole run failed to load every file, because the shared packages were not built yet in my copy. I stopped it, built them and began again. It is not counted.

Not checked:

- Replies after the seventh, one by one. All replies late together were tried.
- A change to the words of the other saved pictures (Today, Place, Takes and so on). Their pictures are unchanged and every line of them is still compared.
- The onboarding pictures with a late reply; only with React late.
- The seven tests the hand-over leaves alone. They were green in both whole runs.
- The page fix of number 2 on the Followers list.
- A phone, a browser, the phone app's database tests, other packages.

Verdict: may it land: no, not yet. Numbers 1 and 2 are one line in a test, one row and one sentence. Nothing else needs to change.

## Ready rows for docs/OPEN-ITEMS.md

Number 2 is needed for landing. The row for number 1 is only for the case that it lands without the repair.

| Source | File | Finding | Severity |
| --- | --- | --- | --- |
| pxsteady1 round 1, #2 | `.review/pxsteady1-r1.md`; apps/mobile/src/features/me/People.tsx:66 and :141 | Someone's profile, and the Followers list, offer "Follow back" for a person you already follow until the list of who you follow is in, and for good if that read is refused. Fix, tried on the profile: no button while `follows.lists.following` is loading or was refused, and say so when it was refused. | minor |
| pxsteady1 round 1, #1 | `.review/pxsteady1-r1.md`; `apps/mobile/src/features/plan/__tests__/premiumFeel.test.tsx`:254 | The winner test lets the success tap come up to 5 seconds late. Fix, tried: `await hookedUp()` and then ask for the tap. | test repair |
| pxsteady1 round 1, #3 | `.review/pxsteady1-r1.md`; `apps/mobile/src/shell/__tests__/listening.ts`:15, reads.ts:30 | `hookedUp` and `answered` rest on the order of turns, not on a condition. Say so there, and use `listening` for a press on one element. | low |
| pxsteady1 round 1, #4 | `.review/pxsteady1-r1.md`; `apps/mobile/src/features/night/__tests__/album.test.tsx`:213-214 | A comment that is not true and a wait that never waits. Take both out. | low |
| pxsteady1 round 1, #5 | `.review/pxsteady1-r1.md`; `apps/mobile/src/features/plan/__tests__/premiumFeel.test.tsx`:97, :109, :123 | An element with no press feedback passes, because an empty opacity reads as 0. Read empty as 1. Older than this work. | low |
