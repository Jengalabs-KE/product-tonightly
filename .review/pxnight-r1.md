Round: 1
Findings: 10
Blockers: 0
Majors: 3 (none from this branch; all 3 are already on main)
Minors: 7 (5 from this branch, 2 already on main)
Tests: pass
Verdict: this branch is ready to land. It adds no blocker and no major, and it makes the night screens safer than main. Majors 1 to 3 need their own work soon, because they are about safety messages and what stays on a shared phone.

Paths are under `apps/mobile/src/` unless they start elsewhere.

## Majors, already on main

1. [major, on main, not from this branch] `shell/prefs.ts:42`, `shell/Shell.tsx:46`. Signing out does not clear the night from the phone. `forgetNightData` is written and has its own test, but nothing in the app calls it. After a real sign-out in a test, the trusted contact's name and number, the saved night card and the home safe settings were all still stored, and no "Home safe?" alert was cancelled. So an alert set by one person can appear for the next person on that phone. The app's screens do not show the stored items to another account, because each is kept under its owner's id. Queued votes have the same gap (`forgetPlanData`). Smallest fix: call `forgetNightData` and `forgetPlanData` from `forgetAccount`, and test it through the app's own sign-out. Settle finding 9 in the same change.

2. [major, on main, not from this branch] `features/night/data/homeSafeTell.ts:88`, `features/night/screens/HomeSafe.tsx`. "I'm home" can hang with no way to send it again. The branch gives "We're here" a 30 second limit, but "I'm home", the message that matters more, has none, and the hand-over does not say so. In a test where the call never answered, the screen still said "Sending to your crew…" after 10 minutes, with no button. After leaving and coming back it said "We'll keep trying" and offered "Try again now", but the tap sent nothing: every new try waits on the stuck one, and so do the automatic retries. On Android the app's calls have no time limit of their own. The crew is never told it was sent, so nothing false is claimed. Smallest fix: the same 30 second limit in `tellCrewOutcome`, ending as "waiting" and letting go of the stuck call, so the button and the retries send a new one. The server already keeps only the first tap.

3. [major, rare, on main, not from this branch] `shell/api.ts:38-46`. A message from one person can be sent as another. When a call is refused because its sign-in has ended, the app tries once more with whoever is signed in now. It checks that someone is signed in, not that it is the same person. In a test, a slow "I'm home safe" from the first account went out again as the second account, and the first account's phone recorded "told". If both are on that plan, the crew would see the wrong person as home safe. It needs a call that is still waiting while one person signs out and another signs in. "We're here" and every other call use the same code. Smallest fix: remember the account when the call starts, and do not try again if it has changed.

## Minors from this branch

4. [minor] `features/night/data/useNightMarks.ts:79-86, 127-131`. An old "We're here" answer can replace newer news. In a test, the tap got no answer for 30 seconds, the screen was opened again and showed "Home safe: Wanjiru", and then the old answer arrived: that line vanished and "Ask the crew" counted 2 friends instead of 1. Nothing reads the night again while the screen stays open, so it stays wrong until the person comes back to it. On main the line stays. The same could hide a friend's "Home safe?" ask on the Home safe screen (read from the code, not tried). Smallest fix: when a newer read has already been shown, read the night again instead of showing the old answer.

5. [minor] `features/night/data/useNightMarks.ts:132-135`, `features/night/screens/Night.tsx:326`. The screen can say both things at once. When the first try is answered late and the second try then fails, it shows "You're here. Your crew can see it." and, below it, "didn't reach Plansy, so your crew can't see it." The first is true. Smallest fix: show the failure only while the mark is not saved.

6. [minor] `features/night/screens/Night.tsx:326`. A failed "We're here" is now remembered while the app runs, so the next day the night screen still says "Check your connection and try again", with no button to try with. It cannot be cleared except by closing the app. Smallest fix: show the line only while the button can show.

7. [minor] `features/night/data/useNightMarks.ts:48, 61`. What was sent, with friends' ids and times, stays in memory after sign-out. Another account does not see it (tried). The same account sees its old failure again after signing back in. The hand-over says this openly. Smallest fix: call `forgetNightSends()` at sign-out, with finding 1, and ignore answers that arrive after it.

