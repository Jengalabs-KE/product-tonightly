# pxwalk14, check round 2 of 2

Reviewed commit: `fd7fbfad2ec977121b3eda272a4de1202452d8aa` (branch `claude/pxwalk14-fix1-gzjdvj`), against `2c7ea4757` and main `62f5eddc1`
Blockers: 0
Majors: 1
Minors: 4

Both majors of round 1 are closed, and no right was given or taken away. The repair of round 1's minor 6 (names stored with two spaces) broke something else: a place with a short, common name may no longer be found by its whole name. Main finds it. The fix is small and I tried it.

## 1. The two majors of round 1

| Major | Closed? | How I know |
|---|---|---|
| 1, the newest answer on the sign-in page | yes | Browser, own steps, below. On the old code the fault is there |
| 2, the second of two people is told | yes | Browser: the message was still there after 3.5 seconds, and after a second press. On the old code it was gone in about a tenth of a second. The first choice is kept. "No longer waiting" shows when the place was removed, sorted by the job, or sorted by the same person in another tab |

Sign-in, each in a browser against the local sign-in service:

| Steps | What happens |
|---|---|
| A wrong code twice, then the right one | Told both times, then in |
| A wrong code, another email, that email's code | The page names the new email, the old answer is gone, in. The first email's code is refused |
| Two emails in turn, then back to the first | In with the newest code of the email named |
| Send again after a wrong code | "On its way" shows, the new code signs in, the old one is refused |
| Send again in a second tab, after a right code in the first | Works in both |
| Back after signing in; back after signing out | The console; the empty sign-in form |
| Reload on the code step | The email step, no new email. Asking again brings the code box back |
| Double click, or Enter twice | One request each time |
| A member who is not staff | Refused, no session kept, also after "back" |

- Is a code ever checked against another email than the one named? No. The name on the page and the email sent with the code come from the same answer.
- Can anybody ask for or try more codes than before? No. The new step calls the same two actions, and the limits sit in the sign-in service.
- Can anybody learn who has an account? Not more than before.

## 2. Majors

### 1. A place with a short, common name is no longer found by its whole name
- Severity: major, as it is worse than on main. `apps/admin/src/server/data.ts:120` (`searchTerm`), used at lines 224, 256 and 449
- Trigger: there is a place "The Bar", and many others whose names hold "the" and, later on, "bar" ("The Azure Made Bar"). Type "The Bar" and search.
- What happens: a space now stands for any signs, so all of them match, and each list is cut.

| Search | Now | Before the repair |
|---|---|---|
| Places (cut at 50) | 50 rows, "The Bar" is not there. "Type more of the name to find others", but there is no more to type | 1 row, "The Bar" |
| Duplicate box on a place (cut at 10) | 10 rows, not there. The same advice. The ID box still works | 1 row |
| Takedown, the listing it covers (cut at 15) | 15 rows, not there, and nothing says the list is cut | 1 row |

- How likely: I used 55 made-up names. The takedown search needs only 16 names that match, the duplicate box 11. How many real names do so was not counted. A takedown has a 24-hour clock.
- Smallest fix: keep the line as it is and add a second condition to the five queries: `.filter("name", "imatch", words)` (or `"title"`), where `words` is the typed words with `\s+` between them, regex signs escaped, and `.` for the signs in `ANY_ONE`. Add a test with 51 such names.
- Tried: yes, fault and fix, in a browser. With the fix all three searches give the one row, and a name stored with two spaces is still found, typed with one space or two. The stand-in in `walk15-reads.test.tsx` then needs `filter` too.
- Main too: no. Main sends the words with their spaces.

## 3. Minors

| No. | file:line | Trigger and what happens | Smallest fix | Tried | Main too |
|---|---|---|---|---|---|
| 1 | `apps/admin/src/server/actions.ts:34-35` | "Send again" fails because the service's limit for all emails is reached, or the service is down. The page goes back to the email step and the code box is gone, though the person may hold a good code. Asking again does not bring it back until the service sends again. An email's link still works | Stay on the code step when the last answer was for the same email: `prev.step === "code" && prev.email === parsed.data ? "code" : "email"` | fault and fix, yes | no: main has no "Send again" |
| 2 | sign-in page | Privacy, minor. The detail is with the owner, not here | with the owner | fault yes, fix no | yes, the same |
| 3 | `apps/admin/src/server/actions.ts:34` | When that limit is reached the page says "Wait a minute.", but it can take much longer | "Try again later, or ask the founder." | read | yes |
| 4 | `apps/admin/e2e/specs/4-phone-and-slow-line.spec.ts:62` | The test expects that the first name does not end in "e". When the first item is "Copper Bean House" it fails with nothing wrong, and holds back the two tests after it | Compare with the name before the key was pressed | seen once; 3 of 3 pass after, on the old code too | no: the test is new in pxwalk14 |

