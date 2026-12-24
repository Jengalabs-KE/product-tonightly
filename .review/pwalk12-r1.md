# pwalk12, round 1: phone app, Me and all settings

Commit walked: `7debf0ce3f0a9b51eb15a460d718582e29dbda85` (oracle/stack-1224d), 24 Dec 2026.

Blockers: 0, Majors: 6, Minors: 15

Rows walked: 9 of 9

To walk again: 6

How: the web build of the phone app in a real browser, 393 x 852 with touch, made-up people, a private local database. Every page was seen once in dark theme. Me and Notifications were also seen on a slow line (3 seconds a call). Report only: nothing was fixed.

None of pxanyage, pxrefresh, pxdel, pxneworg and pfgapm is in this commit, so all six rows of table B are marked AGAIN. No hand-over was found for them, so what they fix is not known. If one of them already fixes a fault below, drop that fault.

## Every row

| Page | Person | Result | Picture | Only a real phone can prove |
| --- | --- | --- | --- | --- |
| A `settings` | member, signed out | minor (1, 2, 3) | none | the phone's own text size, swipe back |
| A `settings notifications, permissions` | member | **major** (B, C), minor (4, 5, 6) | [b](pwalk12/b-notifications-on-after-no.jpg), [c](pwalk12/c-contacts-ask.jpg) | the phone's own questions for location, contacts, microphone and notifications, and a no to them; a push arriving |
| A `settings blocked` | member | right (known not to work; see "What was right") | none | nothing |
| B `(tabs)/me` | member, signed out | **major** (A), minor (7), AGAIN after pxanyage | [a](pwalk12/a-me-counts.jpg) | the share sheet |
| B `settings account, interests, language, appearance` | member | **major** (D), minor (8, 9, 10, 11), AGAIN after pxanyage | [d](pwalk12/d-interests-empty.jpg) | "System" following the phone's theme; the app really killed |
| B `settings privacy, consents, food, food-on` | member | **major** (C, the same fault, counted once), minor (5, counted once), AGAIN after pxanyage | same as c | the phone's own questions |
| B `settings sessions` | member, two browsers | minor (12, 13), AGAIN after pxrefresh | none | two real phones; the name "iPhone" or "Android phone" |
| B `settings data` | member | minor (14), AGAIN after pxdel | none | the file itself on the phone: the web build cannot save it. The share sheet, and the file being removed after it |
| B `settings delete` | member, organiser with an open plan and a bill | **major** (E, F), minor (15), AGAIN after pxdel, pxneworg, pfgapm | [e](pwalk12/e-keep-account-lost.jpg) | the app really killed while waiting |

## Majors

**A. `(tabs)/me`: the counts are wrong after a save or a removal, until the app is restarted.** Seen twice, with two people.
- Does: opens Me ("Want to go 0"). Goes to Explore, saves a place, goes back to Me.
- Sees: "Saved to Want to go" at the foot of the screen, and "Want to go 0" above it. Opening the row shows the saved place. Removing one of 6 places in "Saved places" and going back still shows 6.
- Also: if the counts fail once (no connection at the start), they stay "–" after the connection is back.
- Should see: the true number each time Me is shown.
- Where: `apps/mobile/src/features/me/Profile.tsx:51-53`. The three loads do not use `onFocus`, which the lists on the same page do. By the code, "Your Takes" and "Groups" go stale in the same way; that was not walked.

**B. `settings notifications`: says "On" to a person who gets none.** Seen with two people: one who said "Not now" to "Get plan updates?", and one who was never asked.
- Does: starts a plan, answers "Not now" to "Get plan updates?", then opens Settings, Notifications.
- Sees: "Notifications: On. Choose below what you get.", with all 34 switches on. Settings, Permissions says the opposite: "Plan notifications: Off".
- What happens: without a yes, the server sends no push (read in `services/notify/src/policy.ts:234,254`; not proved with a real push).
- Also: the phone app has no way to turn them on. After a no, Permissions sends the person to the website. Before any answer it says only "Off".
- Should see: "Off" with the reason, and a button that asks the question.
- Where: `apps/mobile/src/features/settings/Notifications.tsx:64` looks at the switches only, not at the consent. `apps/mobile/src/features/settings/consents.ts:34-41` has no question for notifications.

