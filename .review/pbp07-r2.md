Round: 2
Findings: 3
Blockers: 0
Majors: 0
1. [minor] ops/goodfor/README.md:18-20 (with lexicon.csv:463 and 488) The test sentence from finding 1 can still flip. "hakuna" is a true negator and "noma" is a Sheng intensifier, so "hakuna noma" ("no problem") is still negator plus intensifier. A reader that skips an intensifier between a negation word and a phrase (it has to, or "not very romantic" stays "for") turns "hakuna noma tulikaa nje" into outdoor "against". With a comma it flips only if the reader also reads past punctuation. Under the README's literal rule ("just before") it does not flip, so this is a gap in the reader rule, not a wrong row. Fix: in the README, say the negation scan stops at punctuation, and list set phrases that are not negation ("hakuna noma", "hakuna shida", "hakuna matata") so the reader skips them. Or add an `idiom` polarity for them.
2. [minor] ops/goodfor/lexicon.csv:292 The mirror of round 1 finding 4 is still there: "sound system was bad" is live_music "against". A sound system is not live music, so a club review with this line counts against Live music, and a band venue with poor speakers loses the tag for a reason the tag is not about. It is outside the fix diff and only weakens a score. Fix: drop it, or put in a true live-act phrase such as "the band never showed".
3. [low] ops/goodfor/lexicon.csv:282-289,297 Rows are out of order. The 8 new live_music rows (en, sw, sh) come after the old Sheng rows. The moved "quiet_talk,against,en,band drowned out the chat" row sits inside the live_music block. The check does not care, but a person counting by hand will miscount. Fix: move the en and sw rows up to their language groups, and move the quiet_talk row into the quiet_talk "against" block.
Tests: pass
Verdict: minors only

Round 1 majors:
1. Sheng non-negators: fixed. All six removed (`hakuna noma`, `ni mbaya`, `wacha`, `wapi`, `ata`, `ya kupotea`). Sheng negation now holds only si, hakuna, hapana, haiko, hata kidogo, bila. The remaining gap is finding 1 above.
2. README and warning: fixed. README:19 says a matched phrase is read whole and the scan looks only outside it. `check.py` prints 5 WARN lines and still exits 0 ("OK: 0 problem(s)").
3. `mahali ya madem na manzi`: fixed. The row is gone.
4. DJ and sound phrases in live_music "for": fixed. All four are gone. The 8 new phrases each name a band, a singer or a live act, are not DJ or recorded music, use no gendered words and hold no negation word. live_music "for" is now 33 (en 19, sw 8, sh 6).
5. `band drowned out the chat`: fixed. It is now only quiet_talk, against.
6. `bei ni mbaya kidogo tu`: fixed. Replaced by "bei iko chini" (cheap_eats, for, sh), which is natural for "the price is low", is not near another row and holds no negation word.

Checks done:
- Short attacks, using a small reader built to the README rule in four variants (skip intensifiers yes or no, stop at punctuation yes or no), with longest match first:
  - "did not break the bank", "hakuna kelele" and "hakuna kelele nyingi" stay "for" in every variant.
  - "hakuna noma, tulikaa nje" stays "for" unless the reader both skips intensifiers and reads past the comma.
  - "hakuna noma tulikaa nje" (no comma) flips when the reader skips intensifiers. See finding 1.
- New warning in `check.py`:
  - It matches whole words only; the boundary also treats an apostrophe as part of a word.
  - Multi-word negators ("not at all", "hata kidogo") are escaped and match.
  - It checks negators from all languages against every "for" phrase.
  - It skips rows that do not have four fields, and blank lines, so odd rows do not crash it. It runs only when the check finds no errors.
- Bulk edit of `lexicon.csv`: the diff is 13 rows out and 10 rows in, every one intended. 13 out: 6 negation words, the madem row, 4 DJ and sound rows, the old price row and the old band row. 10 in: 8 live_music rows, "bei iko chini" and the moved band row. The file is still plain ASCII with LF line endings, has no quoting and ends with a newline.
- Floors: every tag has 28 to 33 "for" and 13 to 15 "against", with en, sw and sh in both directions. live_music "against" drops from 14 to 13 after the move. The test file only gained tests (9 new); none were changed or removed.
- No personal data in the changed rows.
