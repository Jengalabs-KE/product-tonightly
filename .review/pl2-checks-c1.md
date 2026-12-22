Round: 1 (independent check of origin/claude/pl2-checks-jrekct at efc7b8c8)
Findings: 5
Blockers: 0
Majors: 1
Tests: pass
Verdict: not clean. The two listed majors are fixed. One major remains in the Swahili countdown rule.

# The two earlier majors

- pbp12 (.review/pbp12-c2.md): fixed. The listed strings are all refused: "Zimesalia dakika 10", "Imebaki saa 1", "Imesalia sekunde 30", "Zimebaki tiketi chache", "Zimebaki dakika 10". The two left over in that report, "Zimebaki tiketi mbili tu" and "Zilizobaki saa 1", are refused too.
- pbp01 (.review/pbp01-c2.md): fixed. Luma set to No, Never, Paused, Unknown [U] or Feed terms [U] with the switch on gives an error, even with #53 cited.

# Findings

1. major, ops/tools/copylint-words.csv:74 and :78. Everyday countdown wordings still pass, so the "no made-up countdowns" rule can be got round. Each of these exits clean:
   - "Mda unaisha" and "Time inaisha" (Sheng and texting forms of the refused "Muda unaisha")
   - "Inaisha kwa dakika 10" (ends in 10 minutes)
   - "Mnabaki na siku mbili", "Tunabaki na dakika 10" (only ume, tume and mme prefixes are covered before "baki na")
   - "Uko na dakika 10 pekee", "Mna dakika 10 tu", "Ziko dakika 3 tu" (you have, or there are, only N minutes)
   - "Tumebakisha dakika 10", "Zimebakishwa siku mbili" (other verb forms of baki)
   - "Zimebaki only siku mbili" (mixed English)
2. minor, ops/tools/copylint-words.csv:74. Rarer forms also pass: "Dakika tano tu!", "Dakika 5 kabla ya kufungwa", "Zimebaki ma-saa mawili", "Zimebaki dakika kadhaa", "Siku zinahesabika", "Muda umeisha karibu", "Imebaki doh ya siku mbili". "Ofa inaisha kesho" and "Ofa inaisha leo usiku" pass too; these may be true dates.
3. minor, ops/sources/register_check.py:61-70. A citation passes if the decision only names the source. It does not read what the decision says.
   - Real case: Meetup Nairobi (src-028) set to on with #53 passes, although #53 says Meetup waits for an account.
   - A made-up decision "Luma off / keep off" also lets Luma be on. A later decision that reverses #53 would not be noticed while the row still cites #53.
   - The builder listed the first part of this as a known limit.
4. minor, ops/sources/register_check.py:57. If DECISIONS.md holds the same number twice, the later row silently wins. No duplicate exists today.
5. minor, commit messages on the branch. 14 merge commits name the AI vendor inside branch names (for example ee8f6925, 812dbcc5, 27312569, 97b5629f). Repo rule 8 forbids this. No commit subject on main (as far as this shallow clone shows) does. History must not be rewritten by a session; the orchestrator decides whether to squash when landing.

# Probes

Countdown, Swahili and Sheng (36 wordings): 17 refused, 1 held ("Bado masaa mawili tu"), 18 passed (findings 1 and 2). A few more were tried while confirming finding 1.

Ordinary time phrases: 15 of 15 passed, for example "Tukutane saa mbili usiku", "Dakika 10 kutoka CBD", "Safari inachukua saa 2", "Tulikaa siku mbili", "Saa tatu na nusu asubuhi". Also clean: "Duka linabaki wazi saa 24", "Amebaki siku mbili Mombasa".

Decision numbers on the Luma row:
- Refused: empty, #999, #0, "53", "#53 ", "# 53", "#53,#46".
- Refused as not naming Luma: #1, #13, #40, #46, #52, #54, #55, and a full-width digit 1.
- A missing DECISIONS.md refuses #53.
- "#053" is accepted as #53 (harmless).

Every decision number was also tried on 16 other "Ask Nilay" rows. Only Meetup with #53 passed (finding 3).

# DECISIONS.md and merge

- DECISIONS.md is identical to origin/mac/plansy-finish-plan.
- Against main it adds rows 53 to 56. It changes only founder to-do lines 1 and 2: the company is now Nucleus Cloud Limited (#55), and the words "this week" are dropped. No decision row from main is lost.
- git merge-tree is clean into origin/main (94c1f241) and into origin/mac/plansy-finish-plan.

# Tests

- python3 -m unittest discover -s ops/tools/tests: "Ran 230 tests in 16.404s", "OK (skipped=9)". The builder's hand-over says the 9 skips are for a local database that is not running.
- register_check.py: "OK: 125 sources checked, 0 problem(s)"
- copylint.py words: "copylint words: 108 words (en 59, sw 49), 0 problems"
- copylint.py scan: "copylint: 1629 files, 31 banned, 49 held, 0 waived". The builder reports the same count before and after their wording change; I did not re-run the "before".

Limit: the Swahili and Sheng wordings were not checked by a native speaker.
