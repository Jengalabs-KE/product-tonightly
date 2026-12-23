Round: last check, after the last fix (no further round follows)
Blockers: 0
Majors: 0
Minors: 7
Tests: pass
Verdict: both majors are closed; ready to land as a squash

Reviewed: the last-fix branch (pvwords-last) at `31dfc5840`, merged locally with `origin/main` at `90af6932a381c10a05430816ee662af75d59a76f`. No conflict. The merge was not pushed.
The check before the fix is `.review/pvwords-c2.md` (called "check 2" here). Line numbers are those of the merged copy. All test lines are made up.

## Is each major closed?

| Major in check 2 | Its listed lines | My new lines | Closed? |
| --- | --- | --- | --- |
| 1. The words before the place are not read, so a closing timer passes | 40 of 42 stopped | 40 of 40 stopped | **Yes** |
| 2. "Tonight" hides a "saa" countdown said to the reader | all 7 stopped | 34 of 34 stopped | **Yes** |

"Stopped" means refused, or sent to a person. Both fail the scan.

**Major 1.** A notice now passes only if the whole text is: a short opener or nothing, the place, the closing time, a listed reason, the end. I built 9,240 closure sentences. 414 pass, and every one has that shape.
- The two listed lines that still pass are "Club inafungwa kwa dakika 5 kwa usafi!!!" and "Baa zitafungwa kwa saa 2 kwa sikukuu". Check 2 called both arguable and said its own suggested fix would leave them. They are plain notices in form, which is what the task asked to allow. `main` refuses them.

**Major 2.** A line to the reader with "tonight" now passes only when that is the whole text. I built 10,080 hour sentences. In every one that speaks to the reader about tonight and still passes, that is the whole text.
- This is a judgement call: lines that do not speak to the reader still pass (minor 1). Check 2 asked for the reader rule only, and knew that "tuna" and "kuna" lines would stay. They pass on `main` too, so I count them as a minor, not as this major left open.

## Did the fix break anything?

No. In the 19,320 built sentences, none became easier to pass than before the last fix. 3,166 went from passing to "ask a person". The cost is more honest lines sent to a person (minors 2 and 3).

The repository scan gives the same hits as `main`: 31 banned, 49 held, 0 to ask. So no copy in the apps needs a change or a waiver because of this work.

## Minors

"On main" means the fault is there today, without this work.

1. **On main.** `ops/tools/copylint-words.csv:117` and `:119`. Some "tonight" countdowns still pass:
   - not said to the reader: "Kuna saa moja tu usiku huu kulipia" (there is only one hour tonight to pay), "Haraka, tuna saa moja tu usiku huu". All 10 of mine pass.
   - said to the reader, but with a word before the hour, a form that is not listed ("Umepewa", "Muko na") or a misspelling.
   - other times of day: "Order sasa, una saa 2 tu usiku". The tool's text says this one.

   Fix later: use the same whole-text rule for "tuna", "kuna", "tunayo" and "ofa ina", and for the other times of day.
2. **New here.** `:119` and `:117`. Honest clock lines that pass on `main` now go to a person: "Mna saa tatu tu usiku huu, saa mbili imejaa" (you only have 9pm tonight, 8pm is full), "Habari, mna saa tatu tu usiku huu?", "Tuna saa mbili tu usiku kwa sasa". The cost is a waiver. The first is a likely line for our bookings, so let a taken hour excuse it.
3. **Better than main.** `:81`. Honest notices with a reason go to a person when they start with a greeting, a day or the place's name: "Habari, baa itafungwa ...", "Kesho mgahawa utafungwa ...", "Mawingu Lounge itafungwa ...". `main` refuses them outright. The hand-over says so for names.
4. **On main.** `:80`. A closure notice with no listed reason is refused, not asked about, when the place is not listed or a ticket is mentioned: "Museum itafungwa kwa siku mbili". Check 2 graded this a minor and I keep that: with a listed reason, no honest notice of mine was refused.
5. **New here.** `:120`. The English row refuses honest lines that `main` allows, such as "Short on time? You only have an hour." Not touched by the last fix.
6. **On main.** `:117`. "Una saa moja tu kukubali, zingine zimeisha" (one hour to accept, the others are gone) passes.
7. **New here.** `ops/tools/copylint.py:26`. "What it does not catch" does not say that the "tonight" rule reads only lines to the reader, or that only listed action words count.

