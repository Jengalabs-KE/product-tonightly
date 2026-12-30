# pxwalk14, the last short check: the one more repair

Reviewed commit: `97ba85e9f856e921957ce65cd566414d5a6f7c05` (branch `claude/pxwalk14-fix2-sfoydw`), against `fd7fbfad2` and main `c4c1100f9`
Blockers: 0
Majors: 1 (main has it too; the repair neither opened it nor made it worse)
Minors: 3

The major of round 2 is closed in the five searches it was found in. The three pickers of Editorial and Collections have a search of their own. It still has the same kind of fault, exactly as on main. By this check's own rule that is a major.

## 1. Is each finding closed by its own trigger?

I put 184 names of my own in a real database: short and common names, signs, quote marks, odd spaces, other alphabets, long names. Each had 30 names that hold it and sort before it, and 20,000 more places and events lay around them. Every search ran through the real web layer, as a member of staff.

| Search | Whole names not found, repair | Same, main |
|---|---|---|
| Places, and "Pause one venue" on Agents (the same search) | 1 of 184 | 40 |
| Duplicate box (its 10) | 2 of 184 | not counted |
| Events list | 1 of 184 | 20 |
| Takedown, places | 2 of 174 | 1 |
| Takedown, events | 1 of 174 | 14 |
| Takedown, things to do | 2 of the 173 that may be one | 1 |
| Editorial picker | 179 of 184 | the same code |
| Collections, places | 179 of 184 | the same code |
| Collections, events | 54 of 184 | the same code |

The one or two that the repair misses are the same two names, which hold a sign nobody can see (minor 1).

| Finding of round 2 | Closed? | How I know |
|---|---|---|
| Major 1, the whole name | yes in the five searches; the pickers are major 1 below | The table above. Seven names in a browser on all five pages: "The Den", "Garden", "Bar [Upper Hill]", "Rosa, Lila & Co.", "100%" and two more. A cut list says so |
| Minor 1, "Send again" fails | yes | Browser, with the email limit reached and with the service down: the box stays, also after a second press, and the code already held signs in. Another email whose send fails gets no code box |
| Minor 2 | not in this repair | It is with the owner |
| Minor 3 | not closed, has a true row | read |
| Minor 4, the "e" test | yes | First item renamed to end in "House": the new test passes, the old one fails |

## 2. Did the repair break or open anything?

| Question | Answer |
|---|---|
| A name main finds and this does not | Only the cases of minors 1 and 2. I also compared the two rules on 886 typed forms (whole, small letters, capitals, cut short, other quote marks), with no list cut |
| A bracket, comma or * that stood for any sign | It now finds only itself. "Bar (Upper Hill)" no longer finds "Bar [Upper Hill]". Meant, and in the hand-over |
| A sign that acts as a wild card | None, in the 886 forms |
| Slow on 20,000 places | No, see below |
| A right given or taken | None. No API file or database step. A member, a curator and a moderator each get as many rows, in the same states and with the same columns, as on main |
| Sign-in | Not weaker. The same calls and the same limits; the box stays only for the email that was already on the code step |

Speed, middle of three runs, on this machine, with 25,888 places, as many events and 7,133 things to do:

| Search | Repair | Main |
|---|---|---|
| Places | 82 to 95 ms | 81 to 86 ms |
| Events | 152 to 181 ms | 6 to 180 ms |
| Takedown (three lists) | 275 to 325 ms | 21 to 204 ms |

With 25,000 things to do, one read of that list took 650 ms. The database stops a read at 8 seconds.

## 3. Findings

### Major 1. The pickers of Editorial and Collections can not find a listing by its whole name
- Main too: yes, the same code. The branch has a row for it, as a minor.
- Where: `apps/admin/src/editorial/data.ts:66` (`searchPlaces`), `apps/admin/src/collections/data.ts:113` (`searchEvents`) and `:156` (`searchVenues`)
- Trigger A: a place "The Den", and 25 or more live ones in the same area (Editorial) or city (Collections) that hold "the den" and sort before it. Type "The Den": 25 rows, it is not there, nothing says the list is cut, and there is no box for an ID. Events: the same after 40 that start sooner.
- Trigger B: nothing else in the way. Type the whole name of a place with a bracket, comma, %, _, * or \ inside, such as "Rosa, Lila & Co.": not found, as the sign is turned into a space. 13 of my names in Editorial and in the places of a collection, 12 in the events. A part of the name without the sign finds it.
- What it costs: staff can not choose that place or event for a list. It does not touch takedowns, claims or corrections.
- How likely: how many real names are hit was not counted.
- Smallest fix: export `byName` from `src/server/data.ts`, use it in the three pickers when something is typed, and show a line when the list is cut.
- Tried: the fault yes, the fix no.

