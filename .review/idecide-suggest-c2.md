Round: 2 (check of the first fix)
Findings: 11
Blockers: 0
Majors: 0
Minors: 11 (3 new, 8 still open from round 1)
Tests: pass for this branch. One web test fails in the full run, and it fails the same way on main without this branch (see Tests).

Checked: `idecide-suggest-fix1-dzdc6w` at `32d72743f`, merged locally (not pushed) with `origin/main` at `11a3e8cd56ae112c7ede3b66183d34f8dbf7ed05`. No conflict.
Reviewer: a session that wrote none of this code. Made-up data only. "Seen" means it was run on the merged code with a real local database; "read" means it was found by reading.

Verdict: both majors are closed. Nothing found that the fix broke. Its database step number is free. Ready to land; the feature stays off in production.

## Are both majors closed?

**Major 1, the next organiser read words that were not meant for them: closed (seen).** The words go in the same step that changes the organiser, whoever makes the change.

| Case | Result |
| --- | --- |
| The organiser leaves; a co-organiser takes over | Reads nothing, hidden texts included |
| The organiser leaves; a plain member takes over | The same |
| The organiser is the last one and leaves | The plan is called off, the words are gone |
| The organiser's account is deleted, a member stays | The words are gone, the member is refused, no new text is taken |
| A text was reported before the change | The desk keeps its copy. The new organiser does not see it |
| The new organiser uses the ID of an old text | "Not found" |
| Other plans; a change that leaves the organiser as they are | Words kept |

**Major 2, neither limit held after a guest's row had gone: closed (seen).** Both counts are now kept per plan, with nothing about who.

| Case | Result |
| --- | --- |
| Guests type, delete their data and join again | The 41st text on the plan is refused |
| 12 guests send at the same moment with 5 left | Exactly 5 taken. A refused text costs the guest nothing |
| Guests join and delete their data, or are removed | The 21st join in the hour is refused. Also on a plan that is not "I decide" |
| A join that fails because the plan is full | Not counted |
| 26 join at once | Exactly 20 |
| "Delete my data" | Deletes the same things as before. No guest ID is kept |

The new tests do catch the faults. With all three old faults put back: `Tests  5 failed | 23 passed (28)`.

Round 1 minor 8 (a guest could type to nobody) is closed too.

## The database step's number

`20261224000500` is free. It comes after main's last step (`20261224000100`), and no pushed branch uses it. The nearest is `20261224005000` on `oracle/pt3a`.

- All steps build from zero in this order.
- It can be applied twice. It also applies on top of the first build's step (`20261223220000`). One old trigger then stays behind; it does the same deletion, so it does no harm.
- It replaces the whole nightly clean-up and the whole list of what can be reported. Today's copies equal main's plus its own lines. No other pushed branch replaces either. Look again at landing.

## Minors, new

1. [minor, seen] `packages/contracts/src/i-decide.ts:86`, `apps/api/src/modules/plans/i-decide-words.ts:61`. **One person can use up a plan's 40 texts, and then the box is closed for everyone, for good.** The organiser cannot open it again; a new link does not either. Another time and another place still work, so it fails on the safe side. For Nilay, with the number itself: is 40 right, and should a new link start the count again?

2. [minor, seen] `apps/api/src/modules/plans/i-decide-words.ts:41`. **A text sent at the moment the organiser changes can reach the new one.** The page still names the old organiser until it refreshes, every 15 seconds. In 6 tries with both at once, 3 texts landed after the change. Older texts were never readable. The fix's hand-over names this. Smallest fix: the page says which organiser it showed, and the API refuses with "the organiser changed" when that is no longer true.

3. [minor, read] `apps/web/app/(guest)/_components/guest/IDecideGuest.tsx`, `SuggestFields`. **If the plan reaches 40 while a guest is typing, their text disappears and a search for a place takes its spot.** The reason shows only if they had pressed Send, and higher up the page. Smallest fix: keep the text on the page with one line that says why it cannot be sent.

## Minors still open from round 1

The numbers are round 1's. The fix left them on purpose. None is worse than it was.

- 3: the organiser can act on a text, not on the person.
- 4: a text that changed a moment ago cannot be reported.
- 5: "or when you delete it" stops being true on the page two days after the plan.
- 6: a reported phone number is kept for 3 years, and staff cannot take it out.
- 7: the desk can only close these reports.
- 9: `docs/legal/19-tester-privacy-check.md` still says a link guest has no "delete me" button.
- 10: joining characters are taken out of some scripts and emoji.
- 11: if the list cannot be read, the organiser sees nothing at all.

Close 5 and 6 before the feature is turned on.

## Not counted

- **Main, a test that fails:** `apps/web/src/consumer/test/pf27fix.test.tsx`, "a refused refresh clears kept plans and opened links". It waits a fixed, very short time for the page to settle. It passed 3 times out of 3 alone, and failed in both full runs here. On main alone it failed too, with a second test in the same file. This branch does not touch the file.
- **Main:** after a change of organiser, the new organiser's first name shows on the link although only the first one agreed to it. Named in round 1, not part of this fix.
- **At landing:** the title of one merge commit in the first build (`511516a0b`) carries a branch name that rule 8 does not allow. Landing as one commit leaves it out.

## Tests

On the merged code.

| What | Result |
| --- | --- |
| Type checks: contracts, api, web, admin | clean |
| Lint, changed files of the same four | clean |
| Contracts, whole package | `Test Files  25 passed (25)`, `Tests  354 passed (354)` |
| API, whole package, part 1 of 3 | `Test Files  47 passed (47)`, `Tests  569 passed \| 1 expected fail (570)` |
| API, part 2 of 3 | `Test Files  46 passed (46)`, `Tests  541 passed \| 9 expected fail (550)` |
| API, part 3 of 3 | `Test Files  1 failed \| 45 passed (46)`, `Tests  1 failed \| 655 passed (656)` |
| API, the file that failed (`cost-map`), alone, 3 times | `Tests  1 passed (1)` each time. It had passed its 5-second limit (5,042 ms) while other suites ran beside it |
| Web, whole package, twice | `Test Files  1 failed \| 146 passed (147)`, `Tests  1 failed \| 2303 passed (2304)` both times |
| Web, the file that failed (`pf27fix`), alone, 3 times | `Tests  49 passed (49)` each time |
| Web, whole package, main without this branch | `Test Files  1 failed \| 146 passed (147)`, `Tests  2 failed \| 2252 passed (2254)`, the same file |
| Web first-screen check | `First screens: 63 measured, 0 over 300.0 KB; biggest /me at 298.7 KB.` |
| Admin, unit | `Test Files  16 passed (16)`, `Tests  126 passed (126)` |
| Admin, database | `Test Files  8 passed (8)`, `Tests  154 passed (154)` |
| Database, all 69 files | 5623 ok, none failed |
| Browser walks on the real API, phone and laptop: typed words, "I decide", my-data, guest page | `32 passed (1.1m)` |
| Own checks (not kept) | `Test Files  1 passed (1)`, `Tests  7 passed (7)` |

Not run: the phone app's tests (not changed here), and the web walks outside the guest page.
