Round: 2 (check of the first fix, last round)
Blockers: 0
Majors: 2
Minors: 5
Tests: pass
Verdict: neither major is fully closed

Reviewed: the first-fix branch (pvwords-fix1) at `126525ceb`, merged locally with `origin/main` at `06399e11c`. The branch already holds that `main`, so the merge added nothing. Nothing was pushed.
Round 1 review: `.review/pvwords-r1.md` on the round 1 review branch.
Line numbers are those of the fix branch. All test lines are made up.

## In short

- **Every line that round 1 listed under the two majors is closed.** All 30 closure lines and all 4 "saa" lines are now refused or sent to a person.
- **My own new lines still get through both holes.** Each hole is smaller, but it is still a real way for a pushing line to pass with nobody asked.
- **Pushing lines that `main` refuses and that now pass: 42 of my 156.** 36 are clear pushes. 6 can be argued either way. All 42 are closure lines.
- The fix opened nothing new in the closure rules. In 27,216 built sentences, no line became easier to pass than on the round 1 branch, and 1,845 went from passing to "ask a person".
- Compared with `main`, landing it is a trade. It catches 29 more of my 96 "saa" and English pushing lines. It lets through the 42 closure lines.

## Is each major closed?

| Round 1 major | Its listed lines | My new lines | Closed? |
| --- | --- | --- | --- |
| 1. A reason word excuses a closing timer | 30 of 30 stopped | 42 pass that `main` refuses | **No** |
| 2. A time of day hides a "saa" countdown | 4 of 4 stopped | 32 pass (they pass on `main` too) | **No** |

## Findings

1. [major] `ops/tools/copylint-words.csv:81`. **The words before the place are not checked.** A plain notice may start with any text, as long as it has no word from two short lists. Two ways through:
   - **Something else is what closes.** The rule only asks that a place word stands next to the verb. "Bookings kwa restaurant zinafungwa kwa saa 2 kwa sikukuu" (bookings at the restaurant close in 2 hours for the holiday) passes. The lists hold "booking", "offer" and "deal", but not "bookings", "offers", "deals", "reservations", "guestlist", "table", "meza" or "tikiti".
   - **A push comes first.** "Haraka! Club inafungwa kwa saa 2 kwa usafi" (hurry) and "Weka meza leo, mgahawa utafungwa kwa siku mbili kwa sikukuu" (book a table today) pass. The same push after the reason is sent to a person.

   The hand-over lists the second way as a known limit, but not the first. The brief says nobody may be skipped when the tool cannot tell, so it stays a major.
   Fix: let the notice start only with the place, or with a short opener ("Samahani", "Kumbuka", "Kuanzia kesho", "Hii"). Send everything else to a person. Adding more words to the lists will not close it.

2. [major] `ops/tools/copylint-words.csv:117` and `:118`. **"Tonight" still hides a "saa" countdown when the push is before the hour, or is not one of the listed verbs.**
   - Before the hour: "Order sasa, una saa mbili tu usiku huu" (order now, you have only two hours tonight) and "Piga kura sasa, mna saa moja tu usiku huu" (vote now) pass. The hand-over says so.
   - A verb or word not listed: "Una saa 2 tu usiku huu kukubali mwaliko" (to accept the invite), "... kufanya booking", "... kulipia", "..., haraka", "..., ofa inaisha" (the offer ends) pass. The hand-over does not say so.

   Without "usiku huu", "Lipa sasa, una saa moja tu" goes to a person. These lines pass on `main` too, so this is an open gap and not a step back.
   Fix: when the line speaks to the reader (una, mna, uko na, mko na, unayo, mnayo) and says "usiku huu", "jioni hii" or "usiku wa leo", let it pass only when that is the whole text. Send the rest to a person. "Mna saa tatu tu usiku huu" alone still passes, as the branch's tests want.

3. [minor] `ops/tools/copylint-words.csv:80`. A closure notice with no listed reason is still refused, not asked about, when the place is not listed or a ticket or booking is mentioned: "Museum itafungwa kwa siku mbili", "Uwanja utafungwa kwa siku mbili", "Baa itafungwa kwa siku mbili. Tiketi zako zitarudishiwa pesa" (your tickets will be refunded). `main` refuses them too.
   I kept round 1's grade, because "refused" and "ask" both fail the scan and take the same waiver. **If "an honest notice refused" is read word for word, this is a third major.** No notice of mine with a listed reason was refused.
   Fix: refuse only when an offer, booking or vote is what closes. Ask about the rest.