8. [minor, needs a phone to judge] `features/night/screens/HomeSafe.tsx`, `features/night/ui/parts.tsx`. The emergency numbers are drawn once under the loading shape and again under the content, usually lower down because the content is longer (read from the code). The builder's own test has to tap "Call 999" until it is heard. A press at the moment the plan arrives can be lost, or land on what has taken its place. Still much better than main, where the numbers were not there at all. Smallest fix: keep the block in one fixed place, above the part that loads.

## Minors already on main

9. [minor now, major once finding 1 is fixed as written] `features/settings/Home.tsx:26`. Signing out with an unsent "I'm home" says nothing (read from the code). Today the message stays on the phone, and goes only if the same person signs in again and opens a night screen. When sign-out starts clearing the night, it would be deleted unsent, with no word to the person. Smallest fix: before clearing, try once more within a few seconds, and if it does not go, say "Your crew hasn't been told you're home" with the choice to stay signed in.

10. [minor] `features/night/screens/HomeSafe.tsx`, `imHome` and `saveTrusted`. If the phone's storage refuses to save, "I'm home" says "Saved … We'll keep trying", but nothing was saved and no call was made, even with a good connection (tried). It does say the crew has not been told. Saving a trusted contact in the same state shows no error at all. Smallest fix: send the message even when saving fails, and show an error on the contact form.

## What was reviewed

The build branch `tonightly-product-fixes-dz34ip` at `ac2face67`, on a local merge with `origin/main` at `d826d8c9c`. No conflict, and the merge was not pushed. During the review `main` moved to `2331776c4`: a trial merge with it is also clean, but was not tested.

The change is phone only: 7 source files and 3 test files. It changes no route, database file, sign-out code, location code or stored data.

## The six points it set out to fix (`.review/pfp6-r1.md`)

- **Emergency numbers never wait:** yes. Shown once, and only once, while loading, offline with no saved copy, when the plan is not open to the person, and signed out (tried each).
- **"We're here" says when it fails:** yes, also after leaving and coming back. See 4 to 6.
- **A late first read no longer removes the mark:** yes.
- **Spoken lines:** the tests cover both phones. What is really spoken needs a phone.
- **Touch targets:** both are now 44 or more.
- **Album keeps its photos:** yes. A hidden or removed photo still goes, because the server leaves it out of the list and only listed photos are drawn.

## What was checked and holds

- **Between accounts:** the new memory is kept per account and plan. A second account on the same phone and plan saw none of the first one's.
- **Trusted contact:** nothing in this change reads, sends, speaks or logs the name or number.
- **Location:** nothing in this change reads or sends one.
- **Sending twice:** two taps make one call. A second try after 30 seconds is safe, because the server keeps the first time.
- **No false "sent":** "Your crew can see it" appears only after the server's own answer.

## Tests

All on the local merge, except where main is named.

- Night and party screens: `Test Files  13 passed (13)`, `Tests  236 passed (236)`. A first run failed to load one party file, because it was started before the shared packages were built. It passed once they were.
- Extra, the whole `apps/mobile` suite, which the hand-over says was not run, in two halves: `Test Files  61 passed (61)`, `Tests  826 passed (826)` and `Test Files  61 passed (61)`, `Tests  1107 passed | 2 skipped (1109)`.
- Night, album and guest routes on a local test database built from all 133 migrations (`night-homesafe`, `night-ask-home-safe`, `album`, `plans-happened`, `wiring2`, `guest-routes`): `Test Files  6 passed (6)`, `Tests  93 passed (93)`.
- Type check and lint of `apps/mobile`: clean, `6 successful, 6 total`.
- Throwaway tests for findings 1 to 7 and 10, run on the merge and on main, then deleted. 1, 2, 3 and 10 are the same on both. 4, 6 and 7 happen only on this branch, and 5 needs its new 30 second limit.

## Only a real phone can show

- What VoiceOver and TalkBack say, and where focus goes when the button disappears.
- Finding 8: how far the emergency numbers move, and whether a press is lost.
- Whether album photos stay still.
- How long a call really hangs on a weak network (findings 2 and 4).
