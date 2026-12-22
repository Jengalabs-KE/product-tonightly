Round: 2 (short check of origin/claude/pl2-checks2-fixes-imwtn6 at e807a7fc; code commit 5e8c6384)
Findings: 3
Blockers: 0
Majors: 0
Tests: pass
Verdict: clean (no blocker or major). Three minors.

# Earlier findings

- Finding 1 (Swahili and Sheng countdowns): closed for the listed kinds. 9 of 10 new examples are refused; the one miss is minor 1 below.
- Finding 3, real case (Meetup on with #53): closed. It now gives "that decision says 'Meetup' is waiting, so it must not be on". Luma with #53 still passes.
- Finding 4 (same decision number twice): closed. A second row numbered 53 gives "decision #53 is written more than once".
- Ordinary sentences: 12 new ones, all allowed.

# Findings

1. minor, ops/tools/copylint-words.csv:81. "You have only one hour" passes when the hour is written "saa": "Uko na saa moja tu", "Una saa 1 tu", "Una only saa moja", "Mna saa mbili tu kuorder", "Tuko na saa mbili pekee". The same with "lisaa" or "masaa" is refused.
   - "saa mbili" can also mean 8 o'clock, so the rule leaves it alone on purpose. These are common wordings, not rare ones; I rate it minor because of the two meanings, and because finding 1 listed this kind with minutes.
   - Smallest fix: refuse "uko na / una / mna ... saa N tu|pekee" as held (not ban), so a person decides.
2. minor, ops/tools/copylint-words.csv:79. An honest notice is refused: "Baa itafungwa kwa siku mbili kwa ukarabati" (the bar will be closed for two days for repairs).
   - Smallest fix: treat fungwa/funga + "kwa siku|wiki" as held, or use a waiver when it happens.
3. minor, ops/sources/register_check.py:72-84 (left over from check 1, finding 3). A made-up decision "Luma off / keep off" still lets Luma be on. Only "waiting" wording is read.
   - Smallest fix: also refuse when the clause naming the source says "off".

# Probes (all strings made up)

New countdown wordings (10): Taimu inakwisha; Muda wetu unayoyoma; Itafungwa kwa saa 3; Inaisha ndani ya dakika 20; Tumebaki na siku tatu; Uko na saa moja tu (passed); Ziko siku mbili tu; Tumebakiza dakika 15; Imebakishwa saa 2; Zimebaki just dakika 8.

A further 10 (Mda wetu unaisha, Muda unakwisha, Wakati wako unaisha, Inafunga kwa dakika 10, Ofa itaisha baada ya siku 3, Mmebaki na dakika 5, Wana dakika 5 tu, Niko na dakika 2 tu, Mmebakisha siku moja, Imebaki only dakika 4): all refused.

Ordinary (12): Tutaonana saa tatu usiku; Baa inafunga saa sita usiku; Mgahawa uko dakika 7 kutoka stage; Una meza ya watu wangapi?; Tuko na watu kumi leo; Safari ni dakika 20 tu; Wakati wa chakula ni saa saba; Tamasha linaisha saa nne; Nimebakisha nyama kwa ajili yako; Tulikaa siku tatu Naivasha; Kuna wiki mbili za sherehe; Inachukua dakika 5 tu kulipa.

# Tests

- python3 -m unittest discover -s ops/tools/tests: "Ran 238 tests in 15.751s", "OK (skipped=9)"
- python3 ops/sources/register_check.py: "OK: 125 sources checked, 0 problem(s)"
- python3 ops/tools/copylint.py words: "copylint words: 112 words (en 59, sw 53), 0 problems"
- python3 ops/tools/copylint.py scan: "copylint: 1629 files, 31 banned, 49 held, 0 waived"

Limit: the Swahili and Sheng wordings were not checked by a native speaker. The 9 skipped tests were not run.
