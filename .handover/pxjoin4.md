# pxjoin4: two checked pieces joined, their small findings, the run of the whole

Status: finished
Ran as: the model class and the effort (medium) that the brief set. No helpers.
Start: `origin/main` `db6d0bc89`. It had not moved at the end.

One phone test was red in the whole phone run. It is red now and then on main too (see "Red tests").

## What changed

| Commit | What |
| --- | --- |
| `bfca320` | pxterms joined (`4dda6246a`), one commit |
| `b89b1b0` | pxrows3 joined (`bba0c5f7a`), one commit. After it the tree was compared with git's own join of both branches: the same, but for this file |
| `bc5a883` | The two check reports, in `.review/` |
| `d83678b`, `261b714` | Small findings of pxrows3. The second only puts a new store on the list of what goes with the person; it was missed in the first |
| `8cab64d` | Small findings of pxterms3 |
| `a64341c` | One older web test, see "Older tests" |
| the rest | `docs/OPEN-ITEMS.md`, `STATUS.md`, this file |

What git does not show, between the two pieces: only the invite page (pxterms3, 5), closed here. The step that is not opened twice (pxrows3) and the new question at the opening fit together.

## The findings

| Finding | What it does now | Test |
| --- | --- | --- |
| pxrows3 1 | The latest question, when stopped, says only "Stopped.". A question with a newer one after it keeps its old words, as the report says | `tillyStopsRunning.test.tsx`, page and sheet |
| pxrows3 2 | An answer cut short is not kept for others: by a no, by a record that cannot be read, and also when the person went away meanwhile (turning Tilly off on the phone does that) | `services/agents/test/finder.test.ts` |
| pxrows3 3 | Of two quick changes the page shows the newer | `session.test.ts` |
| pxrows3 4 | Held time answers stand only for the same day and times | `pxrows.test.tsx` |
| pxrows3 5 | The dropped copy does not come back, in both cases of the report | `pxrows.test.tsx`, two tests |
| pxrows3 6 | No circle for an account that waits to be deleted, also when it has no name | `follow.test.tsx` |
| pxrows3 7 | An answer made for somebody signed out is not given to a member | `finder.test.ts` |
| pxrows3 8 | Only the count: one line. The other half is left, as the report says | `finder.test.ts` |
| pxterms3 1 | A late answer is noted and counts from the next opening, phone and web | `termsAsk.test.tsx`, `terms-check.test.tsx` |
| pxterms3 2 | No name: moved at once on the web. With a name and no record noted: the loading page while the server is asked, on the web and on a phone page that opens without the start screen | the same two, and `rootStack.test.tsx` |
| pxterms3 5 | The invite page asks before Follow is offered | `follow.test.tsx` |
| pxterms3 6 | One limit of 3 seconds around the code of the step and the question. After it, what the browser noted decides | `link-terms.test.tsx` |
| pxterms3 3, 4 | Not done, as the brief says: a row in `docs/OPEN-ITEMS.md`, "before the words of the terms change" | |

New tests without their change: all red. For most the source files were put back to the commit before; for the tests that hold a limit of the new rule (the privacy page, the open pages of the phone, no move in the same opening) that one condition was taken out.

## Older tests

None weaker, none skipped.

- **The old rule of pxterms3 finding 1:** "a slow answer holds nobody up for long, and does not count when it comes", in `termsAsk.test.tsx` and `terms-check.test.tsx`. It now says that the answer counts from the next opening.
- **`apps/web/app/(consumer)/sign-in/sign-in.test.tsx`**, "a page can show its own no-account view instead": red in the first whole web run, because its made-up person had nothing noted and now sees the loading page first. The person has a record noted now. What the test expects is the same.
- `tillyStopsRunning.test.tsx` expects one thing more. The list in `onePersonStores.test.ts` has the five new stores. The stand-in session of `follow.test.tsx` says who is signed in.

## The run

One after the other. The phone app had nothing beside it (the database was paused).

    phone, whole                         Test Files  1 failed | 193 passed (194)   Tests  1 failed | 3083 passed | 2 skipped (3086)
    web, whole, first run                Test Files  1 failed | 231 passed (232)   Tests  1 failed | 3113 passed (3114)
    web, whole, after the test's repair  Test Files  232 passed (232)              Tests  3114 passed (3114)
    services/agents, whole               Test Files  61 passed (61)                Tests  2901 passed (2901)
    contracts, whole                     Test Files  30 passed (30)                Tests  378 passed (378)
    API: terms, privacy, no-leak, plans, auth, consent rules, route table, coverage, cost map
                                         Test Files  48 passed (48)                Tests  827 passed (827)
    API: ask                             Test Files  20 passed (20)                Tests  191 passed (191)
    API: consents                        Test Files  1 passed (1)                  Tests  31 passed (31)
    API: people, night, cost map         Test Files  3 passed (3)                  Tests  23 passed (23)
    cost map in services/agents          Test Files  2 passed (2)                  Tests  61 passed (61)
    types: contracts, agents, API, web, phone    exit 0
    lint: the 49 changed code files              exit 0
    web page size                        67 measured, 0 over 300.0 KB; biggest the plan page at 299.7 KB (limit not raised, 0.3 KB left)

The API runs had a fresh database of 169 migrations, made anew before ask and consents. After the phone, agents, contracts and first API runs only one web test file and documents changed.

## Red tests

- **Phone, `tillyStaysOpen.test.tsx`, "says when the answer could not be saved, and the question still waits".** This work does not touch that file. Alone it is green, 6 of 6. On a busy machine it was red once in 48 runs on main's code and once in 48 here. Likely cause, by reading: the test taps a second time while the button is still busy with the first. Not repaired; a row in `docs/OPEN-ITEMS.md`.
- **Web, `sign-in.test.tsx`:** caused by this work, repaired, see "Older tests".

## Done when

- The two joins and the fixes stand in commits of their own: yes. pxrows3 has a second, one-line commit.
- Each finding is closed with its test or named as left: yes, above.
- The counts are in the hand-over: yes.
- Pushed, and no test runs any more: yes.

## What must stay true

- Never a yes that nobody gave: only a plain yes from our server is noted, late or not. Nothing new is recorded.
- Nobody locked out: every wait ends after 3 seconds, and the page opens.
- Nothing goes out after a recorded no: the looks from pxrows3 are unchanged.
- Never one person's data on another's page: a late answer for somebody who left is dropped, and the new stores go with the person.

## Known limits

- On a plan or party link, somebody who left the terms step is let through once if the code of the step does not arrive within 3 seconds. The next opening asks. That comes with one limit around both.
- If the server's answer comes after a link has opened, and the person then goes on to a page that needs an account without a new page load, they can be asked there. That page is not drawn first, so nothing typed is lost.
- On the phone the page can show for a moment before it is covered, while the phone reads its own note.
- Somebody signed out no longer gets the fuller answer that a member's question left behind. The two are kept apart.
- Not seen on a real phone or in a real browser.

## What is left

- Rows: "pxterms3 round 1, #3 and #4", "pxrows3 round 1, test" (the look before the deep search, which is off), "pxjoin4" (the unsteady phone test).
- "pxneeds round 2, #3" may be closed already, as the pxterms3 report says. Left for whoever lands this to decide.
- A phone check: the covered page on a slow connection, also with a screen reader; the stopped question.
- Order at landing: the API, the website, then a new phone build. No database step, no switch.
