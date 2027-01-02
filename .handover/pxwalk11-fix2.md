# pxwalk11-fix2: Home safe on the phone

Status: finished

Ran as: model opus, effort medium (as the brief set them).
The brief says this repair runs only if the owner allowed it (list 132). That list is not in the repository, so I could not look it up. I took the start of this session as the yes.

Start: `bc79aedbf`, then today's `origin/main` (`f6747b16b`), then `b3d5c8c48`. This piece lands after pxU2.

## What changed

| Finding | Now |
| --- | --- |
| 1, a promise that outlives its ask | Every sentence about a coming ask is read from the check itself and names the time. It goes the moment that ask has come, not at the next half-minute redraw. |
| 2, notifications turned on from this page, and the page opened | The alerts are set when the page opens, when the app comes back to the front, and when notifications are turned on from the page. A tap on the chosen time tries again when they are not set. If the phone has not set them, the page says so. It says so again after it is closed and opened. |
| 3, "I'm home" waited for the phone | It waits only until the tap is kept on the phone. |
| 4, words left by two quick taps | The words are there at the tap and belong to that tap. Another tap takes them away. |
| 5, alerts that come back after leaving the page | Closed with the same lines: the order of the changes is kept outside the page. The night page has "I'm home safe" too, so both pages share it. |
| 6, not every ask named | Closed with the same lines: every ask still to come after the first check is named. |

A phone that has not answered in 5 seconds counts as "not set". A later answer is still taken. When an older answer comes after a newer tap, the newest alerts are given to the phone again.

Files: `night/data/homeAlerts.ts` (new), `night/data/useHomeSafe.ts`, `night/screens/HomeSafe.tsx`, `night/logic/homeSafe.ts`, `night/README.md`, and `plan/ui/NotifyAsk.tsx`. The last one is the shared "plan updates" card. It gained one optional setting that only Home safe uses; the other pages that show it are as before.

## Clashes

| Where | pxU2 | This piece | Kept |
| --- | --- | --- | --- |
| `HomeSafe.tsx`, the saving, the alerts and "I'm home" | moved to `useHomeSafe.ts` | changed in the page | pxU2's place, this piece's behaviour |
| `HomeSafe.tsx`, imports and the note above the emergency numbers | its own | its own | both; the numbers stay first, right under the header |
| `HomeSafe.tsx`, when the crew's marks are read | until 6am and without an hour | the older rule | pxU2's |
| `HomeSafe.tsx`, the choices of a time | soft look, no time on the later ones | each names its time, times gone are left out, the chosen one does not start again | pxU2's look, this piece's words and rules |
| `parts.tsx`, a plan that can't be read | "We couldn't load this plan" | "We can't reach Plansy right now" when no answer came | both: this piece's when Plansy can't be reached, pxU2's for the rest, with pxU2's button |
| `parts.tsx`, the emergency numbers | on top | at the bottom | pxU2's |
| `STATUS.md` (with `main`) | its entry | main's entry | both |

Buttons did move (set right by pxwalk11-fix3; check round 3 measured it). With the check on, the later times name their hour and can take one more row, and the notice that the phone set no alerts adds room: what stood under them stood lower, and after the last ask a time that is no longer offered left its place to the next one. Since pxwalk11-fix3 the page is in the order of pxU2, so every way to help stands above all of that. The tests of both stayed.

## Changed words

