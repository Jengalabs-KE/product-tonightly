# pxjoin4, check round 2 of 2: the two joined pieces and their small fixes

Reviewed commit: `acbd9c0e1`, against `origin/main` `db6d0bc89` (looked up again at the end: main has not moved).
Blockers: 0
Majors: 0
Minors: 5 (3 from this work, 1 that main has too, 1 in a step that is switched off)
Tests: pass
Verdict: may it land: **yes**

The checker did not write this work. Report only: nothing was fixed. "Tried" means a throwaway test or a trial change with made-up people; none is committed. The repository is public, so triggers are in general words.

Take finding 1 along when landing: it is one line, and what it cures is a page that stays covered.

## Findings

1. **[minor] On the phone the loading page can stay until the app is closed.** `apps/mobile/src/features/onboarding/terms.ts:132` (`setAsking(userId, true)`). New here; main has no such page.
   - Trigger, in general words: a sign-in ends in the very moment in which the phone reads its own note about the terms, and the same person signs in again without closing the app.
   - What happens: the mark "being asked" is set after everything of that person was cleared, so nothing takes it off. Tried: the page was still covered 4 seconds after coming back. Closing and opening the app cures it. Nothing is lost, noted or sent.
   - Why it is not a major: the moment is three short reads on the phone, once for each opening, and only for somebody with nothing noted. With five realistic speeds of phone and connection it did not happen once. It took a read that was held on purpose.
   - Smallest fix, tried: `if (current()) setAsking(userId, true);`. After it the page is free, and the 31 tests of `termsAsk.test.tsx` stay green.

2. **[minor, test] Half of "not kept for others" has no test.** `services/agents/src/finder/router.ts:532`. New here.
   - With `if (!cut)` taken out on the "nothing found" answer, all 26 tests stay green. The other half (`:560`) has its test.
   - The code itself is right. Tried: a "nothing found" answer cut short was not given to the next person, and that person's whole answer was kept.
   - Smallest fix: one more case in the list of `finder.test.ts`, with an ask that finds nothing.

3. **[minor] The covered page on the phone hides only what is seen.** `apps/mobile/src/shell/RootLayout.tsx:158`. New here. By reading only.
   - For up to 3 seconds the page underneath is still there for Android's screen reader (`accessibilityViewIsModal` is for iPhones), and a page that opens the keyboard by itself can still take letters.
   - Smallest fix: hide the pages underneath from the screen reader while the cover is up, and close the keyboard when it comes. Look at it on a real phone first.

4. **[minor] An answer made after one person's daily web limit is given to others.** `services/agents/src/finder/router.ts:423`, `:560`. Main has it too.
   - Tried: the next person who asked the same got the poorer answer, with "You have used today's live web searches", which was not true for them.
   - It is the same kind as pxrows3 finding 2, with another cause. It holds nothing about the first person.
   - Smallest fix, not tried: count a personal limit (day or month) as cut short as well.

5. **[minor, before the deep search is switched on] Going away before the deep search does not count as cut short.** `services/agents/src/finder/router.ts:445`. Main has it too. By reading only.
   - The mark is taken before the web step. Somebody who leaves during that step skips the deep search, and the shorter answer is kept.
   - Nobody can reach it today: the deep search is off.
   - Smallest fix: look at the signal again there. It belongs to the row "pxrows3 round 1, test".

## 1. The join

- **Exact.** The join was made again from `db6d0bc89`, `4dda6246a` and `bba0c5f7a`, with git alone and no clash. Under apps, packages, services, supabase and tests it is the same as `b89b1b0cd`, file for file. In the whole tree only `.handover/pxjoin4.md` is more.
- Both pieces changed one file, `docs/OPEN-ITEMS.md`.
- No change to the database, the packages list or the workflows.

What git does not show:

| Where they meet | Result |
| --- | --- |
| Opening of the phone app | The start screen asks first and then goes on once. No cover on the start screen, the steps or Settings. A page opened without the start screen is covered, then free or on to the terms step |
| Terms step | A step that is open is not opened a second time, also with the new question. Keeping an account that waited to be deleted asks once |
| Invite page | Follow is not offered until the answer is there. A record: Follow. None: "Sign in to follow". An account that waits to be deleted does not go round in a circle |

The files in which they meet were run: phone 4 files, web 7 files, all green (counts below).

## 2. The small fixes, line by line

Each does what the report asked and nothing more. 19 changes were taken out one at a time: 18 of 19 red, each in its own test. The one that stayed green is finding 2.

