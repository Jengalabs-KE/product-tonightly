# pxwalk14, check round 1 of 2

Reviewed commit: `2c7ea4757227f4ca880b03da0888787874bdd09e`, against main `d9959bbac`
Blockers: 0
Majors: 2
Minors: 9

Most of the work does what it says. No right was given or taken away: the files that hold who may do what, the reason asked for and the log are the same as on main. Two things the table calls mended are not. Both have a small fix that I tried.

## 1. The table, row by row

No row is lost: 37 in, 37 out. The counts add up (28 mended, 4 in part, 2 left, 2 closed before, 1 no longer true).

| Rows | True? | How I know |
|---|---|---|
| N1 | **no** | Browser: major 1. It works only until a wrong code is typed |
| N27 | **no** | Browser: major 2. The first choice is kept, but the second person can not read why |
| N18, "no longer true" | yes | Read: the place and event pages ask for a fresh answer each time, and a test on main holds it |
| N24, N32, "closed already" | yes | Read: both are on main, each with a test that names it. N24's test ran here |
| N5, N7, N14, N16, N19, N22, N28, N35, N36 | yes | Browser. N14 and N16 have small leftovers (minors 1, 3 and 5) |
| N12, N13, N15 | yes for places, events and series | Tests and browser. The queue's editor is not covered (minor 4) |
| N2, N3, N4, N6, N8 to N11, N17, N20, N21, N23, N26, N30, N31, N33, N34, N37 | yes | Tests and read. N9 has leftovers (minor 5) |
| N25, N29, "left" | yes | Each has its row |
| The seven of pxwalk15 round 2 | yes | Tests and read. The search fix has one side effect (minor 6) |

## 2. Majors

### 1. After one wrong code, "Use another email" and "Send again" do not work
- Severity: major. `apps/admin/app/sign-in/SignInForm.tsx:9-15`
- Trigger: ask for a code for address A. Type a wrong code. Press "Use another email", give address B, ask for a code.
- What happens: a code goes to B. The page says "Code sent to A" and "That code is wrong or has expired". It then checks B's code against A, so B can not sign in with a code until a reload. "Send again" after a wrong code does send, but the page still shows only "That code is wrong or has expired".
- Why: the answer to the last code always wins over the newer answer to "send".
- Smallest fix: keep one state for both steps, so that the newest answer is shown (one `useActionState` that calls `verifyCode` when the form holds a code, else `requestCode`). Add a test that starts from a wrong code: today's test has none.
- Tried: yes, fault and fix, in a browser. Main too: no. Main has no such buttons.

### 2. The second of two people who sort one place is not told
- Severity: major, as the hand-over and the new row both say the second person is told. `apps/admin/src/server/actions.ts:120`
- Trigger: two people open Categories. The first sorts a place. The second then presses Accept or Save on the same place.
- What happens: "Someone else has sorted this place already." is on the screen for 72 to 78 thousandths of a second (three tries). Then its row goes, and the message with it. The second person sees the same as before this work: the row just goes.
- Why: the line that refreshes the page also removes the row that holds the message.
- Smallest fix: take out `revalidatePath("/categories")` there. The message already asks for a reload.
- Tried: yes, fault and fix, in a browser. With the fix the message stays (three tries). Main too: the silence is. On main the second choice also replaced the first, and that part is mended.

## 3. Minors

Minors 1, 6, 8 and 9 also show words that are not fully so. I kept them as minors: each needs a rare case, none stops the work, and 8 is on main too. If the rule is to be read to the letter, take them into the same fix round.

| No. | file:line | Trigger and what happens | Smallest fix | Tried | Main too |
|---|---|---|---|---|---|
| 1 | `apps/admin/src/lib/history.ts:35`; `apps/admin/src/server/data.ts` (`placeDetail` reads 20 version rows) | A place with more than 20 version rows (about 7 edits). The oldest line shown is made from part of an edit, so it can leave a fact out. Seen: "Changed: phone" for an edit of address and phone | When 20 rows came back, leave out the oldest group | fault yes, fix no | no: main names no facts |
| 2 | `apps/admin/src/lib/hours.ts:86` | The venue has a special day. Staff correct the week. The venue then takes the special day away. It stays on the place, because the staff save copied it | Do not copy the special days: the database adds other sources' days itself. First decide what happens to special days staff gave | fault yes, fix no | only if a person typed them in the code box |
| 3 | `apps/admin/app/(console)/places/[id]/page.tsx:30` | Hours are now typed as lines, so staff can no longer add, change or take out a special day, or empty the hours. The code box could | A row, or a small box for special days | read | no |
| 4 | `apps/admin/src/components/QueueBench.tsx:83-94`; `apps/admin/src/lib/fieldcheck.ts:31` | A queue item now shows "Stays", but the edit box still wants the code. Typing the word shown is refused with database words in the local set-up; the API says only "That value is not allowed." The same for status, how to book and kind of change | Lists in the queue's editor, as on the place page | fault yes, fix no | in part: main showed the category's code |
| 5 | `apps/admin/app/(console)/places/[id]/page.tsx:45`; `apps/admin/app/(console)/categories/page.tsx:71` | Code words left: a place's kind when it is stored with underscores, special days and other lists shown as code, and "now: hospitality" on Categories | Use the same words helper there | read | yes |
| 6 | `apps/admin/src/server/data.ts:115` | A name stored with two spaces is not found when it is copied whole: "No place matches." Main finds it. A name typed with one space was not found on main either | Let a run of spaces stand for any signs (`%`) | fault in a browser; the fix as a query only | no |
| 7 | `apps/admin/app/(console)/places/[id]/page.tsx:62` | "Find the duplicate by name" shows at most 10 and does not say so. Seen: 10 shown of about 30 that match | "These are the first 10. Type more of the name." | fault yes, fix no | no |
| 8 | `apps/admin/src/server/actions.ts:34` | "Send again" too soon after the last one: the sign-in service refuses, and the page still says an email is on its way. The wait is set in the service | A line by the button: a new one can be asked for after a minute. Do not show the refusal itself: it would tell who has an account | the refusal yes, the words read | yes, after a reload |
| 9 | `apps/admin/src/server/actions.ts:121` | A place that left the list another way (removed, or sorted by the job) also reads "Someone else has sorted this place" | "This place is no longer waiting." | read | no |