## 4. The minors the repair calls closed

| Round 1 | Closed? | How I know |
|---|---|---|
| 1, long history | yes | Browser: 8 edits, 26 rows; 7 lines, each with all its facts. The page does not say that older ones are left out, and main does not either |
| 4, lists in the queue's editor | yes | Browser: place, event and venue change open with the right value; an edit was saved. Every value on the lists was put through the database step and taken. An event is not offered "Everyday", which the database refuses. The keys "a" and "j" do nothing while a list is in use |
| 5, code words | yes | Browser: "now: Stays", "cocktail bar", "2027-01-01 closed (Made-up day)" |
| 6, two spaces | yes, but it opened major 1 | Browser |
| 7, first 10 duplicates | yes | Browser. The advice can not be followed in the case of major 1 |
| 8, asked again too soon | in part, as the hand-over says | Browser, with a wait of 60 seconds set: no email goes out, the page still says one is on its way, and the new line about the minute is under the buttons. The earlier code still works |
| 9, "someone else" | yes | Browser |
| 2 and 3, rows | yes | Both rows are true |

## 5. Rights, words, tests

- Rights: no change to the actions, their roles, the session, the API or the database. The new look at who sorted a place uses the person's own sign-in, and can only choose the words of a refusal.
- Words: plain and so, apart from "Type more of the name" in the case of major 1. "Code sent to ..." also shows for an address with no account, as on main; that is right, as it tells nothing.
- New tests on the old code: all 20 fail (19 unit, 1 database).
- Older tests: none is weaker. The one in `walk15-reads` now holds the text that causes major 1, so it changes with the fix.
- The branch merges with today's main without a conflict.

Tests: pass, apart from one browser test that failed once for its own reason (minor 4)

```
Console, unit                    Test Files  32 passed (32)   Tests  368 passed (368)
Console, database                Test Files  13 passed (13)   Tests  287 passed (287)
Venue claims                     Test Files  2 passed (2)     Tests  58 passed (58)
Collections, unit                Test Files  5 passed (5)     Tests  47 passed (47)
Collections, database            Test Files  2 passed (2)     Tests  53 passed (53)
Browser specs, main              1 failed, 2 did not run, 19 passed (2.7m)
  the failed one, 3 times        3 passed (11.7s)
  the 2 that did not run         2 passed (7.1s)
Browser specs, claims            4 passed (13.7s)
Browser specs, collections       5 passed (32.7s)
Types, lint, production build    exit 0, exit 0, exit 0
New tests on the old code, unit      Tests  21 failed | 347 passed (368)   (19 new, 2 older ones with new names or text)
New tests on the old code, database  Tests  1 failed | 16 passed (17)
```

The collections unit tests first gave 6 failed, 41 passed, as other packages of the repository were not built. After building them the 47 passed.

Not checked:
- The console with the API switched on, and the production build in a browser. The browser checks ran on the development server with the local stand-in.
- The live sign-in service: its real wait, its limits, and whether its email shows a code.
- The second step with an authenticator app.
- The two new browser tests on the old code. My own steps showed both faults there.
- How many real names set off major 1.

Verdict: may it land: **no**, not until major 1 is mended. It needs one condition in five queries and a test. Majors 1 and 2 of round 1 need no further check.

## Rows for docs/OPEN-ITEMS.md

The first row is needed only if this lands before major 1 is mended.

```
| pxwalk14 round 2, major 1 | apps/admin/src/server/data.ts (`searchTerm`) | A space in a search stands for any signs, so a place with a short, common name ("The Bar") can be missing from the cut lists of Places, the duplicate box and the takedown search. Main finds it. Fix: a second condition that allows only spaces between the words. | major |
| pxwalk14 round 2, #1 | apps/admin/src/server/actions.ts (`requestCode`) | When "Send again" fails (the service's email limit, or an outage), the code box goes away, though the person may hold a good code. Fix: stay on the code step for the same email. | minor |
| pxwalk14 round 2, #2 (main too) | the staff sign-in page | Privacy, minor. The detail is with the owner. | minor |
| pxwalk14 round 2, #3 (main too) | apps/admin/src/server/actions.ts (`requestCode`) | When the limit for all emails is reached, the page says "Wait a minute.", but it can take much longer. | minor |
| pxwalk14 round 2, #4 | apps/admin/e2e/specs/4-phone-and-slow-line.spec.ts:62 | The test fails when the first item's name ends in "e". Fix: compare with the name before the key. | minor |
```