| Fix | Trigger gone | Taken out |
| --- | --- | --- |
| pxrows3 1: only "Stopped." | yes | red (2) |
| pxrows3 2: not kept, with places / nothing found / person gone | yes / yes / yes | red (2) / **green** / red (1) |
| pxrows3 3: the newer of two changes | yes | red (1) |
| pxrows3 4: time answers for the same times only | yes | red (1) |
| pxrows3 5: the dropped copy stays away, both cases | yes | red (1) / red (1) |
| pxrows3 6: no circle | yes | red (2) |
| pxrows3 7: apart for members and visitors | yes | red (1) |
| pxrows3 8: no count after a no | yes | red (1) |
| pxterms3 1: late answer counts from the next opening, phone / web | yes / yes | red (1) / red (1) |
| pxterms3 2: web loading page / no name goes at once / phone cover | yes / yes / yes | red (3) / red (1) / red (1) |
| pxterms3 5: the invite asks first | yes | red (2) |
| pxterms3 6: one limit / nobody taken off an open link | yes / yes | red (1) / red (1) |

pxterms3 3 and 4 are left on purpose. Their row is right.

## 3. The three that can hurt

**A late answer that is noted.** Tried after the 3 seconds, each with a yes and a no from the server, on the phone and on the web:

| Meanwhile | Result |
| --- | --- |
| The person ticked | The tick stands |
| The person signed out | Nothing is noted |
| Somebody else signed in | Nothing is noted for either. The next person's page waits for their own answer, not for this one |
| The person is typing (web) | The page and the text stay, also after the page is drawn again |
| Another tab noted a no (web) | The page in use stays |

Only a plain yes from our server is noted as a yes, as before. Nothing is recorded by any of it.

**The loading page.** With no answer, and also when the renewal of the sign-in never answers, the page opens after about 3 seconds, phone and web. On the web nothing can be typed before, so nothing is lost. The one exception on the phone is finding 1.

**An answer that is not kept.**

| First question | The next person who asks the same |
| --- | --- |
| Cut short by a no | Gets a whole answer, and that one is kept |
| Whole, with a yes that stands | Gets the kept one, as before |
| By a visitor | A visitor gets the kept one, a member a whole one |

## 4. The counts of the hand-over

- **Complete, and they add up.** Phone: 3035 on main, 27 and 14 from the two pieces, 10 new: 3086. Web: 3056, 43, 4 and 11: 3114. Agents: 2897 and 4: 2901.
- **On the last code.** After the phone, agents, contracts and API runs only one web test file and documents changed. The whole web run was made again after that file.
- **No test skipped or weakened.** The number of skipped tests is the same as on main. The one changed rule ("does not count when it comes") changed because the fix asks for it, and now says more. `sign-in.test.tsx` expects the same as before.
- The unsteady phone test (`tillyStaysOpen.test.tsx`) is told openly and has its row.

Run here, once, on `acbd9c0e1`:

    phone, the 6 changed test files              Test Files  6 passed (6)   Tests  130 passed (130)
    web, the 4 changed test files                Test Files  4 passed (4)   Tests  93 passed (93)
    services/agents, finder.test.ts              Test Files  1 passed (1)   Tests  26 passed (26)
    phone, 4 files where the pieces meet         Test Files  4 passed (4)   Tests  110 passed (110)
    web, 7 files where the pieces meet           Test Files  7 passed (7)   Tests  130 passed (130)
    types: phone, web, agents                    exit 0
    lint: the changed files of all three         exit 0
    own cases, not committed: phone 8, web 10    all passed

Not checked:
- The whole runs, the API tests and the web page size (299.7 of 300 KB by the hand-over). They were not repeated, as the brief says.
- How often the unsteady phone test is red.
- A real phone, a simulator or a browser. The pages were drawn in a test page only.
- The two pieces by themselves (checked before).
- pxjoin4's own known limits were read, and they are true to the code. They were not tried one by one.

## Rows for docs/OPEN-ITEMS.md

```
| pxjoin4 round 2, #1 | `.review/pxjoin4-r2.md`; apps/mobile/src/features/onboarding/terms.ts (`askApi`) | The loading page can stay until the app is closed, when a sign-in ends in the moment the phone reads its note and the same person comes back. Very rare. Fix, tried, one line: set the mark only while the question is still the current one. | minor |
| pxjoin4 round 2, #2 | `.review/pxjoin4-r2.md`; services/agents/test/finder.test.ts | That a "nothing found" answer cut short is not kept for others has no test. The code is right. | test repair |
| pxjoin4 round 2, #3 | `.review/pxjoin4-r2.md`; apps/mobile/src/shell/RootLayout.tsx | While the page is covered (3 seconds at most), Android's screen reader and an open keyboard can still reach the page underneath. By reading: look on a real phone first. | minor |
| pxjoin4 round 2, #4 | `.review/pxjoin4-r2.md`; services/agents/src/finder/router.ts | An answer made after one person's daily web limit is kept and given to others, with a line that is not true for them. Older than this work. Fix, not tried: do not keep it. | minor |
| pxjoin4 round 2, #5 | `.review/pxjoin4-r2.md`; services/agents/src/finder/router.ts (before level 3) | Before the deep search is switched on: an answer that skipped it because the person left is kept for others. Close with "pxrows3 round 1, test". | before the deep search |
```
