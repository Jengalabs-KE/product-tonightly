# pfp7: premium feel, group P7 (rows PF33 and PF34)

Status: finished

Ran as: the model set in the brief (named in the session's reply, not in committed files), effort high. No helper sessions.

Branch: the one assigned to this session, started from origin/main at 27ffd33b4. Main had not moved at the last fetch, so there was nothing new to merge in. The assigned name starts with the AI vendor's name, which the repo rules forbid for branch names. I used it because the brief says to push only there. The orchestrator may want to land it under another name.

Nothing has to land before this. No kit file changed.

## What changed, item by item

None of the nine items was already on main. Files are under `apps/mobile/src/features/`. New tests are in `me/__tests__/premiumFeel.test.tsx` (the table names them).

| Item | Fix | Tests |
|---|---|---|
| M3-07 the screens' own kit | The buttons, chips, switches and rows in `me/kit.tsx` and `me/ui.tsx` now use the app kit's press. A filled button taps light, a delete warns, a chosen segment or chip ticks, a plain row is silent. The switch thumb springs. | "a plain row is silent, a filled button taps light, a chip ticks and a delete warns" |
| M3-16 press feedback | Author names, Take cards, visit and activity rows, the profile card and Plus choices answer the press. Stars, dots and Plus choices tick. | "Plus choices and the composer's dots tick"; the star slide test |
| M5-08 long lists | Activity, Seen, the Takes feed, a place's Takes, your Takes and saved places are the kit's recycling list. The next page loads near the end. "Show more" stays. A refresh reads as far as you had read. | "a place's Takes and Activity are the kit's list"; "a refresh reads as far as was read before, and a page never repeats a row" |
| M6-08 pushed pages | Your Takes, Want to go and Lists open as their own pages (`/seen?view=mine&list=…`). Me stays as it was underneath. | "a Me row pushes, Me stays as it was underneath, and Back pops"; the older Me tests moved to this flow |
| M6-09 shared pictures | A face grows from a people row or a Seen row into the profile. A Take's first photo grows into the Take page. Both pages draw the tapped name, face or card before the server answers. | "the profile draws the tapped name and face before the server answers" |
| M7-05 swipes | Swipe an unread Activity row to mark it read. Swipe a saved row to remove it. A finger can slide across the stars; an up or down drag still scrolls. | "an unread Activity row has a Read swipe action"; "a saved row has a Remove swipe action…"; "a finger slides across the stars…"; "works out the star under a point" |
| M8-06 change first, then send | Reactions, comment votes, follows, unsave, mark read, mark all read, notification switches, privacy choices and the under-18 switch change at once, and go back with a plain line if refused. One save never locks the other switches. Saves of one thing go in order, so an older answer does not replace a newer one. A consent turned off shows "Saving…" until the server has it. Turning a consent on still waits for the server. | Reaction refused; Follow back refused; Find friends refused; one notification switch; consent off; mark all read |
| M9-06 keep what is on screen | A reload keeps the old rows. A page you come back to draws its last answer at once while it reads again. Each answer is kept under its own key, and all of it is thrown away on sign-out, on a new account, after a block or an unfollow, and when the server says 403 or 404. A refresh that fails says the rows are from before. | "a page shown again draws its last answer at once" |
| M9-07 loading | Rows, a form or a Take shape in place of the spinner. Takes photos use the kit's photo, so they fade in. | "shows row shapes with a spoken label, not a bare spinner" |

Two places named under M9-07 are unchanged on purpose: the "Did you go?" card shows nothing while it loads, and the Data page has no loader.

Item from other tasks: `activity/kinds.ts` is untouched (pf27 owns it). No save heart or label on Me was changed (pfsave owns them); no item here needed one.

## Small visible changes to know about

- Your Takes, Want to go and Lists have a back button and no tab bar.
- A saved row's "Remove" is a swipe action. A full swipe does not remove by itself.
- Error lines on Notifications and Privacy sit at the bottom of the screen.
- Activity is one flat list, so "Needs you" and "Earlier" are headings, not boxes. One test in `activity/__tests__/pb7.test.tsx` now checks the order of rows instead of which box holds them.

## Shared lines, for joining with other work

Outside the group's folders, one file, a test: `apps/mobile/src/shell/__tests__/onePersonStores.test.ts`, four lines added to the list of things kept in memory (`me/data/client.ts: FORGETS`, `me/data/memory.ts: loads`, `me/data/tapped.ts: people`, `me/data/tapped.ts: takes`).

### The blocking branch (origin/claude/pxblock-build-2rumny, at 9fced21b5)

I did not merge it. A read-only preview (`git merge-tree`) shows one conflict and one leftover:

1. **Conflict, `takes/TakeView.tsx`**, just before the loading line. Keep both, in this order:

       if (blockedOn === takeId) return <Screen testID="take-blocked">…</Screen>;   // theirs
       if (take.loading) return <TakeComing takeId={takeId} />;                     // mine

2. **`me/People.tsx` joins by itself but leaves an unused line.** Delete `const [busy, setBusy] = useState(false);` in `UserProfile`. Their change removes its last user, so lint would fail.

The joined tree was not built or tested. Run `vitest run src/features/me src/features/takes src/features/settings`, the type check and lint after joining. Their block goes through `useB17`, which clears the kept answers, so nothing of a blocked person is drawn again from memory.

### My lines in the files that branch also changes

Line numbers are on this branch. `git diff origin/main -- <file>` shows each one.

- `me/People.tsx`: header note (4-5); imports (12, 19-21); `remember` on the profile and their Takes (36-37); the follow send and what is shown while it is on the way (46-48, 50, 53); `toggleFollow` rewritten (56-67); profile wait, shared face, follow button and Takes error (93, 96, 99, 112); Block row warns (126); new `PersonComing` (140-152); `PeopleList` follow back, rows and faces (160, 163-171, 176, 182-184); Crews `remember` and error (199, 206). Their `block()` and block sheet lines are untouched.
- `settings/Privacy.tsx`: two imports (10-11); `PrivacyPatch` and `PrivacyPage` saves, bottom error line, chips and switch (42-116 in parts); `PermissionsPage` turn-off (108-124) and its row (163-164). `BlockedPage` is untouched.
- `takes/TakeView.tsx`: header note (5-6); imports (12, 17-23); `remember` on three reads (37, 47-48); reactions and votes (74-124); two comment counts (95, 125); the loading line (158); comment row (166-181); Take block props (211-217); comment loading and stale notice (238, 240); Delete row warns (259); new `TakeComing` at the end (281-296).
- `me/data/`: `client.ts` (a block, unblock or delete clears kept answers), `load.ts`, `say.ts` (`notSaved`), `social.ts`; new `memory.ts`, `pages.ts`, `reactions.ts`, `sends.ts`, `tapped.ts`. That branch changes none of these files today.
- `takes/Report.tsx`: I did not change it.
- Tests: I changed `me/__tests__/screens.test.tsx` (the list-page tests), `pb6.test.tsx`, `harness.tsx` (a way to hold one call) and added `meStack.tsx`. I did not change `b17Fake.ts`.

Line for STATUS.md (not a file of this group): "pfp7: premium feel for Me, Seen, Takes, Activity, Settings and Plus (PF33, PF34) built; needs a phone check."

## Tests run

Stored screen snapshots were refreshed for Me, Seen, place Takes, Takes feed, Activity and the Plus plan row, because the lists and presses changed. No test was weakened or skipped.

Before any change, the group's own tests passed (21 files, 347 tests; the packages had to be built first).

The whole phone app run, `vitest run` in four parts (`--shard=1/4` to `4/4`), at the end, on the code of commit b416bad20:

    Part 1   Test Files  46 passed (46)    Tests  623 passed (623)
    Part 2   Test Files  46 passed (46)    Tests  651 passed (651)
    Part 3   Test Files  46 passed (46)    Tests  799 passed (799)
    Part 4   Test Files  45 passed (45)    Tests  745 passed | 2 skipped (747)

That is 183 files, 2818 tests passed, 2 skipped, none failed. The skips are in files this work did not change.

Main was fetched again after the run and had not moved (27ffd33b4), so there was nothing to merge and no second run.

Type check (`tsc` with `tsconfig.json` and `tsconfig.node.json`) and lint on the changed folders and the one shared test: clean. GitHub Actions were not run.

## Done when

- Each item is listed with its fix and its test: yes, the table above.
- The type check is clean: yes.
- What needs a real phone is listed, not claimed: yes, below.

## Needs a real phone (not checked)

Nothing was looked at on a phone, a simulator or a browser. Tests run in jsdom, which lays nothing out.

- How each press and haptic feels.
- The swipe actions, and that they do not fight with scrolling or the back swipe.
- Sliding across the stars, and scrolling up or down when the drag starts on them.
- The face and the photo moving from row or card to page.
- Scrolling and recycling in long lists, and keeping your place when you go back.
- Reduce Motion on the device.
- Whether each loading shape is the size of what lands.

## Known limits

- If a change is refused after you have left the page, nothing tells you. The next read shows the true state.
- These still wait for the server: blocked list, sessions, food needs, sending or deleting a comment, an appeal, and turning a consent on.
- The shared pictures use the kit's existing tag kind with a `person-` or `take-` prefix, because a new kind needs a kit change.
- The group membership of an activity row is no longer a box a screen reader can walk; the headings mark the two groups.

## What is left

- Join with the blocking branch (above).
- The phone check.
