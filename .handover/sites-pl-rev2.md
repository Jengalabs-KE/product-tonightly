# Hand-over: sites-pl rev2 (review round 2)

Status: finished
Model and effort: Opus 5.5, effort high
Kind: review (fresh session, did not write this code)
Branch: claude/sites-pl-rev2-a1-hqsoe7. I reviewed origin/website/2026-12-01-content-pass at 1fc6616 against origin/oracle/sites-pl at 15e99dc.

## Result
- Report: .review/sites-pl-r2.md
- Findings 10: blockers 0, majors 0, minors 5, lows 5.
- Tests: pass. Lint exit 0; build passes (astro check 0/0/0, 8 pages); tests 15 of 15.
- Verdict: minors only.
- My score: 85/100 (clarity 9, balance 8, flow 8, visuals 8, craft 8, type 9, light 9, dark 8, mobile 9, speed/trust 9).
- Forms: all four Netlify forms are identical to oracle/sites-pl in the built HTML. Only the contact placeholder text changed, which was round-1 finding 12.
- Round 1: 12 of 14 findings are fixed. Finding 1 did not apply this round, because there is no builder hand-over. Finding 14, a merge subject written by the orchestrator, is not fixed.
- Copy: 619 to 710 words, depending on what is counted, against a range of 400 to 650. Average paragraph 21.7 words. FAQ has 5 items. Axe 0 issues. No sideways scroll. 125 KB.

## For the fixer (optional, minors only)
1. Trim about 60 words: the Steps lead, the overlap between Stage and the FAQ, and the hero lead's last sentence.
2. Shorten the hero lead to about 23 words.
3. Add an `illus` class to the Problem chat panel.
4. Change "half of it is out of date" to "much of it".
5. Swap the FAQ "Which areas first?" for a question about data and privacy.
6. Lows: the venue WhatsApp opt-in wording; the caption covering the thanks phone on mobile; the step pictures are small and have no caption; empty space in the waitlist pitch; the phone frame and waitlist figures are faint in dark mode.

## Notes
- `pnpm install` exits 1 here only because pnpm blocks unapproved build scripts (esbuild, sharp). The build still works.
- The check scripts and screenshots are in /tmp/rk on this session's machine only. They are not committed.

## Founder said

(nothing: no message from Nilay in this session)