## Counts

153 lines of my own, beside the lines of the two earlier reviews. Most are new; two pushing and a few honest ones repeat earlier lines as a check.

| Kind | Lines | Refused | Asked | Pass |
| --- | --- | --- | --- | --- |
| Pushing, closure | 40 | 2 | 38 | 0 |
| Plain notice in form, very short time | 4 | 0 | 0 | 4 |
| Pushing, "saa" tonight, to the reader | 34 | 3 | 31 | 0 |
| Pushing, "saa" tonight, not to the reader | 10 | 0 | 0 | 10 (on main too) |
| Pushing, "saa", unusual forms and other times of day | 21 | 2 | 2 | 17 (on main too) |
| Honest closure with a reason | 24 | 0 | 13 | 11 |
| Honest "saa" lines | 20 | 0 | 6 | 14 |

I wrote the lines to find gaps, so these are not rates for normal copy.
The 30 lines of round 1 were run again: all 30 are stopped.

## Tests (merged copy)

The change touches `ops/tools` and `brand/social`. Neither is a pnpm package, so no turbo task covers them. I ran every test file in both folders.

- `ops/tools/tests/test_copylint.py`: "Ran 63 tests in 15.617s", "OK"
- `ops/tools/tests/test_opscheck.py`: "Ran 62 tests in 0.919s", "OK"
- `ops/tools/tests/test_source_health.py`: "Ran 75 tests in 18.640s", "OK"
- `ops/tools/tests/test_register_check.py`: "Ran 40 tests in 0.440s", "OK"
- `ops/tools/tests/test_coverage.py`: "Ran 36 tests in 0.242s", "OK"
- `ops/tools/tests/test_collections_load.py`: "Ran 35 tests in 3.172s", "OK"
- `ops/tools/tests/test_seed_demo_collections.py`: "Ran 15 tests in 0.019s", "OK (skipped=9)"
- `ops/tools/tests/test_goodfor_check.py` (needs pytest): "12 passed in 0.07s"
- `brand/social/tests`: "Ran 3 tests in 0.053s", "OK"
- The new tests against the tool and list from before the last fix: "Ran 4 tests in 0.116s", "FAILED (failures=51)". So they do test the fix. The builder's count is the same.
- `copylint.py words`: "copylint words: 119 words (en 60, sw 59), 0 problems"
- `copylint.py scan`: "copylint: 1781 files, 31 banned, 49 held, 0 waived, 0 to ask", exit 1. `main` gives the same hits and also exits 1.
- `opscheck.py validate`: "OK: 10 data files checked, 0 problem(s)"
- `brand/social/check.py`: "All checks passed."
- A small source file: `ask` lines fail the scan (exit 1), and a waiver with a reason clears one.

Type checks (the repository sets none for Python, so I ran two tools on `main` and on the merged copy):
- mypy: `copylint.py` "Success: no issues found in 1 source file". `check.py` has 1 error, already on `main`.
- pyright: "2 errors, 0 warnings, 0 informations", the same 2 on `main`.

Speed: a 41,400-character plain line takes 0.20s (`main` 0.17s). A 15,000-character line that repeats an hour 650 times takes 0.82s (`main` 0.06s). Real copy is far shorter.

## For landing

1. **Squash with a clean message.** Two merge commits on the branch (`21fb86948`, `dd9e1573a`) carry branch names that repo rule 8 does not allow.
2. **Two files carry such a branch name too:** `.handover/pvwords-fix1.md` line 7 and `.review/pvwords-r1.md` line 9. Two hand-overs also name the model they ran as (`pvwords-fix1.md` line 5, `pvwords-last.md` line 5). Edit these lines, or leave the files out.
3. **Update `STATUS.md`,** which the branch does not touch. In "honest-words check (pbp12)", open minors 1 and 2 are now done. The minors above replace them.
4. No migration, no new dependency, no workflow change, no personal data. No existing test was edited or removed.

## Limits

No native speaker checked my Swahili or Sheng, or which lines I called pushing or honest. The full repository test suite was not run.
