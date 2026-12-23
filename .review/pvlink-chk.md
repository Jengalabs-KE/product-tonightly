# pvlink-chk: check of sign-in links (pvlink) and guest taps (pfw5m)

Round: 1

| Branch | Blockers | Majors | Minors | Verdict |
| --- | --- | --- | --- | --- |
| pvlink | 0 | 0 | 7 | ready to land |
| pfw5m | 0 | 0 | 1 | ready to land |

Tests: pass

Checked: `pvlink-landing-routing-qcnubk` at `078081977` and `product-tonightly-fix-mlegmx` at `8afe42b2d`. Each was merged locally with `oracle/stack-1224d` at `7debf0ce3`. Both merges were clean, and so is a merge of the two together. Nothing was pushed from them.
Reviewer: a session that wrote neither branch. Report only; nothing was fixed. Made-up data only.

Not checked: a real iPhone or Android phone. The link, tap and reinstall results come from tests and from reading the code.

## pvlink: the questions asked

| Question | Answer |
| --- | --- |
| Do links and notification taps skip first open or onboarding? | **No**, once the app is up or when the link starts it. One gap while the app is still starting (minor 3). |
| Does a plan invite return after sign-in? | **Yes**: after sign-in, after sign-up, after "Welcome back", after the app is closed part-way, and after "Use another number". |
| Does the session survive an uninstall on iOS? | **No** in the normal case: the next install starts signed out and the old session is ended on the API. One exception, when the phone cannot read or write (minor 1). |
| Does any link open something for the wrong account? | **No.** A chosen sign-out drops the waiting link. A plan link opened by someone not in the plan shows "This plan isn't open to you". One screen can show for a moment (minor 5). |

The router's own code was read too: it waits for the app's answer to a link, and an empty answer means "stay".

With each fix undone in turn, the branch's tests fail for a link that starts the app, for a tapped notification and for the new install. They do not fail for "Use another number" (minor 7).

## pvlink: findings

1. [minor] `apps/mobile/src/shell/freshInstall.ts:34`. **On a new install, if the phone refuses one read or write at that moment, the app opens signed in as the earlier account for that start.** Shown in a test with one failed read; the next start was signed out. The branch's own test keeps the sign-in on purpose when the files cannot be written, so a full phone does the same at every start. The hand-over's limits do not say this.
   - Smallest fix: with no mark and a failed clearing, start this run signed out and delete nothing.

2. [minor] `freshInstall.ts:28-30`. **The first update to this build also removes plans and saves kept on an iPhone by someone with no account.** An update looks like a new install. Shown in a test. The hand-over says only that testers are signed out once. By reading, votes not yet sent and an "I'm home" not yet delivered go too.
   - Costs nothing if no iPhone build is out. `STATUS.md` names none. If one is out, tell testers first.

3. [minor] `apps/mobile/src/shell/nativeIntent.ts:17`. **A link that arrives while the app is still starting goes straight to its page**, past first open or the taste step. Example: the person taps the invite a second time while the first screen loads. The name step still holds, and a signed-out person sees only "Sign in to see this plan". Shown in a test of the link function, not on a phone.
   - Smallest fix: when there is no handler yet, hold the link for the start screen, as for a link that starts the app.

4. [minor] `apps/mobile/src/shell/arrival.ts:134`. **Some links still move a person off a sign-in or sign-up screen.** The hand-over says none do. On the code screen, a Today link or an unknown link goes back to first open, and a place link opens the place. On the needs step, an unknown link goes back to taste.
   - Smallest fix: stay on those screens for every link, and keep the ones worth keeping.

5. [minor, partly there before] `apps/mobile/src/features/onboarding/screens/Code.tsx:79`, `apps/mobile/src/features/plan/data/usePlan.ts:93`. **When two people share a phone, a plan page left open by the first can show for a moment as the second signs in.** The page keeps the first person's copy when the account changes (old fault, shown in a test). This branch adds a short wait between closing the sign-in screens and opening Today, so that page can be drawn. The wait is by reading; not seen on a phone. A newly opened page is right.
   - Smallest fix: read the waiting link before closing the sign-in screens, and show a plan copy only to the account it was loaded for.

6. [minor] `apps/mobile/src/shell/Gate.tsx:39`. **A second link that lands in the instant the start screen is leaving is lost**, and stays in memory until the start screen shows again in the same run. It holds a path, no plan data. Shown in a test; very rare.
   - Smallest fix: drop the held link when the start screen goes, and at sign-out.

7. [minor, test only] `apps/mobile/src/shell/__tests__/arrival.test.tsx:242`. **The "use another number" test passes without the fix**, because its test store never clears the link. The code itself is right: on the app's real store the link is kept.
   - Smallest fix: run this test on `bootShell`.

As the hand-over says, an account waiting to be deleted goes to "Keep my account" and its link is not kept. Not counted.

## pfw5m: findings 1 to 3 of `.review/pfw5-c1.md`

| # | Finding | State |
| --- | --- | --- |
| 1 | An old failure stays over a newer answer that saved | **Closed**, both ways round, and for the open vote's "can't" then In. |
| 2 | "Can't", In, Pass leaves the guest out | **Closed.** The In is sent before the Pass. |
| 3 | Two quick taps on "I can't make it" end as "You're coming" | **Closed**, for fast, slow and failing saves, in the open vote and a decided plan, at 390 and 1440 wide. |

With the fix for 1 or 2 undone, the new unit test fails. That was not repeated for 3, which needs a second build.

## pfw5m: finding

1. [minor, new] `apps/web/app/(guest)/_lib/guest/choices.ts:29`. **In a one-tap plan, a lost pick can now go unsaid.** The fix keeps quiet when any later tap is waiting. But "I'm in" in the "Pitch a spot and ask Tilly" panel says only that the guest is coming, not where.
   - Shown in the browser: a pick that fails, with that "I'm in" tapped while it was saving. The page says "You're in." with no place picked and no message. The open vote does show its message.
   - The new unit test does not play this tap (`_tests/guest-taps.test.ts:19`).
   - Smallest fix: in a one-tap plan, a later "I'm coming" does not silence a lost pick.

## Tests

On the stack + pvlink:

```
mobile tests, part 1     Test Files  30 passed (30)    Tests  395 passed (395)
mobile tests, part 2     Test Files  29 passed (29)    Tests  525 passed | 2 skipped (527)
mobile typecheck         exit 0
eslint, changed files    exit 0
```

Part 2 failed once: 1 test, `night/__tests__/screens.test.tsx`, "action tiles, with no haptic". It checks a press animation and missed its time limit while two test runs shared the machine. It then passed alone on this merge, alone on the stack without pvlink, and in the full rerun shown above. pvlink does not touch that animation.

On the stack + pfw5m:

```
guest tests              Test Files  35 passed (35)    Tests  380 passed (380)
web typecheck            exit 0
eslint, changed files    exit 0
web build                exit 0
guest browser tests      phone 40 passed (40.1s)    desktop 40 passed (40.4s)
```

Not run: the full suites, database and API integration tests, the first-screen size check, a real phone, a real screen reader.

## For the person landing

- `.handover/pvlink.md` holds the branch's full name, which names a vendor (decision 146). Take it out when landing.
- Still to do on an iPhone: a link that starts the app, a link to the running app, a tapped notification, delete and reinstall.