**C. `settings permissions` and `consents`: ask a yes for two things that do not exist yet.** Seen with two people.
- Does: Settings, Permissions, Contacts, "Turn on", then "Find my friends". The same from Me, Privacy and consents.
- Sees: the question closes and the row says "Turn off". No friends are looked for, and nothing says so. The yes is recorded.
- The same with Microphone, "Only for voice notes", "Allow microphone".
- Should see: no question for these until they work, or a plain "opens soon". The invite page and the Take page already say "opens soon", but only after the yes.
- Where: the server has no route to match contacts (`apps/mobile/src/features/plan/data/people.ts:50-60`) and none for voice notes (`apps/mobile/src/features/me/data/routes.ts:87`). The rows come from `apps/mobile/src/features/settings/consents.ts:44-47` and `ConsentsPage.tsx`.

**D. `settings interests`: after signing in again, one save wipes the person's tastes.** Seen in full with one person, with the database read before and after. The empty page was also seen with a second person on a second browser.
- Does: picks Rooftops and Brunch, saves. Signs out and in again, or signs in on another phone. Opens Interests, taps "Student", saves.
- Sees: nothing is chosen under "What you love". After Save it says "Saved." The server had Rooftops and Brunch; now it has none.
- The page says only that "Areas and budget" stay on this phone. It says nothing about tastes.
- Should see: the tastes the account holds, or at least a save that leaves them alone.
- Where: `apps/mobile/src/features/settings/Account.tsx:103` reads the tastes from the phone only; `:120` always sends them, also when the list is empty. The server has no route to read them back.

**E. `settings delete`: "Keep my account" can fail without a word.** Seen twice, with two people. The session was ended by SQL, to stand for the 30 minutes the server allows.
- Does: asks to delete the account and leaves the screen "Your account will be deleted on ..." open. Comes back after more than 30 minutes and taps "Keep my account".
- Sees: the Settings page for a signed-out person: a low-data switch and "Sign in". Nothing says that the account was not kept. It is still set to be deleted.
- Should see: "You were signed out. Your account is still set to be deleted. Sign in to keep it."
- Where: `apps/mobile/src/features/settings/Data.tsx:100-115`. The refusal signs the person out, and the `!signedIn` line then shows the settings list in place of the error. The limit is `apps/api/src/modules/privacy/routes.ts:26`.
- pxdel changes this page and may already cover it.

**F. `settings delete`: privacy fault, details held back. Major.** Seen twice, with two people.

## Minors

