# pvwords: honest-words check (pbp12), open minors 1 and 2

Status: finished

Run as: the model named in the brief, effort medium.

## Checked on main first
Both findings were still true on main. `copylint.py text "Uko na saa moja tu"` passed, and
"Baa itafungwa kwa siku mbili kwa ukarabati" was refused. Nothing was skipped.

## What changed
- New level `ask` in `ops/tools/copylint.py`: the line is listed under "ASK A PERSON", the scan and the
  `text` command fail, and a `copylint-ok: <reason>` waiver clears it. The summary line now ends ", N to ask".
- Item 1, "only one hour" written "saa":
  - refused when words after it show a countdown (an action such as kuorder, kulipa, kuamua, or "kabla");
  - allowed when a time of day follows, or the text says another hour is taken or full;
  - otherwise sent to a person ("Uko na saa moja tu").
  - English "You have only one hour" (to book, to decide, left, or at the end of a line) is refused; it passed before.
- Item 2, closure notices with "funga/fungwa kwa":
  - allowed when a closure reason is given (ukarabati, usafi, repairs, sensa and so on) and no selling words;
  - sent to a person for a place with no reason, or a reason beside selling words;
  - refused for an offer or booking, or with no place and no reason.
  - "baada ya" and "ndani ya" forms are refused as before.

One commit per item.

## Shared files changed
`ops/tools/copylint.py`, `ops/tools/copylint-words.csv` (four new rows, one row narrowed),
`ops/tools/tests/test_copylint.py`. `brand/social/check.py` reads the same list and refuses `ask` lines too.
`opscheck.py` and the source register were not touched.

## Tests (only these; the full suite was not run)
Failed first: item 1 "Ran 53 tests", "FAILED (failures=16)"; item 2 "Ran 55 tests", "FAILED (failures=12)".
After:
- test_copylint.py: "Ran 55 tests in 12.952s", "OK"
- test_opscheck.py (it reads the word list): "Ran 62 tests in 0.337s", "OK"
- copylint.py words: "copylint words: 117 words (en 60, sw 57), 0 problems"
- copylint.py scan: "copylint: 1722 files, 31 banned, 49 held, 0 waived, 0 to ask"; the same hits as before the change
- opscheck.py validate: "OK: 10 data files checked, 0 problem(s)"
- brand/social/check.py: "proof: 75 app words and claims, 12 colours, 0 problems", "All checks passed."

## Done when
- Every new line gets the right answer: yes. 49 made-up lines in Swahili, Sheng and English:
  23 honest (pass), 26 pushing or unclear (refused or sent to a person).
- None of the older ones changed: yes. All earlier tests pass unchanged and the repo scan lists the same hits.

## Known limits
- No native speaker has checked the Swahili or Sheng.
- An action verb not on the list ("Mna saa mbili tu ku...") goes to a person, not refused.
- A closure reason or place word not on the list: the reason case is refused or asked. Waive or add the word.
- A reason word anywhere in the string counts, so a pushing line with a made-up "repairs" and no selling word passes.
- English "You have only one hour" followed by other words (for example "of ...") passes.
- An honest allowance such as "You have only one day to return it" passes; "You have only one day." is refused.

## STATUS.md line (not edited here)
Honest-words check: open minors 1 and 2 are fixed (unclear "saa" and closure wording goes to a person);
minor 3 (a decision saying "off") is still open. See `.handover/pvwords.md`.

## Left
Nothing for this task. The branch name this session was assigned does not follow repo rule 8
(decision 146): reword any merge message when landing.