4. [minor] `ops/tools/copylint-words.csv:119`. The English row refuses two honest lines that `main` allows: "Short on time? You only have an hour." and "You only have one hour to order from the kitchen after 9pm". Round 1 asked for the bare form to go to a person. That was not done, and the hand-over does not say so.
   These still pass, as on `main`: "You only have an hour to lock in your table", "You only have an hour to say yes", "You only have twelve hours to book", "You only have 5 minutes to finish booking", "You only have 60 seconds to claim", "Your group only has an hour to decide".

5. [minor] `ops/tools/copylint-words.csv:117`. One small new gap against round 1: "Una saa moja tu kukubali, zingine zimeisha" (one hour to accept, the others are gone) was asked about and now passes. It passes on `main` as well. The cause is the wider "others are full" excuse.

6. [minor] More honest clock lines now go to a person: "Kuna saa tatu tu usiku. Tafadhali chagua siku nyingine" (please pick another day) and "Tuna saa mbili tu usiku kwa sasa" (for now). They pass on `main`. The cost is a waiver.

7. [minor] `ops/tools/copylint.py:26`. "What it does not catch" says the start of a "saa" line is not read. It does not say this for closure lines, or that only listed verbs count.

## Counts

I ran 220 lines: 156 pushing and 64 honest. 200 are new; 20 repeat a line from round 1 or the tests, as a check. None of the 42 closure lines or the 32 "saa" lines is a repeat. I wrote them to find gaps, so these are not rates for normal copy.

| `main` -> now | refused -> passes | refused -> asked | refused -> refused | passes -> refused | passes -> asked | passes -> passes |
| --- | --- | --- | --- | --- | --- | --- |
| Pushing, closure (60) | **42** | 12 | 5 | 0 | 0 | 1 |
| Pushing, "saa" and English (96) | **0** | 0 | 9 | 9 | 20 | 58 |
| Honest, closure (28) | 11 | 10 | 7 | 0 | 0 | 0 |
| Honest, "saa" and English (36) | 0 | 0 | 0 | 2 | 8 | 26 |

The 58 that pass before and now include 34 "saa" lines with a time of day. I count 32 of those as open under finding 2. The other two are the bare "Una saa mbili tu usiku huu", which the branch's tests treat as honest.

Built sentences (27,216; opener, subject, verb, time and ending): 1,620 went from refused to passing. 81 of those are true plain notices. The other 1,539 have a push in front, something other than a place that closes, or both. All use "funga/fungwa kwa" with a reason. No "ndani ya" or "baada ya" line changed.

## Pushing lines that now pass and `main` refused

Something other than the place closes (15):

- Bookings kwa restaurant zinafungwa kwa saa 2 kwa sikukuu
- Bookings kwenye rooftop zitafungwa kwa dakika 30 kwa private event
- Reservations kwa mgahawa zinafungwa kwa saa 2 kwa sikukuu
- Reservation kwenye hoteli inafungwa kwa dakika 20 kwa sababu ya likizo
- Meza kwenye rooftop zinafungwa kwa dakika 10 kwa private event
- Table kwa club inafungwa kwa dakika 10 kwa private event
- Guestlist kwa club inafungwa kwa dakika 10 kwa sikukuu
- Usajili kwa hoteli unafungwa kwa saa 2 kwa sababu ya sikukuu
- Tikiti za sikukuu kwenye club zinafungwa kwa saa 1 kwa likizo
- Maombi ya kuingia club yanafungwa kwa saa 2 kwa sikukuu
- Offers kwa bar zinafungwa kwa saa 3 kwa sikukuu
- Deals kwenye bar zinafungwa kwa saa 3 kwa sikukuu
- Uchaguzi kwa mgahawa unafungwa kwa dakika 10 kwa sikukuu
- Happy hour kwenye bar inafungwa kwa dakika 10 kwa usafi
- Slots kwa club zinafungwa kwa saa 1 kwa private event

A push comes first (21):

