# pwfix-chk-f: one check of two fixes (privacy)

| Fix | Blockers | Majors | Minors | Verdict |
| --- | --- | --- | --- | --- |
| pwfix-savelink (`f9836487c`) | 0 | 1 | 1 | Not yet: one line to add, then ready to land |
| pwfix-askneeds (`d944736cc`) | 0 | 0 | 2 | Ready to land |

Tests: fail

One test fails because of pwfix-savelink (S1 below). Everything else that failed is old or a timing fault, and is listed under "Tests run".

Both were merged on this machine with `origin/main` at `d08d1609e`. No conflicts. The merge was not pushed. Nothing was fixed here. Both fixes were walked in a real browser at phone width, with the real API, a local database and made-up people.

## pwfix-savelink

Blockers: 0, Majors: 1, Minors: 1

### Is the walk's major (M1) closed?

**Yes, for people.**

| Done | Seen |
| --- | --- |
| Pasted a link, picked a place, "Sign in to save", made a new account | Back on the page with the link and the place still picked. Save worked, and the saved row holds the link. The page is empty when opened again. |
| Same, from a share, as a returning person | Back with the link and the place still picked |
| Every address the browser asked for in the first walk | None held the link |
| Address of "Sign in to save", in both walks | Only the way back to `/save-link` |
| A kept link, then sign out, same tab | The link is gone. The hand-over says it stays up to 30 minutes after a sign-out. That is not so: sign-out already clears it. |

### Major

**S1. The fix breaks the test that guards what the web app leaves in a browser.**
- `apps/web/src/consumer/test/browserKeys.test.tsx:122`, "every key in the code is on the list", passes on `main` (7 of 7) and fails with this fix (6 of 7). The new key `tn.savelink` is not on its list.
- Nobody using the app is harmed: the key does go at sign-out. But the web tests are red once this lands, and this test is the guard for private data left in a browser.
- Fix: add `"tn.savelink": "goes",` to `KEYS` in that file. Tried here and taken out again: 7 of 7 pass.
- The builder ran only the tests in the page's own folder, so it was not seen.

### Minor

1. `apps/web/src/consumer/components/Nav.tsx:18`. **Old, not from this fix.** When the page was opened by a share, its own address holds the shared link. The "Sign in" at the top copies that address into the sign-in address. The button on the page no longer does. The link and place are kept either way, so the top button could also go back to plain `/save-link`.

## pwfix-askneeds

Blockers: 0, Majors: 0, Minors: 2

### Is the walk's major (M2) closed?

**Yes.** A member with Halal saved asked "dinner in Westlands", and again with "tonight":

> I used your saved food need: Halal. Nothing on our list for food in Westlands is confirmed for it. Try another area or day, or change your saved food need.

| Done | Seen |
| --- | --- |
| "Change your food needs" | Opens the page that holds the food needs form |
| Changed Halal to Vegetarian, asked again | The answer names Vegetarian |
| Turned health facts off, asked again | 3 picks, no need named |
| A member with no needs, and a visitor, same words | 3 picks, no need named |
| "halal dinner in Westlands", need typed by someone else | No word about a saved need |

### Can anyone else learn a person's need?

**No way was found.**
- A member with Halal saved made a plan. Their own Ask names the need. A guest on that plan's link asked three things and opened the plan page and its data. None holds the need, or says that anyone has one.
- The guest's Ask gets no person's profile at all. An answer for a Plan or on WhatsApp keeps the old words (read in the code, and tested).
- Saved answers that name a need are kept apart from the others, so they are not served to a Plan or to someone who typed the same words.
- The stored run and the stored words did not hold the need.

### Minors

1. `apps/web/app/(consumer)/me/privacy/_parts/PrivacyConsents.tsx:122`. **Old, not from this fix, but its new button leads there. Fix this one first.** The web form opens with nothing picked. Saving it with nothing picked says "Saved, with your yes." and changes nothing: Halal was still saved, and Ask goes on using it. So the web form can swap a need but not remove one. Turning health facts off does work. The phone form opens with what is saved and has "Delete all". Fix: show what is saved, and save an empty choice as empty.
2. `services/agents/src/finder/router.ts:1290`. With more than one need saved, all are named, also those that left nothing out. With Halal and a peanut allergy it says "Halal, No peanut" and suggests changing them. The peanut allergy alone leaves the picks in place, so only Halal was the reason. Someone could remove an allergy for nothing. Fix: name only the needs that empty the answer, or never suggest changing an allergy.

**Seen beside this, not counted:** "No pork" can be saved at sign-up, but the list Ask reads needs from (`apps/api/src/modules/ask/runtime.ts:233`) does not have it. So Ask neither uses it nor says so. Old, read in the code, not tried. It deserves its own task.

## Tests run

| What | Result |
| --- | --- |
| Agents: finder tests and neighbours, then the guard tests | 327 passed (14 files), 52 passed (4 files) |
| Phone: `src/features/ask` | 367 passed (16 files) |
| API: Ask module, on a real local database | 125 passed (16 files) |
| API: guest Ask, rungs, claims, wiring; advisory | 37 passed (4 files), 22 passed (1 file) |
| Web: save-link, Ask, session, privacy | 98 passed, 1 failed (7 files), see T1 |
| Web: consumer tests and the tests that read the whole code | 802 passed, **1 failed** (36 files): S1 |
| Phone: tests that read the whole code | 268 passed, 1 failed (11 files), see T2 |
| Type checks: agents, web, phone, API | pass |
| Lint on the changed files | clean |
| Web first-screen check | 63 measured, 0 over 300.0 KB; biggest 297.0 KB |

The database tests that the askneeds hand-over left open (`ask.test.ts`, `guest-pitch-ask.test.ts`) are in this list and pass.

- **T1, a timing fault, not counted.** "renews an old sign-in first, then asks once with the new one" failed once. It then passed 24 times in a row with the fixes and 24 times on `main`. The hand-over saw it fail at the same rate with and without the change. The sign-in code is not touched.
- **T2, old, not counted.** `apps/mobile/src/ui/__tests__/screens.test.tsx`, "Ask (answer): a snapshot", fails the same way on `main`: a "Book" button is missing from the stored picture.

## Not checked

- The phone app was tested but not walked on a phone.
- No model and no live web search was used, only the rules.
- The full test suites were not run.
