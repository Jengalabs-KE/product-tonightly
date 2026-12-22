# pfp1-rev: review of the phone component kit

Status: finished
Branch: `claude/pfp1-rev-1d5goq`
Run as: the model set in the brief, effort high. The model name is in the session's reply, not in a committed file, as in `pfp1.md`. No helpers were started.

## Result

Not ready to land. 1 blocker, 3 majors, 7 minors. The report is `.review/pfp1-r1.md`.

1. Blocker: a sheet that closes while a finger is on it stays on screen and freezes the app.
2. Major: a swiped vote is sent about 0.6 s late, and is lost or replaced if the person moves on first.
3. Major: a flick of 29 points votes without passing the line.
4. Major: a row swipe the phone cancels still runs the delete. No screen uses it yet.

## What changed

Only `.review/pfp1-r1.md` and this file. No code was changed.

## Tests run

On a local merge, not pushed: `origin/main` 71d9a0ed, then pfp2 0117ff8c, then pfp1 ac684e03.

```
packages/ui-native  Test Files  19 passed (19)   Tests  1320 passed (1320)
apps/mobile 1/2     Test Files  55 passed (55)   Tests  738 passed (738)
apps/mobile 2/2     Test Files  55 passed (55)   Tests  1016 passed | 2 skipped (1018)
```

Type check and lint clean for the kit and the phone app. Frozen install clean. Gallery, web bundle and Android JS bundle build. GitHub Actions: not run.

## Done when

- Independent review on a local merge, in the order asked: yes.
- Say if pfp2 has moved past a52cd059: yes, it has (0117ff8c). It still merges and passes. Two shared `Pressable`s are left to join (finding 6).
- Every point in the brief looked at: yes. What could not be checked is listed below.
- Kit and phone tests, type check, web and Android JS bundles: run, all pass.
- `.review/pfp1-r1.md` written with the report lines: yes.
- Report only, nothing fixed: yes. Fixes for findings 1 and 4 were tried in a throwaway copy and work.

## Known limits

- No real phone and no native build. The blocker was seen in Chromium. The library's Android and iOS code cancels a touch the same way, but it was not seen on a device.
- Not checked: haptics, smoothness, VoiceOver, TalkBack, the keyboard inside a sheet.
- The pfp2 work itself was not reviewed here (pfp2-rev does that).

## Left

- The builder fixes 1 to 4, then a short check round.
- Decided: a swipe votes only past the line, so finding 3 is to be fixed that way. The orchestrator adds it to `DECISIONS.md` if it should stand there.

## Founder said

Asked: "Should a quick flick count as a vote before the card passes the line?" The recommended answer was "Only past the line".

> do recommneded

Taken as: only past the line. It was not taken as a go-ahead to fix the code here, because the brief says report only.