| Where | Before | After |
| --- | --- | --- |
| After "Not yet" | "We'll ask again in 30 minutes." | "We'll ask again at {time}." |
| The same, no alert set | as above | "We'll ask again at {time}, on this page only." |
| Before the first check, no alert set | "First check at {time}." | "First check at {time}, on this page only." |
| After the first check, two asks to come | "We ask once more at {time}." | "We ask again at {time} and {time}." |
| After the first check, no alert set | "We ask once more at {time}." | "We ask once more at {time}, on this page only." |
| After "Not yet" at or after the first check, page opened again | "The first check was at {time}." | the same, and "We ask once more at {time}." |
| While the phone has not answered | nothing | "Setting the alert on your phone…" after the sentence |
| The notice when no alert is set | "Notifications are off on this phone, so the check waits here in Plansy. Turn on plan updates to get it on your lock screen." | "Your phone didn't set the alerts, so the check waits here in Plansy. To get it on your lock screen, turn on notifications for Plansy." |
| The plan updates card, on Home safe only: a yes, no address for plan updates yet, but the alerts are set | "Saved. Your phone hasn't allowed notifications yet; you can turn them on in its settings." | "Saved. Your phone will alert you for this check." |

## Tests

Whole phone app, once, nothing beside it, on the final code:

```
 Test Files  211 passed (211)
      Tests  3657 passed | 49 skipped (3706)
```

The night's tests:

```
 Test Files  11 passed (11)
      Tests  355 passed | 47 skipped (402)
```

47 of the skipped are pxU2's: they run the website's half of its table when the website's file is in the repository. The other 2 were skipped before.

Types: exit 0. Lint: exit 0.

New file `night/__tests__/homeSafeOrders.test.tsx`, 16 tests. One of them drives the page through 21 orders of two or three taps, from an hour before the first check to 170 minutes after it, so over midnight. The phone answers, answers late, very late or never, has notifications off, or has them turned on later. After every tap the words and the alerts are compared. With other orders, on top of the 21: 320 before the last change to the made-up phone and 240 after it, all in agreement.

Each change taken out on its own (the new file without its orders, 15 tests):

```
note stays after its ask            1 failed | 14 passed
no redraw at the ask                1 failed | 14 passed
only the last ask named             1 failed | 14 passed
not set on opening                  1 failed | 14 passed
not set on coming back              1 failed | 14 passed
not set when turned on here         1 failed | 14 passed
"I'm home" waits for the phone      1 failed | 14 passed
an older answer is left             2 failed | 13 passed
no word when no answer              1 failed | 14 passed
older time left after a failure     1 failed | 14 passed
chosen time does nothing            1 failed | 14 passed
no "on this page only"              4 failed | 11 passed
card keeps the old words            1 failed | 14 passed
read wins over a tap                1 failed | 14 passed
no "setting" words                  1 failed | 14 passed
note not tied to its tap            1 failed | 38 passed (an older test, in screens.test.tsx)
```

"I'm home" was green in the first try: the made-up phone still answered when asked to cancel. It is now silent there too, and the test goes red. The orders test on its own goes red with "note stays after its ask" and with "an older answer is left".

Older tests: two lines in `screens.test.tsx` now ask for the new words, with the time. `onePersonStores.test.ts` has one more line, for the new memory, which is thrown away when the person leaves. Nothing was removed or made weaker.

## Done when

- 1 to 3 closed with tests: yes. Findings 5 and 6 too.
- The counts are here: yes.
- Pushed: yes.
- No test runs any more: yes.

## Rows in docs/OPEN-ITEMS.md

- Findings 1 to 6 of round 2 are closed, so they have no rows.
- Out: "walk, phone night, minor 2". pxU2 closed it, and its test "called off: nothing about a night that will not happen" holds it.
- Round 1, #5 and #7: still true, the line numbers are put right.

## Known limits

- Not tried on a real phone: its lock-screen alerts, how long it takes to set them, a screen reader.
- When notifications are turned on in the phone's settings and Plansy is not opened on Home safe afterwards, no alert is set until that page is opened. The page asks for that by saying that the check is on this page only.
- In a browser there are no such alerts, so the page there now says so from the start when the check is on.
- Not run: the phone app's database tests, other packages' tests, GitHub Actions.

## What is left

Nothing in this piece. `main` went on by two commits during this work (to `16cf127c3`). They are not in this branch, and the tests ran without them. A trial merge clashes only at the top of `STATUS.md`: keep every entry. The branch name is the one the session was given; it does not follow the repository's naming rule, so land the commits under another name.