### Minors

| No. | file:line | Trigger and what happens | Smallest fix | Tried | Main too |
|---|---|---|---|---|---|
| 1 | `apps/admin/src/server/data.ts:123` (`GAP`) | A stored name holds the invisible sign U+FEFF, which can come in with a copied list. Inside a name ("Bom?Hall", with the sign for "?"), the copied name finds nothing. At the start, the name is not taken as whole and can fall out of a cut list. A part of the name finds it | Add `\ufeff\u200b` to `GAP` | fault yes; the pattern alone, yes | no for the first; the second in part |
| 2 | `apps/admin/src/server/data.ts:146-149` | A few letters differ between capitals and small in a way the new rule does not know. "ΝΙΚΟΣ" no longer finds "Νικος", and "straße" no longer finds "STRAẞE". Typed as stored, they are found | In the second read, keep names that only the plain search finds when no space or sign was typed, or a row | fault yes, fix no | no |
| 3 | `apps/admin/src/server/data.ts:146-149` | A very long pasted text makes the web address too long, and the search fails with an error: 1,000 plain letters, 450 Thai letters or 100 quote marks. 800, 400 and 60 are fine. No real name is near that | Cut the typed text at 300 signs | fault yes, on the local stack; fix no | no, at these lengths |

Also seen, no finding: when all three lists of the takedown are cut, the line reads "more places and events and things to do".

Tests: pass

```
Console, unit                         Test Files  32 passed (32)   Tests  371 passed (371)
Console, database                     Test Files  14 passed (14)   Tests  346 passed (346)
New tests on the old code, database   Tests  59 failed | 17 passed (76)    (as the hand-over says)
New tests on the old code, unit       Tests  6 failed | 365 passed (371)   (as the hand-over says)
Browser specs 1, 4 and 5              20 passed (1.6m)
Browser, own steps                    4 passed (33.8s), 1 passed (7.5s)
The "e" test, name ending in "e"      new: 1 passed; old: 1 failed
Types, lint                           exit 0, exit 0
```

"Old code" is d91ca23fc, the branch before the repair.

Red runs on the way, all from my own set-up: the first browser start asked for another browser version, one search run was too long for its time limit and was split, and lint failed only on my own scratch files.

Not checked:
- Browser specs 2 and 3, those of claims and collections, and the unit and database tests of claims and collections. The repair does not touch them.
- A production build, the console with the API switched on, the live sign-in service. The email limit and the outage were played by a small stand-in.
- Speed on the live database's machine.
- How many real names set off major 1.

Verdict: may it land: **yes**. What the repair was for is closed, and nothing staff need is worse than on main. The major left is in main today, whether this lands or not. It needs its own small repair, not another round here.

## Rows for docs/OPEN-ITEMS.md

The first row takes the place of the branch's row "pxwalk14-fix2 (main too)".

```
| pxwalk14 round 3, major 1 (main too) | apps/admin/src/editorial/data.ts (`searchPlaces`); apps/admin/src/collections/data.ts (`searchVenues`, `searchEvents`) | The pickers of Editorial and Collections have a search of their own. A place with a short, common name can be missing from the 25 shown (events: 40), with no word that the list is cut and no other way to choose it. A name with a bracket, comma, %, _, * or \ is not found by its whole name. Fix: use `byName` of `src/server/data.ts`, and say when the list is cut. | major |
| pxwalk14 round 3, #1 | apps/admin/src/server/data.ts (`GAP`) | A name that holds an invisible sign (U+FEFF) is not found by its whole name. Fix: add `\ufeff\u200b` to `GAP`. | minor |
| pxwalk14 round 3, #2 | apps/admin/src/server/data.ts (`byName`) | A few letters are not matched between capitals and small: "ΝΙΚΟΣ" does not find "Νικος", "straße" does not find "STRAẞE". Main finds them. | minor |
| pxwalk14 round 3, #3 | apps/admin/src/server/data.ts (`byName`) | A very long pasted text (about 1,000 letters) makes a name search fail with an error. Fix: cut it at 300 signs. | minor |
```
