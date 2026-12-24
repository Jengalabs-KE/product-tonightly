# pwfix-chk-n: check of two phone repairs (pwfix-phonedata, pwfix-phonesettings)

| | pwfix-phonedata | pwfix-phonesettings | Both |
| --- | --- | --- | --- |
| Blockers | 0 | 0 | 0 |
| Majors | 1 (older code) | 1 | 2 |
| Minors | 3 | 3 | 6 |

Tests: fail. One older test on the phone expects an old answer (minor 1 below). Everything else that these branches touch passes. The ranking package's database tests also fail, in the same way on `main`.

**Five of the six majors are closed. B is closed only in part.** The merge is better than `main` on all six and makes nothing worse, so it can land first. One small fix round should follow for the two majors.

No product code was changed, except to settle clashes. The repository is public, so this says what is wrong and where to fix it, not how to bring it about. Not walked in a browser or on a real phone.

## The merge

Both branches are merged with `origin/main` (`d81b4a0`) on this branch, at `6eba52a`. `main` already held a re-written copy of the older fixes that both branches carry, so Git saw 20 files changed on both sides. All clashes came with the first branch, pwfix-phonedata. The second merged with none.

Most code clashes have one cause. `main` removed the "18 or older" question and keeps only "I'm under 18". The branches still had the old question, next to new saves that belong to one account. Kept: `main`'s age rule, and the branches' safer saves.

| File | Settled |
| --- | --- |
| 7 files in `.handover/` and `.review/pwfix-chk-k.md` | Only the wording differed. `main`'s text kept. |
| `apps/api/.../ask/runtime.ts`, `plans/engine.ts` | Joined: `main`'s under-18 rule, and the branch's rule that the spending limit and areas count without the health yes. |
| `apps/api/.../places/routes.ts` | `main`: the stricter of the event's and the venue's age limit. |
| `apps/api/test/guests/limits-pt38.test.ts` | Both tests kept. |
| `onboarding/finish.ts`, `screens/Code.tsx` | `main`'s way back to a waiting link or invite. The old "18 or older" save is gone. The branch's safer move of kept plans and saves stays. |
| `onboarding/screens/Name.tsx`, web `session/SignIn.tsx` | The name is saved for one account only (branch), with no age answer (`main`). |
| `explore/saveLink/__tests__/signIn.test.tsx`, `plan/screens/NewPlan.tsx` | `main`. |
| `settings/Data.tsx` | The branch: the deletion date is set only on the account that asked. |
| `shell/__tests__/fakeApi.ts` | Joined. One leftover of the old age answer changed to "under 18". |

## Are the six majors closed?

| Major | Closed | How it was checked |
| --- | --- | --- |
| A, counts on Me | Yes | Saves, Takes and Groups are read again when Me is shown and on the way back from its lists. A failed read shows "–". |
| B, Notifications says "On" | **In part** | Off, with a button that asks, for a person never asked, one who said "Not now", and one whose phone does not allow them. Still "On" in one more case: major 2. |
| C, a yes for things that do not exist | Yes | No screen of the phone app asks a yes for contacts or voice notes: Permissions, Privacy and consents, a plan's people, the Take page, Ask by voice, sign-up and Find friends were read. An earlier yes can still be taken back. |
| D, one save wipes the tastes | Yes | The walk's own steps were repeated: pick two, save, sign out, sign in, tap "Student", save. Both tastes are still there. If the account cannot be read there is no Save. The new route was also run on the real server code. |
| E, "Keep my account" fails without a word | Yes | On the real server code: after the time limit the server refuses, the phone signs out and the account still waits to be deleted. The page says so, with the day and Sign in. With no connection the page stays and shows the error. |
| F, the privacy fault with no details | What was found is closed | See below. Nobody can say from here that it is the walk's own fault. |

The two new test files were also run on `main`'s old screens: 21 of 24 fail there. The other three are checks that were right before.

## The privacy question: deletion, sign out, sign in

Clean, by test or on the real server code:

- Sign out while waiting to be deleted now ends the session on the server. Before, the server refused it.
- After that sign-out the phone's store holds neither the account's ID nor its name, also after the next person signs in.
- What one person chose on the delete page does not pass to the next person, or to a second try.
- A late answer about one account is not put on the next one.
- App-use events still waiting are dropped when a session ends.
- The page now says that photos in kept Takes stay. That is what the server does.

Not clean: major 1.

## Majors

