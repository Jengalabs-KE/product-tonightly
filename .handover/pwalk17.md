# pwalk17: the closing walk of Plansy

Status: blocked

**The finish line, "no blocker or serious fault", is not met on `1c6f4ed8b` (`origin/oracle/stack-1224g-land`), nor on `origin/main` at `350d3fca9`.** One blocker and one major from the walks have no fix on either. The brief says to stop when that is so, so nothing was walked.

Ran as: the model kind the brief names, effort high as briefed. The name is left out, because this file goes into the repository.

## Why it stopped

Step 1: "If a fix of a blocker or major is missing: Status: blocked, stop." The note of 24 Dec says the fixes are in the stack. Two are not:

| Fault | What a person meets | Seen in the stack | Where the fix stands |
| --- | --- | --- | --- |
| **pwalk15 B3, blocker** | The founder cannot add a new staff member. No email comes for a new address, and no page shows an account ID. | `apps/admin/src/server/actions.ts:29` and the words on `apps/admin/app/(console)/staff/page.tsx` are unchanged | `pwfix-staffadd`: its branch says only "Status: started" |
| **pwalk15 M4, major** | In the activity log, ops sees codes in place of the names of other staff. | `apps/admin/src/server/data.ts:638` and the rule `staff_roles_read` are unchanged | No task or branch found |

`docs/OPEN-ITEMS.md` (lines 89 and 91) sets both for "before the public", not for the friends' test. They are staff pages, so no friend meets them. That may be why the note counts the fixes as in. The brief does not say so, and I did not want to guess.

## To decide

1. **Walk now** on `1c6f4ed8b`, with these two listed as open, "before the public". The first line of the report would then say "not met".
2. **Wait** until both fixes are in the stack, then start this task again.

My advice is 1 if the friends' test is close, and 2 if the closing report must say "met". With 1, pages that running tasks still change (see below) need another look later.

## Every blocker and major of the 16 reports

7 blockers and 86 majors, as each report counts them (the same fault in two reports is counted twice here).

How it was checked: for each fix branch, are the lines it added in the stack? Where lines differ, a later fix or a joining in stack-e, f or g replaced them, or a database step got a new number. The four renumbered steps I compared are the same line for line. **This shows the code is there. It does not show that the page works: that is step 3, not done.**

| Walk | Blockers and majors | Fix | In the stack | On main |
| --- | --- | --- | --- | --- |
| 1 | M1, M5 / M2 / M3, M4 | pwfix-pages / pwfix-areas / pwfix-map | yes | yes |
| 2 | M1 / M2 | pwfix-savelink / pwfix-askneeds | yes | yes |
| 3 | M1, M2 / M3, M4 | pwfix-resend / pwfix-planstates | yes | yes |
| 4 | M1, M3 / M2, M5 / M4 | pwfix-squareup / pwfix-nightfacts / pwfix-cantcome | yes | yes |
| 5 | M1, M2 / M3, M4 | pwfix-guestbill / pwfix-guestpages | yes | yes |
| 6 | **A (blocker)**, E, F, G / B, C / D, H, I, J | pwfix-mepage / pwfix-activity / pwfix-seentakes | yes | **no, only in the stack** |
| 7 | **B1 (blocker)**, M1 to M6 | none; parties are off by default, on purpose | not fixed; the switch is in | not fixed; the switch is only in the stack |
| 8 | A, B / C | pwfix-needs with its three fixes / pwfix-deletion | yes | yes |
| 9 | M1 to M4 / M5 / M6, M7 / M8 | pwfix-phoneoffline / pwfix-phonedays / pwfix-placescreen / pwfix-askhalal | yes | yes |
| 10 | M1, M5, M9 / M2, M3, M4 / M6, M7, M8, M10 | pwfix-phoneplan / pwfix-phonebooking / pwfix-phonenewplan | yes | yes |
| 11 | A, B / C | pwfix-squarephone and pwfix-squareup / pwfix-takeundo with its fix | yes | yes |
| 12 | A, B, C / D, E, F | pwfix-phonesettings / pwfix-phonedata | yes | **no, only in the stack** |
| 13 | M1, M2, M4 | pwfix-venueweb | yes | yes |
| 13 | M3 (blanks in the venue terms) | pwfix-venueterms: marked as a draft, and nobody can accept it. The blanks wait for the owner. | the door is shut | the same |
| 14 | **B1, B2 (blockers)** / M1, M2 / M3, M4 / M5, M6 / M7, M8 / M9 | pwfix-staff / pwfix-money / pwfix-history / pwfix-claims / pwfix-collections / pwfix-signin | yes (M5: the page now says plainly that the document cannot be opened) | yes |
| 15 | **B1 (blocker)** / **B2 (blocker)**, M1, M2 / M3, M5 | pwfix-pause / pwfix-takedowns / pwfix-consolefacts | yes | **no, only in the stack** |
| 15 | **B3 (blocker)** | pwfix-staffadd | **missing** | **missing** |
| 15 | M4 | none | **missing** | **missing** |
| 16 | M1 / M2, M3 | pwfix-sitepages / pwfix-sitepages and pxterms2 | yes | yes |

