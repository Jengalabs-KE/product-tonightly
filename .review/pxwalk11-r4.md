# Home safe on the phone: check round 4, of pxwalk11-fix3 and its join with pxU2

Reviewed commit: `5b27396cf`, against `ea25ada4a` and `b3304e3ec`. The second is pxU2's checked commit and is also `origin/main` today, so those two comparisons are one.
Blockers: 0
Majors: 1, new with this change (finding 1)
Minors: 4 (findings 2 to 5)
Tests: pass
Verdict: may it land: **no**, not as it stands. **Yes** once finding 1 is mended: one line, tried here, tests green.

In plain words: findings 1, 3 and 4 of round 3 are closed by their own triggers. Nothing of pxU2 is lost, and no way to help stands lower. In 600 random orders "I'm home" went out once each time, and a phone that answers kept every promise. But this change opens one new way in which a promised alert does not come.

The checker did not write the code. Made-up data only.

## 1. Findings 1, 3 and 4 of round 3

The real page with the app's own phone code, on a made-up notification centre. The check is set for 10pm.

| # | Case | Now |
| --- | --- | --- |
| 1 | The last alert has come; notifications taken back; another time the phone will not set | right, all three |
| 1, near | Allowed, but the phone fails to set another time; no answer on another time; switched off and on again; turned on after the first check; after an early "Not yet" | right, all five |
| 3 | Turned on with no ask left; refused, then allowed in the settings | right, both |
| 3, near | Refused, then allowed by a tap on the chosen time; refused, and the last ask goes by | right, both |
| 3, near | Allowed, but the phone fails to set the alert, or takes longer than 5 seconds | the card says "hasn't allowed notifications": finding 2 |
| 4 | A phone that did not take the alerts away: the page opens again, the app comes back to it, the app starts. Each after "I'm home" and after switching off | gone, all six. "I'm home" was sent once |
| 4, near | The same, and only the night page is opened | the alerts stay until Home safe or the app is opened. The hand-over says so |

## 2. Random orders

600 orders of two to five steps, 5,245 looks at the words and the alerts. "I'm home" was tapped in 337. The steps: "Not yet", "I'm home" once and twice, another time, the chosen time, the switch once and twice, "Turn on", two different taps in one go, closing and opening, coming back, a new start, notifications taken back and allowed, "I'm home safe" on the night page, the network going and coming, slow storage.

| | A phone that answers: quick, slow, very slow, mixed (525) | A phone that is or falls silent (75) |
| --- | --- | --- |
| "I'm home" lost, or sent twice | 0 | 0 |
| A time or the card promises an alert that will not come | 0 | 1 order: finding 3 |
| The card says "not allowed" when allowed | 0 | 0 |
| An alert left behind | 0 | 8 orders, while the phone is silent. Gone when it answers and the page or the app opens |

With a silent phone the page sometimes says "on this page only" while an older alert is still there. That promises too little, not too much.

The same driver on `ea25ada4a` found round 3's faults again in 40 orders, so it does see them.

Storage that refuses was tried by hand, apart from the 600 orders. That is where finding 1 comes from.

## Findings

1. **[major, new] Home safe: in one rare state of the phone, an alert that the page promises does not come.** Not so on `ea25ada4a`, nor on `main`. This is an open safety fault in a public repository, so the steps are not written here; the orchestrator has them in the chat. Smallest fix: one line in one file. **Tried**: the promise goes together with the alert, `homeSafeOrders` 27 passed, night screens 166 passed. It is not in the branch.
2. **[minor, old] The card can still say "Your phone hasn't allowed notifications yet" when it has.** `apps/mobile/src/features/plan/ui/NotifyAsk.tsx:89`.
   - Trigger: the phone allows them, but fails to set the alert, or takes longer than 5 seconds. In the slow case the words go when it has answered.
   - By the letter this is a sentence that is not so. It is graded minor, as in round 3: nobody misses an alert by it, and the page's own notice beside it is right.
   - The hand-over's line "only while the phone has refused them" is too wide for the same reason. Its known limits name the late phone, not the one that fails.
   - Smallest fix, not tried: words that fit both, such as "Saved. Your phone didn't set the alert. Check notifications for Plansy in its settings."
   - `main` too: yes, and more often. There it comes after every "Turn on" in a build with no address for plan updates.
3. **[minor, from an earlier round of pxwalk11] "Setting the alert on your phone…" can stay until the ask has gone by.** `apps/mobile/src/features/night/data/useHomeSafe.ts:79`.
   - It needs three things at once: a silent phone, slow storage, and the page closed and opened again within half a second of a tap on the chosen time. Then the answer goes to the page that was closed.
   - The README says that the page tells after 5 seconds. In this case it does not. The words never say that the alert is set.
   - Smallest fix, not tried: a page that is closed gives no more changes to the phone.
   - `main` too: no, it has no such words. `ea25ada4a` too: yes.