**1. A save in Settings that has two steps can finish in the next person's account.** Under pwfix-phonedata. Older code, not made by either branch.
The first step belongs to the person who tapped Save. If they have signed out and someone else has signed in on the same phone before its answer arrives, the second step is sent as that next person. Seen in tests on three pages: food needs (health and faith), tastes, and the text on the profile. It needs a very slow answer, so it is rare. It is major because of what it can carry, and because the same fault was counted as major in sign-up (`pwfix-needs-chk2.md`, major 2).
Fix: use `accountClient`, as sign-up now does, for every save with more than one step.
Where: `apps/mobile/src/features/settings/Privacy.tsx:209`, `Account.tsx:128` and `:135`, `Account.tsx:50` and `:54`.

**2. Notifications says "On" although this phone was never put on the server's list.** Under pwfix-phonesettings. The rest of major B.
The page looks at the yes and at the phone's permission only. When the phone gets no push address, or the server does not take it, the page still says "On. Choose below what you get." with all the switches, and nothing can arrive. Seen in a test. `docs/store/eas-release.md` says the push project and keys are not set up yet. A build without them would show this to everyone who says yes. With push set up, it lasts until the next start of the app.
Fix: `turnOnPush` says whether the phone was registered, and the page shows "On" only when it was. Otherwise "Off", with the reason and Try again.
Where: `apps/mobile/src/features/settings/pushSwitch.ts:19`, `Notifications.tsx:53`.

## Minors

pwfix-phonedata:

1. `apps/mobile/src/shell/__tests__/api.integration.test.ts:100` fails. The sign-up fix that both branches carry added `consent` to what `readSaved` gives back, and this test was not brought along. The app is right, the test is old. Fix: expect `consent: false`.
2. The website still tells people that kept Takes have "no photo". The phone now says that photos in them stay, which is true. `apps/web/app/(consumer)/me/privacy/_parts/DataRights.tsx:152`, `delete-account/page.tsx:54`, and `docs/legal/01-privacy-notice.md:149`. The legal text needs Nilay's or the advocate's yes.
3. **Older, found by reading.** What is stored for the photos of a kept Take is not fully free of the old account. Details held back; a private way to pass them on is needed, as for major F.

pwfix-phonesettings:

4. The "Ideas and alerts" switches show On, but nobody gets those yet. The server waits for a new consent wording (`services/notify/src/config.ts:70`). The branch's hand-over names this. Fix: "opens soon" on that group until the wording is decided.
5. Permissions says "Turn off" for plan notifications when the phone does not allow them, while Notifications says "Off". After a yes that the phone refuses, Permissions says nothing about the phone. `Privacy.tsx:126` and `:149`.
6. A person with an earlier yes to the microphone can still record a voice note, and is told "opens soon" only afterwards. `takes/Composer.tsx:209`. The branch's hand-over names this.

Seen, not counted:

- The website still asks a yes for contacts, though the server cannot match them (`PrivacyConsents.tsx:98`). The same fault as C, outside these two branches.
- Still open from the walk, and not part of either task: "Saved." after a no to personal picks (its minor 10), and no word after "Keep my account" works (its minor 15).

## Tests

On the merged code.

| What | Result |
| --- | --- |
| Phone: settings, me, sign-up, plus, takes, shell, explore | `Test Files  81 passed (81)`, `Tests  1183 passed (1183)` |
| Phone: plan, seen, night, party, alerts, tonight, place, ask and the other small folders | `Test Files  73 passed (73)`, `Tests  1129 passed \| 2 skipped (1131)` |
| Phone on the real server code, own database | `Test Files  1 failed \| 1 passed (2)`, `Tests  1 failed \| 4 passed (5)` (minor 1) |
| Server, whole suite on a local database, part 1 of 2 | `Test Files  83 passed (83)`, `Tests  1097 passed \| 5 expected fail (1102)` |
| Server, whole suite on a local database, part 2 of 2 | `Test Files  82 passed (82)`, `Tests  1193 passed \| 4 expected fail (1197)` |
| Web: consumer tests and Me | `Test Files  38 passed (38)`, `Tests  492 passed (492)` |
| Analytics | `Test Files  5 passed (5)`, `Tests  125 passed (125)` |
| Contracts | `Test Files  29 passed (29)`, `Tests  376 passed (376)` |
| Ranking | `Test Files  19 passed (19)`, `Tests  358 passed (358)` |
| Ranking on a local database | `Test Files  8 failed \| 2 passed (10)`, `Tests  3 passed \| 136 skipped (139)` |
| Type checks: phone, server, web, contracts, ranking, analytics | no errors |
| Lint: changed folders of phone, server and web | no messages |

**Ranking on a database:** the made-up data does not load (a menu item with no menu), so 136 tests never ran. `main`'s own ranking package on a fresh database gives the same counts. These branches change neither the data, the loader nor the database. Someone should fix it, because those tests guard the hard limits.

My own checks, made for this and not kept: 9 tests. 5 passed (D, E and F). 4 failed: three for major 1, one for major 2.