## 4. Who may do what

- The actions, their roles, the reason asked for, the API and the database are not in the change. Nothing is less strict.
- Every new check sits after the staff check and before the same call as before. It can only refuse more.
- Calling an event off: "no" to the question sends nothing; "yes" without a reason is refused; with a reason it is saved. The log holds who, the role, the reason and the status before.
- Merging a duplicate found by name: no reason, nothing sent. With one, it asks, merges, and the log holds the reason and both records.
- The browser specs held each role to its own screens, and a member out.

## 5. The words

Plain, and so, apart from the majors and minors 1, 8 and 9. I checked these against the code: "it is cancelled by the organiser" (the website says so), "these are the first 50 by name", "a day you leave out keeps its hours", "changes on this page are for this date only", and that the website shows no promise line and no check dates for a published collection. The place page's hours are read by the website and the phone app in the shape the console saves.

## 6. The tests

New tests without the change, with the new helper files kept: 46 fail, 15 pass. The 15 are 10 older search cases, 4 tests of the new helpers, and one that checks that a right value is still sent. The older tests that changed (claim trail, place history, a collection rule) expect the new words in place of the codes. The first and third also refuse the old code, so none is weaker. No test holds the two majors.

Tests: pass

```
API staff tests, fresh database        Test Files  6 passed (6)    Tests  139 passed (139)
API, near the staff actions            Test Files  6 passed (6)    Tests  85 passed (85)
Console, unit and database             Test Files  43 passed (43)  Tests  635 passed (635)
Venue claims                           Test Files  2 passed (2)    Tests  58 passed (58)
Collections                            Test Files  7 passed (7)    Tests  100 passed (100)
Browser specs, main                    20 passed (2.0m)
Browser specs, claims                  4 passed (9.9s)
Browser specs, collections             5 passed (22.0s)
Production build                       exit 0
Types and lint, console                exit 0, exit 0
New tests without the change           Test Files  4 failed (4)    Tests  46 failed | 15 passed (61)
```

The first start of the main browser specs stopped at once: the browser it looks for was not on the machine. With the machine's own browser named in a config that is not committed, all passed. The hand-over counts 8 API files and 170 tests but does not name them, so my choice of files may differ.

Not checked:
- The console with the API switched on, and a production build in a browser. The browser checks ran on the development server with the local stand-in.
- A real second step with an authenticator app, and whether the founder can add one with the service's own tools, as the new sentence says. The repository says it is the founder's step but not how.
- The light theme by eye, and the public pages in a browser.
- How many real names hold two spaces.

Verdict: may it land: **no**. Mend majors 1 and 2, each with a test, then check only those two. The minors can go in as rows.

## Rows for docs/OPEN-ITEMS.md

If major 2 is mended, the row "walk, staff pages (N27)" is true and stays as it is. Minor 9 can go with that fix.

```
| pxwalk14 round 1, #1 | apps/admin/src/lib/history.ts:35; apps/admin/src/server/data.ts (`placeDetail`) | The oldest line of a place's long history can leave out a fact that changed, because only 20 version rows are read and an edit writes several. Fix: leave out the oldest group when 20 rows came back. | minor |
| pxwalk14 round 1, #2 | apps/admin/src/lib/hours.ts:86 | A staff correction of the hours copies the venue's special days, so a day the venue later takes away stays. Fix: do not copy them; first decide what happens to special days staff gave. | minor |
| pxwalk14 round 1, #3 | apps/admin/app/(console)/places/[id]/page.tsx:30 | Staff can not add, change or take out a special day, or empty the hours, now that hours are typed as lines. | minor |
| pxwalk14 round 1, #4 | apps/admin/src/components/QueueBench.tsx:83; apps/admin/src/lib/fieldcheck.ts:31 | The queue shows category, status, how to book and kind of change in words, but its edit boxes want the codes. Fix: lists, as on the place page. | minor |
| pxwalk14 round 1, #5 (main too) | apps/admin/app/(console)/places/[id]/page.tsx:45; apps/admin/app/(console)/categories/page.tsx:71 | Code words left: a place's kind, special days and other lists, and the category on Categories. | minor |
| pxwalk14 round 1, #6 | apps/admin/src/server/data.ts:115 | A name stored with two spaces is not found by its whole name. Fix: let a run of spaces stand for any signs. | minor |
| pxwalk14 round 1, #7 | apps/admin/app/(console)/places/[id]/page.tsx:62 | The search for a duplicate shows 10 at most and does not say so. | minor |
| pxwalk14 round 1, #8 (main too) | apps/admin/src/server/actions.ts:34 | A code asked for again too soon is not sent, but the page says it is on its way. Fix: say by the button that a new one can be asked for after a minute. | minor |
| pxwalk14 round 1, #9 | apps/admin/src/server/actions.ts:121 | A place that left the list another way also reads "Someone else has sorted this place". Fix: "This place is no longer waiting." | minor |
```