1. **Signed out: "Appearance, low data and privacy" opens a page with low data only.** No theme choice and nothing on privacy. A person who chose Dark and signed out stays in Dark and cannot change it without an account. `NoAccountMe.tsx:69`, `Home.tsx`.
2. **No link to the privacy notice or the terms anywhere in Settings**, signed in or not. They can be read only while signing up. (That there is no contact address is already in `docs/store/data-safety-and-privacy-labels.md`, row 6.)
3. **The settings list has no Appearance.** It is only on Me. Low data is in three places, with three different explanations.
4. **`notifications`, `permissions`: the error is far below the switch.** Offline, tap a switch near the top: it springs back and nothing else seems to happen. The words are at the foot of the page, about 2,600 points down on Notifications and just off the screen on Permissions. `Notifications.tsx`, `Privacy.tsx`.
5. **Offline, the bar says "Showing what was saved at 3:31am" over a page that shows nothing saved**, only "We can't reach Plansy right now" (permissions, consents, food). On consents and food that line shows twice, and on food the form disappears while Save stays. The choices are not lost: Save works when the connection is back.
6. **`notifications`: some of the 34 names are hard to understand.** "It's on", "The next best is up", "Resize the booking?", and both "Notes and changes" and "Note changed". No row has a line that explains it.
7. **`me`: a row and its page have different names.** "Want to go" opens "Saved places". "Groups" opens "Crews".
8. **`account`, `interests`: Back drops unsaved changes without a word.**
9. **`interests`: a sixth area does nothing when tapped.** The heading says "up to 5"; the tap is not explained.
10. **`interests`: says "Saved. Your picks shape your suggestions" to a person who chose "Show popular picks".** The server does not keep their tastes. `Account.tsx:120`; the server answers `saved: false` and the page does not read it.
11. **`language`: "Selected" is a button that does nothing.** One language and nothing to choose.
12. **`sessions`: an old error stays after a success.** Tap "Sign out" while offline, then again when back: the other phone is signed out, but "We can't reach Plansy right now" is still there. `Privacy.tsx:348`.
13. **`sessions`: two browsers look the same**, both "Web browser, used Just now". No sign-in date to tell them apart.
14. **`data`: the page does not say how long it takes or how often one can ask.** By the code, the fourth ask in an hour says "Try again in an hour"; the server asked for a wait of 21 minutes.
15. **`delete`: after "Keep my account" nothing says it worked.** The "Delete my account" page comes back as if nothing had been asked.

## What was right

- `settings`: every row opens its page and Back returns. An unknown page name, and any account page while signed out, shows the list. Low data is kept after a restart, also signed out.
- `blocked`, what the person sees: "Blocking opens soon. You can report someone from their profile." The report was sent and accepted. The block button on a profile says the same. With no blocked people possible, unblocking could not be tried.
- `notifications`: all 34 switches, the main switch and the quiet hours save and are the same after a restart. Offline changes nothing and says so.
- `permissions`: nothing is on before a yes. Each question shows its full words, with Yes and No in equal size. Not now, off, on again and offline all leave the true state.
- `me`: the first numbers match the database (6 saved, 3 Takes, 1 group). The empty pages say what to do next. No connection shows "–", never a made-up number.
- `account`: a wrong username, a taken username, an empty name and offline each have plain words. Saved values and the 18+ switch are kept.
- `appearance`: theme, low data and less motion are kept after a restart.
- `privacy`: the three choices tried (Takes, plans, being found by name) are kept after a restart. Offline changes nothing.
- `consents`, `food`, `food-on`: turning health facts off deletes the food needs at once, and they are gone after a restart. The form opens with nothing ticked, and Save waits for the tick.
- `sessions`: the other browser is signed out at its next step. "Sign out everywhere" asks first and does it. This phone has no single "Sign out" button on its own row.
- `data`, through the server only: a zip with a plain read-me. No other made-up person's name was in the copy checked. The fourth ask in an hour is refused.
- `delete`: it takes the word DELETE, in any case. Offline asks nothing. Signing in while waiting shows the date and "Keep my account", which works. After the deletion the same number starts a new account, and the friend's bill keeps the part as "A former member".
- Keyboard: every control on the list, permissions, appearance and consents was reached with Tab. Escape closes a question.
- Slow line: a switch is locked while it saves, and Me shows no number until it knows.
- Console: no error from the app itself, apart from refused calls made on purpose and the missing-address line of this local build.

## Seen, not counted

- An organiser with an open plan and money owed to them is told nothing about either before deleting. Afterwards the plan has no organiser and the bill can be read but not paid. Left for pxneworg and pxdel.
- A browser signed out from another one simply shows the no-account pages, without saying why. Left for pxrefresh.
- Web build only: Download my data says "This phone can't save files from Plansy yet", also when offline.
- Known and not written again: the broken Today after asking to delete, and "Taste and food needs" opening food only (pwalk8).

## Done by hand or by script, not by tapping

- By SQL: the session ended (E), and the date of deletion moved to the past, followed by the server's own delete job.
- By the server's API: the pitches, the lock, the bill and the data copy.
- By the seed file: one person's friends, Takes, saves and group.
