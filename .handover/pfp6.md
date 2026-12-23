# pfp6: premium feel group P6 (rows PF33 and PF34), phone night and party

Status: finished

Branch: `claude/product-tonightly-build-8gw562` (the branch assigned to this session). Started from `origin/main` 0f6436e4; `origin/main` f086470a (pf27) is merged in.
Run as: the model set in the brief (named in the session's reply, not in committed files), effort high. No helpers were started.

## What must land before this

pfp1 and pfp2, and both are **already on main** (946b033ac and 5bfee9510), so their older branches were not merged. Nothing else.
The new app build those two need is needed for this too. This adds no library and no build switch.

## Items

No item was on `main` already. Paths are under `apps/mobile/src/features/`.

| Item | Fix | Test |
|---|---|---|
| M3-15 press | The shared `Pressable` on the action tiles and morning-after stars (`night/ui/parts.tsx`), Square up rows (highlight, same size), party kind tiles, remove-question cross (`party/screens/NewParty.tsx`) and party rows. Haptics from `design/MOTION.md`: stars and kind tiles `selection`, remove `warning`, the rest quiet. Also the album's consent tick, which is not in the list but showed nothing either | `night/__tests__/screens.test.tsx` "M3-15" (3), `album.test.tsx` "consent tick", `party/__tests__/screens.test.tsx` "M3-15" (2) |
| M6-07 party title | The title carries one shared tag on the row and the page (`party/ui/shared.tsx`), with the shared photo's rules: not under Reduce Motion, not on web. The tapped row's title and day draw on the page at once | `party/__tests__/sharedTitle.test.tsx` (4), `screens.test.tsx` "M6-07 and M9-05" (2) |
| M8-05 marks | "We're here" ticks at once with a `success` haptic and adds "You" to "Here now"; if the server says no it is taken back with an `error` haptic. "Your crew can see it" shows only once the server has it. "Ask the crew" and "I'm home" say "Sending to your crew…" until the server answers, and play `success` only then | `night/__tests__/screens.test.tsx` "M8-05" (5) |
| M9-05 loading | Spinners replaced by loading shapes (`night/ui/skeletons.tsx`, and in the two party screens) on night, home safe, Square up, album, party list and party page. Home safe draws nothing below the header until the phone has read its settings. Album photos use the kit's `Photo`, which fades them in. The content fades in over each shape (`Appear`) | same file "M9-05" (4), `album.test.tsx` "holds the photos' place", `party/__tests__/screens.test.tsx` |

Where I differ from the list: M8-05 names "Ask the crew" among the marks to tick at once. It sends notifications to friends, so it follows the home safe rule instead (it says "Sending"), so nobody thinks friends were asked when they were not.

Reduce Motion: the press keeps its dim and drops its scale, the title does not move, and the fade is 150 ms with no rise. All of this comes from the kit.

## Tests run

Only `src/features/night` and `src/features/party`, after the last merge of main:

```
 Test Files  13 passed (13)
      Tests  212 passed (212)
```

- Type check (`pnpm typecheck` in `apps/mobile`, after building its workspace packages): clean.
- ESLint on the two folders: clean.
- The full suite was not run.

## Done when, line by line

- Each item listed with its fix and its test: the table above.
- Type check clean: yes.
- What needs a real phone is listed, not claimed: below.

## Needs a real phone (none of this was tried on a phone, a simulator or a browser)

1. The party title moving from row to page and back, on iPhone and Android, with a long title. If it looks broken on Android, `SHARED_PHOTO.android = false` in `src/ui/sharedPhoto.tsx` turns this off along with the photo move.
2. That the press is felt within 100 ms, and that the haptics are light and in the right place.
3. Loading shapes: their sizes are my estimates from the styles. Check that nothing visibly jumps, most of all Home safe (it was 0.337) and Square up, which can turn into one of three layouts.
4. Album photos: that they are square in two columns and fade in.
5. Reduce Motion: the phone's setting and the app's switch, on the five screens.

## Shared lines and what I worked round (files of other groups, none edited)

- P5, `plan/ui/parts.tsx`: `PlanHeader` takes its title as a string, so a title that moves needs a copy, `PartyHeader` in `party/ui/shared.tsx`. If P5 lets `title` be a node, the copy can go. M6-06 (plan row to plan) can follow the same pattern.
- P2, `src/ui/sharedPhoto.tsx`: `sharedPhotoOn` is imported for the title move. `SharedPhoto` itself has no party kind.
- P5, `plan/ui/NotifyAsk.tsx`: it reads the notification permission after it draws, so the home safe check block can still grow by that line.

## Known limits

- Home safe: the "Did you get home?" card that a friend's ask brings up arrives with the server's answer, so it can still push the page down.
- The tapped party row is kept in memory only. A party opened from a link shows "Party" until it loads.
- `STATUS.md` is not changed: the brief keeps this session to its own files. A line for whoever lands it: "pfp6 (phone night and party: press, loading shapes, We're here ticks at once, home safe says Sending, party title move). Needs a phone check."
- The assigned branch name starts with the AI vendor's name, which `CLAUDE.md` forbids for branch names. I used it because the brief says to push only there. No commit message or committed text names one; the orchestrator may want to land it under another name.

## Left to do

A review, then landing. The phone checks above belong to the real-phone half of PF32.
