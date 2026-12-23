# pvwords-fix1: honest-words check, fixes from review round 1

Status: finished

Run as: sonnet, effort medium.

Start: `claude/pvwords-fix-fraug4` with `origin/main` merged (no conflict). The review is copied to `.review/pvwords-r1.md`.

## What changed
- Major 1 (closure reason). A line with "funga/fungwa kwa <time>" and a reason now passes only as a plain notice:
  a place is what closes, the reason comes straight after the time, and the text ends there. No selling or pushing
  word anywhere. "uchaguzi" no longer counts as a plain reason. Every other line with a reason goes to a person.
- Major 2 ("saa" and time of day). A time of day no longer excuses when an action, "kabla" or "sasa" comes after the
  hour. The same holds for the "other hour is full" excuse.
- Minor 3 (English "you only have"): more numbers, "1hr", weeks, "choose", "you've only got", ", book now";
  "when you", "to get to" and "to get a refund" are allowed.
- Minor 4: added mkahawa, ukumbi, pub, terrace, barabara, mazishi, mvua and a template slot as the place, so these
  go to a person or pass. They are no longer refused.
- Minor 5: "ya usiku", "leo usiku", "kesho asubuhi", "Ijumaa usiku" and "zingine zimejaa" pass.
- Minor 6: one new `ask` row for "unayo", "mnayo", "ofa ina", "una tu" and "saa moja tu ya kuamua"; docstring updated.
- Minor 7: `brand/social/check.py` now says "ask a person" on an ask line.

Files: `ops/tools/copylint-words.csv`, `ops/tools/copylint.py` (docstring only), `ops/tools/tests/test_copylint.py`,
`brand/social/check.py`, `.review/pvwords-r1.md`, this file.

## Tests (only these; the full suite was not run)
New tests against the old list: "Ran 59 tests in 15.161s", "FAILED (failures=62)".
After:
- `python3 -m unittest ops/tools/tests/test_copylint.py`: "Ran 59 tests in 14.803s", "OK"
- `python3 -m unittest ops/tools/tests/test_opscheck.py`: "Ran 62 tests in 0.353s", "OK"
- `copylint.py words`: "copylint words: 118 words (en 60, sw 58), 0 problems"
- `copylint.py scan`: exit 1, "copylint: 1725 files, 31 banned, 49 held, 0 waived, 0 to ask"; output identical before and after
- `opscheck.py validate`: "OK: 10 data files checked, 0 problem(s)"
- `brand/social/check.py`: "All checks passed."

## Done when, line by line
- A closure reason excuses only a real closure notice: met for every line in the review; they are in the tests.
- Every other line with a reason goes to a person: met for "funga/fungwa kwa" lines.
- A time of day does not excuse a "saa" countdown when an action, "kabla" or "sasa" follows: met.
- Every pushing line listed in the review is refused or sent to a person: met. The 30 closure lines, the 4 "saa" lines,
  and the lines under minors 3 and 6 are in the tests.
- The honest lines the review names are not refused: met.

## Known limits
- An action or "sasa" before the hour is not seen: "Lipa sasa, una saa moja tu usiku" passes.
- Honest closure lines that are not the plain shape now go to a person, for example "Itafungwa kwa siku mbili kwa
  ukarabati" (no place), or a named place not on the list.
- A push written as its own words before a plain notice passes if the word is not on the push list.
- Speed: a 41,600-character plain line takes 0.17s; a 39,600-character line that repeats an hour 600 times takes 1.26s.
- No native speaker checked the Swahili or Sheng.

## Left
Nothing for the two majors. A second review round, by the usual rule. The branch this started from carries a name
that repo rule 8 does not allow; keep it out of the merge message.