Seven faults were held back, because this repository is public: pwalk6 J, pwalk8 A, pwalk12 F, pwalk14 M6, pwalk15 B2, pwalk16 M2 and M3. For pwalk8 A, pwalk12 F, pwalk15 B2 and pwalk16 M2 and M3, the fixer's hand-over says the fault it fixed is not confirmed as the one the walker saw. **Please give a private way to pass on the walkers' details**, so that the walk can check them.

## Tasks named behind "AGAIN after"

**In the stack (14):** pf20m, pfw5m, pt3, pt4, pvlink, pxanyage, pxcalledoff, pxclosevote, pxneworg, pxnight2, pxrefresh, pxrep2, pxrules, pxterms2. For pxrefresh I went by the hand-over of stack-f; for the others I compared the lines.

**Not in the stack (17):**

| Task | What I found |
| --- | --- |
| pxagent2, pxanyage2 | Branch says only "started" |
| pxvenueage | Built. Its check found 1 major; the fix (`pxvenueage-fix1`) says only "started" |
| idecide-app | Built and finished on its branch, not landed |
| pkswipe | Built, reviewed with minors only, not landed (`oracle/pkswipe`) |
| pktilly | Built, not landed (`oracle/pktilly`). Its review, round 1, found 1 major |
| pf20l, pfgapm, pfp5, pfsrcm, pftakem, pm6, pvsrcm, pxdel, pxidec, pxvenue2, pxvoterules | No branch, commit or hand-over with this name on GitHub. Dropped, renamed, or not started: the orchestrator knows |

Some of what these were for may have been done under another name. For example, pwfix-guestpages fixes what pwalk5 left to pxidec.

## Done when

- Every open minor in a task, in the questions, or named as covered: **not done**, stopped at step 1.
- Every page on main in the table for each person who can reach it: **not done**.
- The first line says whether the finish line is met, and on which sha: done here. It is not met.
- `docs/quality/WALK-2026-12.md` and `docs/quality/WALK-FOR-FOUNDER-2026-12.md`: **not written**, because nothing was walked.

## Known limits

- No page was opened and no test was run. Everything above comes from reading the reports, the hand-overs and the code.
- Not covered by any part: a real phone, a real venue, joining by WhatsApp message.

## Line for STATUS.md

24 Dec 2026: the closing walk (pwalk17) stopped at its first step. The fix for adding staff (pwalk15 B3, blocker) and the one for staff names in the activity log (pwalk15 M4) are not in stack-g. Every other blocker and major outside parties has its fix in, or its door shut. Hand-over: `.handover/pwalk17.md`.

## Tasks for builders

Not written: this comes after the walk. Only one thing is missing already: **pwalk15 M4 has no task**. If `pwfix-staffadd` does not cover it, it needs its own.

## What is left

Steps 2 to 5 and both documents. The set-up works on a clean cloud machine: packages build, and the local database starts once its network is made by hand (pwalk14, set-up line 1).

## Founder said

Nothing beyond the brief.