4. **[minor, new by the join] `STATUS.md` has the section "a filtered search is whole, also in a big city (pxsearch1)" twice.** `main` has it once. Fix: take the second one out.
5. **[minor, words only] One sentence in the hand-over is not so:** "no promised alert is removed". See finding 1.

Also on `main`, in a place this change does not touch, so a row and not a finding: **Home safe, major**. The steps are in the chat.

## 3. The join with pxU2

`b3304e3ec` is whole inside the branch. Sixteen files of `main` changed, each was read, and no test line of pxU2 was taken out. Two test lines differ: an import that gained a name, and the words "We'll ask again at" with a time in place of "in 30 minutes".

Places, both versions in a browser, at 320, 393 and 430, normal and double letters: 41 states of Home safe and the night page (before, during, each ask, after; check off and on; with and without a contact; after "Not yet"; told; Plansy out of reach).

```
246 pages for each version
ways to help: 2220 positions, 0 lower, 0 higher, 0 missing
```

Counted as ways to help: 999, 112, the trusted contact, the rides, "I'm home", "Not yet", the way to Home safe, Directions, Ride, Call, "Share my trip".

Lower, but not a way to help:
- the later times and the plan updates card, 16 to 462;
- the switch after "Not yet", 16 to 36, in some widths and only when the phone has not set the alerts;
- "Try again" on Home safe when Plansy can't be reached, 22 to 224, because the words above it are longer.

Double letters were made by doubling the letters in the browser, not by a phone's own setting.

## 4. Sentences

`STATUS.md`, the README of the night, the hand-over and the words on both pages were read against what was measured. Not so, or too wide: findings 2, 3 and 5. The hand-over's count of tests (97 files, 2088 passed) came out the same here.

## 5. New tests without their change

| Taken out | Result |
| --- | --- |
| The card's change, the line at the app's start | 7 failed: the five of the card, the app's start, the 42 orders |
| The words when Plansy can't be reached | 2 failed, 1 older test passed |
| Taking away when the page opens or the app comes back | 2 failed |
| Taking away when the app starts | 3 failed |
| A check that can't be read is left alone | 1 failed |

Each new test of this change is red without it.

## Tests

On `5b27396cf`. None was skipped by this check.

```
night, plan, activity, shell
 Test Files  78 passed (78)
      Tests  1831 passed | 2 skipped (1833)
first visit and sign-up, in three parts
 Test Files  5 passed (5)    Tests  56 passed (56)
 Test Files  5 passed (5)    Tests  48 passed (48)
 Test Files  9 passed (9)    Tests  153 passed (153)
the checker's 600 orders, in four parts of 150
 1325 + 1306 + 1327 + 1287 looks
```

Types of the phone app: no error. Lint of night, the plan cards, activity and the shell: no error, run with the tried line in place.

One part of the sign-up tests was first cut off by this check's own time limit. It was run again in two smaller parts, which are the first two above. No test runs any more.

## Not checked

- A real phone: its lock screen, how long it takes, its own large letters, a screen reader.
- The author's own 600 orders were not run again. The default 42 were.
- Dark colours. Other widths.
- The rest of pxU2, which has its own check. Other packages, database tests, GitHub Actions.
- The fixes of findings 2 and 3.

## Rows for docs/OPEN-ITEMS.md

If finding 1 is mended before landing, leave out its row.

```
| pxwalk11 round 4, #1 | `.review/pxwalk11-r4.md`; Home safe on the phone | An open fault on this page. The steps are with the orchestrator. Fix tried, one line. | major |
| pxwalk11 round 4, main too | `.review/pxwalk11-r4.md`; Home safe on the phone | An older fault on this page, on main as well. The steps are with the orchestrator. | major |
| pxwalk11 round 4, #2 (main too) | `.review/pxwalk11-r4.md`; apps/mobile/src/features/plan/ui/NotifyAsk.tsx:89 | Home safe: the card can say that the phone hasn't allowed notifications when it has, if the phone fails to set the alert or is slow. Fix, not tried: words that fit both. | minor |
| pxwalk11 round 4, #3 | `.review/pxwalk11-r4.md`; apps/mobile/src/features/night/data/useHomeSafe.ts:79 | Home safe: "Setting the alert on your phone…" can stay when the phone is silent and the page is closed and opened again at once. Fix, not tried: a closed page gives no more changes to the phone. | minor |
```
