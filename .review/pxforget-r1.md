Round: 1
Findings: 12
Blockers: 0
Majors: 5
Minors: 7
Tests: pass

Reviewed: `origin/claude/pxforget-build-jb6x0b` at `27b8579e1`, merged locally with `origin/main` at `b6934a8d4` (clean merge, not pushed).
Reviewer: a fresh session that did not build this.

The phone's own list of kept data is right, and every way a session ends goes through it. The majors are around it: push alerts on the phone, a session that ends by itself, and the web, where much more stays than the hand-over says. The repository may be read by others, so this report says what is wrong and how to fix it, not how to use it.

## The musts

| Must | Result |
|---|---|
| Phone: nothing kept of one person is left for the next | **Met for stored data**: sign-out, the API's refusal, and someone signing in over it. **Not met for push alerts** (finding 3). |
| Phone: a sign-out cut short is finished later | **Met**, except when its note cannot be read (finding 7). Failed push removal is not tried again (finding 3). |
| Browser: nothing of one person is left for the next | **Not met** (findings 1 and 2). |
| Nothing the person needs is lost | **Not met** (findings 4 and 5). |
| Only our API's refusal ends a session | **Met** on the phone and the main web pages. **Not met** on the venue pages (finding 11). |
| After a deletion | Same clearing as a sign-out, so the same gaps. |

## Findings

1. [major, older than the branch] `apps/web/src/consumer/session/SessionProvider.tsx:37` (`endSession`), `apps/web/app/(guest)/_lib/store.ts:10`. **A sign-in made on a plan link outlives Sign out in Me.** The web keeps two sign-ins: the main one, and one made on a plan link (`tn.guest.session.v1`). Signing out in Me, a deletion, or the API's refusal ends only the main one. Checked: after the sign-out the link's sign-in was still there, and the plan link page still acted as the last person. `endSession` already forgets the guest cookies for this very reason, so this one was missed.
   - Fix: in `endSession`, also end the link sign-in at the API and remove it here, with its device ID, when it is the same account. Load that code only when needed: `/me` has 2 KB left. Test sign-out and refusal.
2. [major, older than the branch] **Personal data stays in the browser after sign-out, refusal and deletion.** Checked for the first two; deletion uses the same sign-out. The phone now clears the same kinds of data, and the hand-over does not say that the web does not.
   - `tn.night.v1` (`app/(consumer)/night/_night/load.ts:134`): the night card with title, people's names and booking reference. It is dropped after 7 days only when another card is saved.
   - `tonightly.web.answers` (`src/consumer/session/SignIn.tsx:74`): usual spend and start areas, with no account in the key.
   - `tn.night.travel.v1`, `tn.guest.joined.v1`, `tonightly.terms.<account>`, `tonightly.age-later.<account>`: account IDs with plan IDs or link codes.
   - No page shows these to the next person, but they are readable on a shared computer.
   - Fix: one list of browser keys, as on the phone, cleared in `endSession`, with a test that fails on an unlisted key.
3. [major] `apps/mobile/src/shell/notifications.ts:30`, `session.ts:283`. **The last person's push alerts can keep coming to the phone.** The API's sign-out keeps the phone's push address under the old account (`apps/api/src/modules/auth/routes.ts`, `signOut`). So all depends on the phone stopping pushes itself, and that is one try. When it failed in a test, no note was kept and the next start did not try again. On Android this step asks Google's service to delete the token, so a sign-out with no connection is the likely case. Alerts carry plan news to the lock screen. The comment "What fails is tried again later" (`session.ts:282`) is not true here.
   - The hand-over says there is no route to remove the address. There is: `removeDevice` (`DELETE /me/devices/:deviceId`). The phone throws away the ID that `registerDevice` returns.
   - Fix: drop the address at the API's sign-out, or keep that ID and call `removeDevice` first. Note a failed stop and try it again at the next start.
4. [major, new with the branch] `apps/mobile/src/shell/notifications.ts:30`, `features/plan/ui/NotifyAsk.tsx`. **The same person signs in again and gets no push alerts, and nothing says so.** The phone stops pushes at every session end. It registers again only in `NotifyAsk`, which shows right after creating a plan (`Members.tsx:180`), right after joining one (`PlanHome.tsx:150`), or with the home-safe check on (`HomeSafe.tsx:259`). Opening a plan's people page is not enough, though the hand-over says it is. So "the plan is locked" and "head out" for plans they already have never arrive, while Settings says notifications are on. On main they kept coming.
   - Fix: after a sign-in, and at app start when signed in, register again when the account's saved answer is yes and the phone allows it. Never ask there. Test it.
