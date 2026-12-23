Round: 2 (check of the first fix)
Findings: 1
Blockers: 0
Majors: 0
Minors: 1
Tests: pass
Main merged: 11a3e8cd56ae112c7ede3b66183d34f8dbf7ed05
1. [minor] apps/web/src/consumer/session/SignIn.tsx:86 The form starts afresh when an account goes away, but not when one arrives. If a page is open on Create account with the "terms, and I am 18 or older" box ticked and nobody signed in, and a different new person then signs in from another tab, the first page moves on to that person's name step with the box already ticked. If they press Next, the first person's tick is saved as their own age answer. Tried with made-up people. The box is on screen, and two tabs open like this nearly always belong to one person, so it is minor. It is new here: on main a page opened signed out does not hear about a sign-in in another tab. Fix: also start afresh when the account that arrives did not come from this form. Add a test.
Verdict: ready to land. The major is closed. Finding 1 can follow in a small fix.

## What was reviewed

`pxsignedout-fix1-viisa6` at `18d3e5d00`, with `origin/main` at `11a3e8cd5`. The branch already holds that main, so the local merge changed nothing. Nothing was pushed. The change is in the web app only.

## The three questions

| Question | Result |
| --- | --- |
| Is the major closed? | Yes. When a sign-in ends mid sign-up, the page goes back to an empty phone number. The next person finds every step empty, is asked for their own food consent, and sends nothing of the first person's. |
| Can anything one person typed stay for the next? | Not in normal use. Finding 1 is one rare case. Two more rare cases are already on main (below). |
| Did the fix break anything? | Nothing found, apart from finding 1. |

The two minors of round 1 are closed too:
- A sign-out the person chose no longer opens sign-in, also when another call is refused, or being renewed, at that moment.
- Ask is sent once, not twice.

**The Ask safety notice, which the fix asked us to look at: fine.** Three older tests changed because the second Ask is gone. In the browser, someone who came back to Ask without signing in still saw that their saved allergies and diet were not used.

## Tried in a browser

The production build, a stand-in API and made-up people: 12 of 12 passed.
- Ten sign-ups: the sign-in ended at the name, taste, food consent, food needs and done steps, once by the API and once from another tab. A second person then signed up on the same page. Every field was empty, nothing was picked, and no taste or food answer was sent for them. The usual spend and areas were gone from browser storage.
- Two Ask checks: asked once, and the safety notice above.

Also looked at: going back to the sign-up page after signing out on another page showed an empty phone number.

Own component checks, not kept: `Tests  9 passed (9)`. They print what happens in the rare cases. They also show that:
- a renewed sign-in keeps the answers of the person still signing up;
- going straight from one person to another empties the form;
- a browser that blocks storage empties it too;
- a normal sign-up still runs to the end.

## Already on main, not counted

Both need a sign-in to end while something is still being sent. Each needs its own small task.

- **An answer still on its way.** `apps/web/src/consumer/session/SignIn.tsx:218` and `SessionProvider.tsx:294`. If a sign-up answer is slow, and someone else has signed in before it comes back, two things can happen. The first person's taste picks can be saved to the second person's account, or the first person's name can show on the second person's sign-in in this browser. Food and faith answers go in a single call, so they are not sent on this way. Fix: check that the same person is still signed in before the next call, and before the account details are replaced.
- **Saved places can come back.** `apps/web/src/consumer/session/browserKept.ts:138`. If the sign-in ends while saves are moving into the account, the list is written back after it was cleared. The next person is then told that those saves will move to their account. Kept plans do not have this fault. Fix: write back only what is still in the browser.

From round 1, still open: "Suggest to plan" in `PlaceActions.tsx` does not check that someone is signed in.

## Tests

- Web, every test, run on its own: `Test Files  148 passed (148)` `Tests  2300 passed (2300)`
- Type check, web: exit 0
- Lint, whole web app: exit 0
- Production build: exit 0
- First screens: `First screens: 63 measured, 0 over 300.0 KB; biggest /me at 298.2 KB.`

**One test is sensitive to a busy machine.** The first full run shared the machine with the type check and the build, and gave `Tests  1 failed | 2299 passed (2300)`. The failing test was "a refused refresh clears kept plans and opened links, and forgets the guest cookie" in `src/consumer/test/pf27fix.test.tsx`. It then passed 6 of 6 times alone, and in the clean full run above. It also fails on main when the machine is busy, so this fix did not cause it. It waits a fixed, very short time; it should wait for the result instead.

Not run: the Playwright suite, the API and database tests (nothing there changes), and nothing against the real API.
