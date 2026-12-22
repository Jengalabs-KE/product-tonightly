# pfp2 review, round 1

Round: 1
Branch: the build branch at `0117ff8c`, merged locally onto `origin/main` at `71d9a0ed`. No conflicts. Not pushed.
Findings: 2
Blockers: 0
Majors: 0

## Findings

1. **Minor. The new shared `Pressable` wipes out an `opacity` or `transform` that the caller sets.**
   - Where: `apps/mobile/src/ui/press.tsx:29-32` and `:41`. The press style comes last and always sets both.
   - How to trigger: `<Pressable style={{ opacity: 0.5 }}>`. In the browser build it draws at opacity 1. Disabled ones are fine, because the press style is left off.
   - Nothing on the branch does this today. It matters because the hand-over tells groups P3 to P8 to switch to this part, and a faded or turned card would change its look with no error.
   - Smallest fix: say so beside "its `style` cannot be a function" in the file and the hand-over, or put the caller's style on an inner view.

2. **Minor. The Android app gains the VIBRATE permission.** It comes from `expo-haptics`' own manifest. Android gives it without asking the person. The hand-over does not mention it.
   - Smallest fix: name it in the store notes, or add it to `blockedPermissions` in `apps/mobile/app.json` if a phone check shows the touch feedback works without it. I did not test that.

## App build checks

- **Versions:** all six new libraries match Expo 58's own list (`expo/bundledNativeModules.json`). Reanimated 4.7.1's table allows React Native 0.88 and Worklets 0.13.
- **Lock file:** a frozen install is clean. Only the expected packages are new. Gesture Handler, Reanimated and Worklets move down from versions that came in through other packages, so there is one of each. The other changed lines are the same versions with longer peer lists.
- **Worklets set-up:** the repo has no Babel file, so I checked the output. The Android bundle has 631 compiled worklets, the app's own press among them. A missing transform would have crashed the app on start.
- **Shared photo switch:** the key is in `apps/mobile/package.json`, where Reanimated's iOS and Android build scripts read it. It does not clash with the flags those scripts refuse.
- **Config plugins:** none added.
- **Exports:** web and Android JavaScript both export without an account.
- **Licences:** all six are MIT.

## Tried in the browser build, and fine

With and without the browser's Reduce Motion setting:

- **Press:** 0.97 and 0.85, or the dim alone under Reduce Motion. A disabled one does not move or fire. Every tap counts, so a fast double tap counts twice.
- **A button that turns busy after a tap:** goes to 0.4 and comes back to 1. It does not stick.
- **Switch and segments:** states are right after a tap, and the switch thumb ends in the right place.
- **`Screen` with a list:** 47 of 1,000 rows drawn, the title bar appears on scroll, the content above the rows shows.
- **Offline strip:** opens, closes and is gone after. Going offline again while it closes brings it back whole. It pushes the page down, so it does not cover Back. It is hidden from screen readers while closing.
- **Looks:** not found and Settings in dark, the strip in light. Nothing broken.

Checked by the branch's tests and by reading only: the after-save tray's way out, the app's own Reduce Motion switch, the crash page.

Not tried: a native build, a phone, haptics by touch, the shared-photo move, pull to refresh, and the keyboard over a list. The first native build is the real proof that the app starts.

## Tests

Tests: pass

```
apps/mobile         Test Files 110 passed (110)  Tests 1753 passed | 3 skipped (1756)  typecheck 0  lint 0
packages/ui-native  Test Files 16 passed (16)    Tests 1276 passed (1276)              typecheck 0
```

The hand-over says 2 skipped; I saw 3. I did not look into which one. The three tests it calls unsteady did not fail here.

Verdict: clean, ready to hand on. Both minors can go to the open items. Make a new app build soon after landing, before the ten groups build far on it.