5. [major, new with the branch] `apps/mobile/src/shell/session.ts:212`. **A session that ends by itself silently switches off the home-safe check.** Refresh tokens work once. If the answer to a refresh is lost on a weak connection and the next try comes after the API's 10 seconds, the API ends the session. Checked: the home-safe alerts are then cancelled and the trusted contact and night data are gone. The phone shows no message. On main the person was also signed out, but the alert still rang. This can happen in the middle of a night out, and the person did nothing.
   - Fix, at least: tell them they were signed out and that the home-safe check is off, with Sign in. Better: see the question for Nilay.
6. [minor] `session.ts:236-238`, `leaving.ts:77,99`. The hand-over says a phone that does not answer holds a sign-out up for 5 seconds at most. That covers removing, not writing the note first. With a write that never answers, the sign-out had not ended after 3 seconds against a limit of 50 ms, and still said signed in. Fix: put `begin` under the same limit.
7. [minor] `leaving.ts:62`. If the note cannot be read once at the next start, a cut-short sign-out is undone: the person is signed in again and their data shows. It needs two faults together. Fix: read it again, and start signed out while it cannot be read.
8. [minor] `Shell.tsx` (`beforeSignOut`), `session.ts:236`. Votes and an "I'm home safe" still waiting for a connection are dropped at sign-out, with no word. They are hidden before `beforeSignOut` runs, so it could not send them. The trusted contact also goes without a word. Fix: try to send them first, and say on the Sign out button's sheet what goes.
9. [minor] `features/night/data/useNightMarks.ts:61`, `features/plan/data/usePlan.ts:39`. `forgetNightSends` and `forgetPlanMemory` are still called by nothing outside tests. Both copies are in memory, per account, and never shown to someone else. The pxnight hand-over asked for the first. Fix: call both when a session ends.
10. [minor] `features/night/data/store.ts` (`forgetNightData`). A clearing finished late can cancel the next person's home-safe alert when both are on the same plan. The hand-over says so. It is rare, but it is a safety alert. Fix: put the account in the alert's ID.
11. [minor, older] `apps/web/app/(venue)/_lib/session.tsx:127`. On the venue pages a proxy's 401, 403 or 404 still ends the session. Its sign-out also leaves the unsent claim, with a first name, in the tab (`_lib/draft.ts`). Fix: the same rule and clearing as the main web.
12. [minor] `features/ask/voice/recorder.ts:71`, `features/night/data/device.ts`. A voice note and a calendar file stay in the app's private cache. The hand-over says so. The next person cannot open them in the app. Fix: delete both where data exports are deleted.

## For Nilay

- When a session ends by itself, should the phone clear everything at once, as now? The other way: keep it hidden and locked, give it back if the same person signs in, and clear it before anyone else gets in. The code can already hide it. The cost: a phone signed out from afar keeps the data, hidden, until someone signs in. I would keep "clear at once" for Sign out, deletion and Sign out everywhere, and use the other way only for the rest. The API would have to say which it was.

## What was tried

- Read every changed file, every key the phone and web write, and what screens hold in memory.
- Short local tests, made-up data, not committed: a failed push stop, a write that never answers, a lost refresh answer, an unreadable note, what the browser holds after a sign-out and a refusal, and a link sign-in after a sign-out in Me.
- Held up well: two saves at once, a sweep during a save, late writes after a sign-out, the next person's own data during a late clearing, and the proxy cases.
- Not tried: a real iPhone or Android phone. The Android part of finding 3 is from the notification library's source.

## Tests

On the local merge, all tests of both packages the branch changes (mobile and web):

    mobile  all tests           Test Files  125 passed (125)   Tests  2001 passed | 2 skipped (2003)
    web     all tests, run 2    Test Files  145 passed (145)   Tests  2244 passed (2244)
    web     all tests, run 1    Test Files  1 failed | 144 passed (145)   Tests  1 failed | 2243 passed (2244)
    web     first screens       First screens: 63 measured, 0 over 300.0 KB; biggest /me at 298.0 KB.

- The one failure in web run 1 was `test/ask-signed-in.test.tsx`, "renews an old sign-in first, then asks once with the new one". It ran while the mobile tests used the same machine. It passed alone and in run 2. It looks like a timing weakness in the test: the branch changes only what happens when a refresh is refused, and this test's refresh works. Not run on main alone.
- Type checks: mobile (both) and web, clean. Lint on the changed files: clean.
- Not run: database tests (no database code changes) and browser tests.
