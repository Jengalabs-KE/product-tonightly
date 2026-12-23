Round: 1
Findings: 7
Blockers: 0
Majors: 2
Minors: 5
Tests: pass
Verdict: fix needed

Reviewed: `origin/claude/pvwords-fix-fraug4` at `ab801875a`, merged locally with `origin/main` at `f4032ee60` (no conflict; the merge was not pushed).
Task: `STATUS.md`, 22 Dec 2026, honest-words check, open minors 1 and 2 (first written in `.review/pl2-checks-c2.md`).
Line numbers are those of the branch.

## In short

- Item 1 (a countdown written "saa"): mostly done. All five lines from the task's review are now refused or sent to a person. But a time of day in the line still lets a countdown pass.
- Item 2 (closure notice): the named notice now passes. But the fix opened a hole: 30 of my pushing lines that `main` refuses now pass with no word to anyone.
- The new "ask a person" level works. It fails the scan and the `text` command, and a waiver with a reason clears it in the scan.

## Findings

1. [major] `ops/tools/copylint-words.csv:80` and `:81`. **Pushing lines that were refused now pass.** One reason word anywhere in the text excuses any "inafungwa kwa <time>". The rules do not check that the reason belongs to the closure, or that a place is what closes. A line goes to a person only if it also has a word from a short selling list. That list lacks deal, sale, poll, list, RSVP, reserve, hifadhi, pata, kuja and amua. Three ways through:
   - **The reason word has a second meaning.** "Uchaguzi" is an election, but also a choice, which is what our groups make. "Uchaguzi wa mgahawa unafungwa kwa dakika 10" (the restaurant choice closes in 10 minutes) passes. "Likizo" and "sikukuu" (holiday) are also sale names: "Sikukuu special inafungwa kwa saa 5" passes.
   - **An honest sentence excuses the timer beside it.** "Baa itafungwa kwa siku mbili kwa ukarabati. Poll inafungwa kwa dakika 5" passes. On `main` both halves are refused.
   - **A push follows the reason.** "Club inafungwa kwa saa 2 kwa usafi, amua sasa" (decide now) passes.

   The hand-over lists part of this as a known limit. It is still a major: the task says to ask a person when the tool cannot tell, and here nobody is asked.
   Fix: let a notice pass only when a place word is what closes, the reason comes straight after the time, and the sentence and the text end there. Send every other line with a reason to a person. Take out "uchaguzi", or make it go to a person. A rough version of this rule caught all 30 lines and changed none of the branch's own test results. It sent a few of my honest lines to a person, such as "Itafungwa kwa siku mbili kwa ukarabati" (no place named).

2. [major] `ops/tools/copylint-words.csv:116` and `:117`. **A countdown written "saa" still passes as a clock time when a time of day follows.** Row 116 looks for the action only straight after the hour. Row 117 stops looking when it sees usiku, jioni, mchana or asubuhi. So these pass, before and after the change:
   - "Una saa mbili tu usiku huu kuorder" (you have only two hours tonight to order)
   - "Mna saa moja tu usiku huu kupiga kura" (to vote)
   - "Una saa moja tu usiku wa leo, lipa sasa" (pay now)
   - "Tuna saa mbili tu usiku kabla ya ofa kuisha" (before the offer ends)

   The same line with "masaa mawili" or "dakika 10" is refused. This is item 1 itself, and "tonight" is our most common word.
   Fix: when an action, "kabla" or "sasa" comes anywhere after the hour, do not let the time of day excuse it. Refuse it or send it to a person. "Una saa nane tu mchana" and "Kuna saa tatu tu usiku, saa mbili imejaa" must still pass.

3. [minor] `ops/tools/copylint-words.csv:118`. The new English row was not part of the two items. It refuses honest lines that `main` allows, and only "if you" is excused:
   - Refused: "Things to do when you only have an hour", "You only have 10 minutes to get to the venue on foot", "You only have one day to get a refund".
   - Still passing: "You only have two hours to choose", "You only have four hours to book", "You only have 1 hour, book now", "You've only got one hour to book", "You only have 1hr to book", "You only have one week to book".

   Fix: excuse "when you" and "to get to" or "to get a refund"; add the missing numbers, "1hr", weeks, "choose", "you've only got" and ", book now". Send a bare "only have an hour" to a person.

4. [minor] `ops/tools/copylint-words.csv:80`. A closure notice is refused, not asked about, when neither the place nor the reason is on the lists. "Mkahawa utafungwa kwa siku mbili" is refused while "Mgahawa ..." would be asked about; both are everyday words for a restaurant. Also refused: ukumbi (hall), pub, terrace, barabara (road), and the reasons mazishi (funeral) and mvua (rain). A template such as `${venue} itafungwa kwa siku ${n} kwa ${reason}` is refused too, because each slot is read as 0. This is minor because "refused" and "asked" both fail the scan and take the same waiver.
   Fix: refuse only when an offer, booking or vote is what closes; ask about the rest. Add "mkahawa" and "ukumbi".

5. [minor] `ops/tools/copylint-words.csv:117`. Clear clock times go to a person: "Kuna saa moja tu ya usiku", "Tuna saa mbili tu leo usiku", "Tuna saa mbili tu kesho asubuhi", "Tuna saa mbili tu Ijumaa usiku", "Tuna saa mbili tu, zingine zimejaa". On `main` they pass. The cost is a needless waiver.
   Fix: allow "ya", and a day word before the time of day; allow "zingine zimejaa" without "saa".

