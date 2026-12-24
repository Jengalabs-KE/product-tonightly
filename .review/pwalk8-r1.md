# pwalk8, round 1: phone app, first open and sign-up

Commit walked: `9f6e3dfc7f785c47a50a99e0ec2a627a6d82a830` (oracle/stack-1224a), 23 Dec 2026.

Blockers: 0, Majors: 3, Minors: 10

Rows walked: 16 of 16

To walk again: 7

How: the web build of the phone app, 393 x 852 with touch, light and dark, made-up people, the local database. None of pvlink, pxnight2, pxanyage and idecide-app was on main, so every row of table B is marked AGAIN.

## Every row

| Page | Person | Result | Picture | Only a real phone can prove |
| --- | --- | --- | --- | --- |
| A `(onboarding)/_layout` | new person | minor (5, 6) | none | the phone's own text size, swipe back, Android Back |
| A `(onboarding)/welcome` | new person | minor (2) | none | moving on from it while offline (see "Seen, not counted") |
| A `(onboarding)/sign-in` | returning | right | none | number and code filled in by the phone |
| A `(onboarding)/taste` | new person | minor (4) | none | haptics |
| A `(onboarding)/needs` | new person | major (A, B), minor (3) | [needs-limits](pwalk8/needs-limits.png) | haptics |
| A `(onboarding)/food-consent` | new person | minor (1) | none | the page sliding up, swipe down to close |
| A `(onboarding)/moved` | saved before sign-up | minor (2, 7, 8) | none | the phone's own safe store |
| A `+not-found` | anybody | right | none | a bad link opened from another app |
| A `(dev)/kit` | nobody | right | none | the build made for the stores |
| B `index` | new, returning | major (C), AGAIN after pvlink | [index-after-delete](pwalk8/index-after-delete.png) | the app really killed |
| B `_layout` | everybody | AGAIN after pxnight2 | none | a real loss of signal |
| B `(onboarding)/first-open` | new person | AGAIN after pvlink | none | the join from the phone's splash |
| B `(onboarding)/phone` | new person | minor (9), AGAIN after pxanyage | none | the phone's number keyboard |
| B `(onboarding)/code` | new person | minor (10), AGAIN after pxanyage | none | a real SMS, code filled in by the phone |
| B `(onboarding)/name` | new person | AGAIN after pxanyage | none | the phone's name suggestion |
| B `+native-intent` | anybody | AGAIN after pvlink, idecide-app | none | links that open the app; walked here by running its code and opening the same addresses |

## Majors

**A. `needs`: privacy fault, details held back. Major.** Seen twice, with two people.

**B. `needs`: the spending limit and "can't travel to" are asked for and never used.** Seen twice, with two people.
- Does: sign up, reach "Three quick taps", choose 1,000 under "Most I'll spend each" and Karen under "Can't travel to", tap Done.
- Sees: the page says "So we can filter places for you". Done sends nothing to the server, and the account's limits stay empty. The answers stay on the phone, where no other screen reads them. Neither Interests, Settings nor the food page shows them, so they cannot be changed later.
- Should see: the limits saved to the account and a place in Me to change them. The server already has both fields and treats them as hard limits on every plan (`packages/contracts/src/people.ts`, `maxSpendMinor` and `cantTravelAreaIds`).
- Where: `apps/mobile/src/features/onboarding/save.ts:72`.

**C. `index`: the first open after asking to delete the account shows a broken Today.** Seen three times, with three people.
- Does: Settings, Delete my account, type DELETE, confirm. Close the app and open it again on the same phone.
- Sees: Today with "We can't load Today right now. Check your connection and try again." and "You were signed out. Sign in again." The connection is fine and the person is still signed in. The second open shows the right page.
- Should see: "Your account will be deleted on ..." with "Keep my account", every time. Signing in on another phone does show it.
- Where: `apps/mobile/src/features/settings/Data.tsx:89`. Probable cause, from reading: the saved account is not told about the date, so `Gate.tsx` cannot know at the first open.

