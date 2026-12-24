# pwfix-chk-o: one check of the last wording repairs, web and phone

Round: 1
Findings: 9
Blockers: 0
Majors: 1 (fixed here)
Minors: 8
Tests: pass

Checked: `claude/pwfix-lastweb-l7l20e` and `claude/pwfix-lastphone-45t8f3`, merged with `origin/main` at `b474be546`.
Checker: a fresh session that built neither branch.

**Verdict: ready to land from this branch.** Land this branch, not the two on their own: the fix for the major is only here.

## The merge

- **Lines that clash in git: none.** The two branches change no file in common. Both merges were clean.
- **Lines that clash in meaning: none.** Both hand-overs name pwfix7. Only the web branch has it; the phone branch built its own and took it out again.
- One database step: `20261224070600_pwfix7_01_not_arrived.sql`. Database first, then API, then web and phone.

## The two musts

**(a) No WhatsApp settings: not met as merged. Fixed here.**
- As merged, the venue pages opened without an error, but they still showed the claim search, "claims open soon" and the WhatsApp card.
- Now the server answers `GET /venue-claims/open` with yes or no. The web asks on every visit. A no, no answer, or an older server all hide the claim and WhatsApp parts.
- Tried for real: the API and the web app ran with none of the settings, in a browser at 390 px. Signed out, signed in with no venue, not on the team, and an owner with a verified claim. No page failed, and no call failed except the right refusal (403) for someone not on the team.
- What still says these words, on purpose: the owner's own WhatsApp number for guests in Contact, and the venue terms page.
- An old link to a claim page says "Venues can't take over their page here right now."

**(b) "Find my friends" on the web: met.**
- The page says "Finding friends from contacts opens soon." The switch is off and can't be used.
- Tried for real: signed in, clicked the switch, also by force. No question opened, nothing was sent, and the consents table had no row for that person.
- Someone who said yes before can still take it back.

## Square up after a refused payment

Read in the code and covered by tests. Not walked in a browser or on a phone.

| Where | What the payer sees or gets |
| --- | --- |
| Server | Keeps "not arrived" for members and guests. It goes when the share changes, not on a reminder. It follows a guest who becomes a member |
| Web, member and guest | It hasn't arrived, and to check before sending again |
| Phone | The same |

## Each item

Of pwfix1 to pwfix36, these two branches hold twelve. The other numbers are later tasks and were not checked.

| Item | Closed? |
| --- | --- |
| pwfix1, web privacy | Yes |
| pwfix2, Tilly's words | Yes |
| pwfix3, Takes | Yes |
| pwfix4 and pwfix5, guest page | Yes, with minor 2 |
| pwfix7, Square up | Yes, with minor 1 |
| pwfix9, booking page | Yes |
| pwfix22, phone sign-up | Yes |
| pwfix29, phone plan page | Yes |
| pwfix31, phone result and booking | Yes |
| pwfix35, phone settings | Yes |
| pwfix36, venue pages | Not as merged for must (a). Yes now |

All were read in the code and have tests. Only pwfix1 (contacts) and pwfix36 were also tried in a running app.

## Major, fixed here

1. **Venue pages spoke of claims and WhatsApp when both were off.** See must (a).

## Minors, open

1. `apps/web/app/(consumer)/night/_night/SquareUpPage.tsx:78`: a plan that ran out of time with no decision reads "This plan was called off." Nobody called it off. The night page does the same, from before.
2. `apps/web/app/(guest)/_components/guest/AlreadyOnPlan.tsx:19`: someone still waiting to be let in can read "You're on this plan". Found by reading, not tried.
3. `/me/privacy`, "WhatsApp reminders": the switch shows and can be turned on while WhatsApp is off, so it takes a yes for something that can't be sent yet. Older than these branches.
4. With `WA_WITH_API=1` but `WA_ENABLED` off, the claim parts show, but a WhatsApp message would get no answer. Turn both on together.
5. The marketing site still says "Claim your venue" and links to the venue pages, whatever the setting.
6. The web branch left five saved pictures of the booking page out of date, so its own tests failed. Fixed here: the changes are the "Cancel this table" button and field ids.
7. Building `services/whatsapp` fails (TS6059: a test folder outside its source folder). Neither branch touches it.
8. This branch's name breaks rule 8 of `CLAUDE.md`. Rename it when it lands.

## Tests

Whole suites, run on this branch after the last code change:

| Part | Count lines |
| --- | --- |
| Web | `Test Files  220 passed (220)`, `Tests  2901 passed (2901)` |
| Phone | `Test Files  163 passed (163)`, `Tests  2507 passed \| 2 skipped (2509)` |
| Server with its database, in three parts | `57 passed (57)`, `800 passed (800)`; `57 passed (57)`, `841 passed \| 9 expected fail (850)`; `57 passed (57)`, `782 passed (782)` |
| WhatsApp module with its database | `Test Files  12 passed (12)`, `Tests  112 passed (112)` |
| Contracts | `Test Files  30 passed (30)`, `Tests  378 passed (378)` |
| Phone kit | `Test Files  27 passed (27)`, `Tests  1367 passed (1367)` |
| Web kit | `Test Files  31 passed (31)`, `Tests  1405 passed (1405)` |
| Agents | `Test Files  58 passed (58)`, `Tests  2747 passed (2747)` |

- Web first-screen check: `First screens: 67 measured, 0 over 300.0 KB; biggest ... at 298.8 KB.`
- Type checks: web, API, phone (both), console, web kit, phone kit, contracts, agents and notices: clean.
- Lint on every changed file: clean.
- The 10 first tests for must (a) were seen to fail (`9 failed | 1 passed`) with the setting turned to open.

Failures on the way, all explained:
- Web: 9 failed at first. Five were the old saved pictures (minor 6). Four were a test that did not know the new setting.
- Phone: 2 failed once (`premium.test.tsx`, `pb7takes.test.tsx`) while other suites filled the machine. They passed alone and in the last full run.
- WhatsApp module: 4 failed once on a database already used by an earlier run. They pass on a fresh one.