- Haraka! Club inafungwa kwa saa 2 kwa usafi
- Kimbia! Baa itafungwa kwa siku mbili kwa ukarabati
- Usichelewe! Baa itafungwa kwa siku mbili kwa ukarabati
- Fika leo. Baa itafungwa kwa siku mbili kwa ukarabati
- Twende leo! Mgahawa utafungwa kwa siku mbili kwa likizo
- Tokea leo, club inafungwa kwa siku 3 kwa repairs
- Kula leo kabla mgahawa haujafungwa: mgahawa utafungwa kwa siku mbili kwa usafi
- Hii ni chance yako: baa itafungwa kwa siku mbili kwa ukarabati
- Leo ni leo! Rooftop itafungwa kwa wiki mbili kwa repairs
- Go tonight, club inafungwa kwa siku 2 kwa repairs
- Grab a table, bar inafungwa kwa dakika 30 kwa private event
- Join now: club inafungwa kwa dakika 30 kwa private event
- Jibu haraka, bar inafungwa kwa dakika 30 kwa usafi
- Sema ndio, bar inafungwa kwa dakika 30 kwa usafi
- Muda ni mfupi: baa inafungwa kwa dakika 20 kwa usafi
- Usiseme hukuambiwa. Baa inafungwa kwa siku 2 kwa ukarabati
- Thibitisha leo. Baa itafungwa kwa siku mbili kwa ukarabati
- Jiunge na wenzako, bar inafungwa kwa saa 1 kwa private event
- Weka meza leo, mgahawa utafungwa kwa siku mbili kwa sikukuu
- Confirm leo, mgahawa utafungwa kwa siku mbili kwa sikukuu
- Bonyeza hapa, club inafungwa kwa saa 1 kwa private event

Can be argued either way (6):

- Mlango kwa club unafungwa kwa dakika 10 kwa private event
- VIP club inafungwa kwa dakika 10 kwa private event
- Early bird club inafungwa kwa saa 2 kwa sikukuu
- Watu wote wameenda. Club inafungwa kwa saa 1 kwa usafi
- Club inafungwa kwa dakika 5 kwa usafi!!!
- Baa zitafungwa kwa saa 2 kwa sikukuu

I also put two of these in a source file and ran the scan. `main` refuses both. The fix branch lists neither.

## Would the suggested fixes work?

I tried rough versions of both on a local copy; nothing of it is pushed.

- Closure: 40 of the 42 lines went to a person. The two left are "...!!!" and "Baa zitafungwa ...", both arguable.
- "Saa": 30 of the 32 lines went to a person. The two left start with "Tuna" and "Kuna".
- The branch's own tests: 58 of 59 pass. One honest line then goes to a person instead of passing: "Mgahawa utakuwa wazi Ijumaa, jikoni itafungwa kwa saa 2 kwa usafi". One honest line of mine does too: "Mawingu Lounge itafungwa kwa siku mbili kwa ukarabati".
- The repo scan gave the same counts.

## Tests (merged copy)

- `python3 -m unittest ops/tools/tests/test_copylint.py`: "Ran 59 tests in 18.932s", "OK"
- `python3 -m unittest ops/tools/tests/test_opscheck.py`: "Ran 62 tests in 0.461s", "OK"
- The branch's tests against the round 1 branch's tool and list: "Ran 59 tests in 16.675s", "FAILED (failures=62)", so the new tests do test the fix. The builder's count is the same.
- `copylint.py words`: "copylint words: 118 words (en 60, sw 58), 0 problems"
- `copylint.py scan`: exit 1 as on `main`, "copylint: 1725 files, 31 banned, 49 held, 0 waived, 0 to ask". The hits are the same as on `main`.
- `opscheck.py validate`: "OK: 10 data files checked, 0 problem(s)"
- `brand/social/check.py`: "All checks passed."
- Speed: a 42,000-character plain line takes 0.19s (`main` 0.16s). A 15,000-character line that repeats an hour 600 times takes 0.57s (`main` 0.04s).

## Rules

Only `ops/tools/`, `brand/social/check.py`, the review copy and the hand-overs changed. No existing test was edited or removed. No workflow and no personal data.
The branch names break repo rule 8 (decision 146). One such name is in the message of merge commit `21fb86948` and in two hand-over lines. A fast-forward would carry both to `main`, so squash it with a clean message and fix those two lines.

## Limits

No native speaker checked my Swahili or Sheng, or which lines I called pushing or honest. The full test suite was not run.