## Minors

1. **`food-consent`: Save and Skip do not have equal weight.** Same size, but Save is solid blue and Skip is pale grey. The row asks for equal weight, and `docs/legal/07-consent-wording.md:11` says "same colour weight". Minor because Save does nothing without the separate tick. "Picks made for you?" on the taste page does it right. `FoodConsent.tsx:71-72`.
2. **`welcome`, `moved`: the big headline is drawn in a stand-in font.** "Everyone's in." and "You're set" come out in a Times-like font, because the brand font is never loaded. Check on a phone: it may fall back to the phone's own font. `Welcome.tsx:49`, `Moved.tsx:55`, `shell/AppTheme.tsx`.
3. **`needs`: "Saved, with your yes" shows before a second food need is saved.** Say yes to Halal, then tap Nut allergy: the line still says saved, but the server gets it only at Done. Close the app there and the allergy is lost. `Needs.tsx:62`.
4. **`taste`: "Change it any time in Me" leads to the wrong page.** Me, "Taste and food needs" opens a page with food needs only. The taste picks are in Settings, Interests. `features/me/Profile.tsx:118`.
5. **`_layout`: closing half-way repeats a step.** Close on "Three quick taps" or on "You're set" and the app opens again at the taste page. The picks are kept. `shell/Gate.tsx:22`.
6. **`_layout`: big text does not fit the spend control.** At 1.5 times the text size, "Under 1,000" runs over the rounded edge and the next two amounts touch. Text was enlarged by script; check on a phone.
7. **`moved`: a very long first name is cut at both edges.** Tried with one 33-letter word.
8. **`moved`: a save that did not move is not mentioned.** With one of two saves refused by the server (made by hand), the page says "We moved what you had on this phone into your account" and lists one. The other stays on the phone, is not in Me, and was not tried again at the next open. A save whose place is no longer listed is dropped without a word. `Moved.tsx:39`, `phoneKept.ts:77-78`.
9. **`phone`: "Too many tries" after one try.** Ask for a code, go back, ask again within 30 seconds: "Too many tries. Try again in 16 seconds." It should say a code was just sent. `shell/api.ts:51`.
10. **`code`: after five wrong tries the right code is refused as "isn't right".** Nothing says this code no longer works and that a new one is needed. A new code does work.

## What was right

- `sign-in`: a known number goes to Today. A new number is told "This number is new to Plansy" and must tick the terms. Offline has plain words.
- `needs`, `food-consent`: nothing is ticked at first. Nothing is kept before the yes, on Skip, on Back, or when offline. Save without the tick says what to do.
- `moved`: two saves, one plan, nothing to move, and an old account each gave a list that matches the account.
- `+not-found`: the same signed in and signed out; "Go to Today" works.
- `kit`: no button leads there. By address it goes to Today in the exported build.
- `index`: closed at the name opens at the name; closed at taste opens at taste.
- `phone`, `code`, `name`: short numbers, other countries, offline, a wrong code, an old code, the wait for a new one, spaces only and a long name all behave.
- Slow connection (3 seconds a call): the phone, taste and food-consent buttons show they are working, and a second tap on Save recorded one answer. The code page shows nothing while it checks.
- Keyboard: the controls on welcome, phone and taste were reached with Tab.
- Console: no error from the app itself, apart from the missing-address line of this local build.

## Seen, not counted

- For pvlink: a signed-out person who opens a plan link and signs in lands on Today, not on the plan. The first-open moment shows again if the person closed the app on welcome without choosing. `app.json` names no web addresses, so a web link would not open the app.
- For pxnight2: after a crash on a place page, "Try again" opens Today and not the place. "Go to Today" works.
- Web build only: going offline before a page was first opened shows the crash page, because the browser fetches each page when needed. A phone carries all pages. So "look around" while offline was not proved.
- Web build only: the browser's Back after "Go to Today" shows a sign-up step again.
- Outside these rows: a place address with a bad id says "Check the params."
