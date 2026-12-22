Check: 2
Fixed: 1
Still open: 0
Tests: pass

Major 1 (round 2): FIXED. ops/tools/copylint-words.csv:55 (new verb + word + chache/kidogo row) and :75 (countdown row widened to zimebaki|zimesalia|imebaki|imesalia).
Probes with `copylint.py text`, all exit 1, one hit each: "Zimesalia dakika 10", "Imebaki saa 1", "Imesalia sekunde 30", "Zimebaki tiketi chache", "Zimebaki dakika 10". Also banned: "Imesalia nafasi kidogo", "Zimesalia meza chache", upper case, double space.
Test: `test_swahili_scarcity_and_countdown_orders` holds the four strings; `test_one_phrase_is_reported_once` checks each is reported once.

Clean strings stay clean: "Nimebaki na pesa kidogo", "Maji yamebaki kidogo", "Chakula kimebaki kidogo", "Tumebaki hapa", "Imesalia kidogo", "Imebaki mwaka mmoja" all exit 0. `test_swahili_clean_strings_stay_clean` passes.

Fixer's known limit (one word between verb and chache/kidogo): not a major. It also bans "Imesalia kazi kidogo" (a little work left) and "Zimesalia pesa kidogo kwa mwezi", which are real clean lines for non-offer text. Only the exact four verbs trigger, which are the offer/stock verbs, and a hit can be waived with the source. Low risk; scan shows no new hit on the repo.
Note for later, not counted as open (outside the major): "Zimebaki tiketi mbili tu" and "Zilizobaki saa 1" still pass.

Tests:
- unittest ops/tools/tests/test_copylint.py: Ran 44 tests, OK. (pytest is not installed on this server, so I ran the same file with `python3 -m unittest`.)
- copylint.py words: 107 words (en 59, sw 48), 0 problems.
- copylint.py scan: exit 1 as expected, 1309 files, 25 banned, 47 held, 0 waived (unchanged from base).