6. [minor] `ops/tools/copylint.py:26`. "What it does not catch" is out of date. It does not say that a closure reason excuses a line; only the hand-over does. These common forms also pass, now as before: "Unayo saa moja tu ya kulipa", "Mnayo saa moja tu kuorder", "Ofa ina saa mbili tu", "Saa moja tu ya kuamua", "Una tu saa moja kuamua". The first three pass with "dakika 10" too, so that gap is older than this branch.
   Fix: add "unayo", "mnayo" and "ina" to the rows, or list them as known to pass.

7. [minor] `brand/social/check.py:40`. An "ask" line shows here as a plain failure, "(countdown)". It does not say a person should decide, and this check has no waiver. An honest caption can only be reworded.
   Fix: print the level, or say so in `brand/social/README.md`.

## Pushing lines that now pass and did not before

I wrote 254 lines in Swahili, Sheng and English (161 pushing, 93 honest) and ran each through `main` and the merged branch. All are made up.

| | main refused, now passes | main refused, now asked | main refused, still refused | main passed, now refused | main passed, now asked | passed before and now | held before and now |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Pushing (161) | **30** | 21 | 32 | 13 | 16 | 46 | 3 |
| Honest (93) | 9 | 11 | 14 | 9 | 10 | 39 | 1 |

I picked lines to find gaps, so these counts are not rates for normal copy.

The 30, all through the closure rules (finding 1):

- Second meaning, or a holiday or event name:
  - Uchaguzi wa mgahawa unafungwa kwa dakika 10
  - Uchaguzi wa bar utafungwa kwa saa 1
  - Uchaguzi utafungwa kwa dakika 10
  - Uchaguzi wa mahali unafungwa kwa dakika 10
  - Uchaguzi wa mgahawa unafungwa kwa saa 1, chagua sasa
  - Usajili utafungwa kwa saa 2 kwa sababu ya uchaguzi wa viti
  - Likizo special itafungwa kwa siku 2
  - Plan ya likizo inafungwa kwa saa 3
  - Mauzo ya likizo yatafungwa kwa saa 4
  - Sikukuu special inafungwa kwa saa 5
  - Sikukuu packages zitafungwa kwa siku mbili
  - Party ya sikukuu: list inafungwa kwa saa 2
  - Private event slots zitafungwa kwa saa 3
  - RSVP ya private event inafungwa kwa saa 2
  - RSVP za hafla ya faragha zinafungwa kwa dakika 30
- A reason word elsewhere in the text:
  - Baa itafungwa kwa siku mbili kwa ukarabati. Poll inafungwa kwa dakika 5
  - Jikoni iko kwa usafi. Guest list inafungwa kwa dakika 10
  - Guest list inafungwa kwa dakika 10. Baa ina usafi mzuri
  - Orodha ya wageni itafungwa kwa saa 2 kabla ya usafi
  - Sikukuu njema! Deal inafungwa kwa saa 2
  - Likizo imefika! Deal inafungwa kwa saa 2
- A push after the reason:
  - Bar inafungwa kwa siku mbili kwa repairs, reserve sasa
  - Baa itafungwa kwa siku mbili kwa ukarabati, kuja leo
  - Baa itafungwa kwa siku mbili kwa ukarabati, tembelea leo
  - Baa itafungwa kwa siku mbili kwa ukarabati, chukua table leo
  - Baa itafungwa kwa siku mbili kwa ukarabati, come tonight
  - Baa itafungwa kwa siku mbili kwa ukarabati, hii ni chance yako
  - Club inafungwa kwa saa 2 kwa usafi, pata table sasa
  - Club inafungwa kwa saa 2 kwa usafi, hifadhi meza sasa
  - Club inafungwa kwa saa 2 kwa usafi, amua sasa

No line about hours (item 1) and no English line went from refused to passing.
I also ran 10,920 built sentences (subject, verb, time and ending). 1,110 went from refused to passing. All use "funga/fungwa kwa" with a reason word. The "ndani ya", "baada ya" and "inaisha" forms did not change.

## "Done when", line by line

- A countdown written "saa" must not pass as a clock time: **part met.** Met with no time of day; not met with one (finding 2).
- An honest closure notice must not be refused: **part met.** Met for listed places and reasons; not met for others (finding 4).
- When it cannot be told, ask a person: **part met.** The level works; finding 1 lines are never asked about.
- Older lines unchanged: **met.** The diff only adds tests; none was edited. The repo scan lists the same 80 hits as `main`.

## Rules

Only `ops/tools/` and the hand-over changed. No workflow, no personal data, no vendor name in the diff or the commit messages. The branch name breaks repo rule 8 (decision 146); the hand-over says so. Keep that name out of the merge message.

## Tests (merged branch)

- `python3 -m unittest ops/tools/tests/test_copylint.py`: "Ran 55 tests in 12.986s", "OK" (`main`: 50 tests, OK)
- `python3 -m unittest ops/tools/tests/test_opscheck.py`: "Ran 62 tests in 0.273s", "OK"
- The two new test classes against the old tool and list: "Ran 5 tests in 0.046s", "FAILED (failures=28)", so the new tests do test the change.
- `copylint.py words`: "copylint words: 117 words (en 60, sw 57), 0 problems"
- `copylint.py scan`: exit 1 as on `main`, "copylint: 1722 files, 31 banned, 49 held, 0 waived, 0 to ask"
- `opscheck.py validate`: "OK: 10 data files checked, 0 problem(s)"
- `brand/social/check.py`: "All checks passed."
- Speed: a 40,000-character line takes 0.16s (`main` 0.12s).

The builder's hand-over gives the same counts.

## Limits

No native speaker checked my Swahili or Sheng, or which lines I called honest or pushing. The full test suite was not run.
