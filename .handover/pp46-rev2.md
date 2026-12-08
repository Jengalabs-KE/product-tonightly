# Hand-over: pp46 rev2 (review round 2)

Status: finished
Model and effort I ran as: opus, high
Branch: claude/pp46-rev2-a1-uw8ah2
Report: `.review/pp46-r2.md`

## Result

- Findings: 4 (0 blockers, 0 majors, 2 minor, 2 low). Tests: pass. Verdict: minors only.
- Round 1 major 1 (a moderator's hide on the automatic report was undone by the author's edit): fixed, for the words hold and the phone hold. An untouched automatic hold is still released. Checked line by line against the code and schema. The new database test would pass, and it would have failed before the fix.
- Round 1 major 2 (Swahili prefixed forms and the written-out mother insult): fixed. A probe flagged all eight strings.
- Minor 1: the new stem holds French "tombe" and "tombé" ("je suis tombé amoureux") and Italian "tombe". This makes round 1's finding 8 worse.
- Minor 2: some verb forms are still missed ("-anga", "-we", "-ea", "-ka-", "-ye-", negatives) and so is "kuma ya mamake".
- Low 3 and 4: the README and code comment mention a "picked up" step that does not exist. There is no phone twin of the new database test.

## Tests

Run here:
- `pnpm install --frozen-lockfile`: exit 1 on ignored build scripts, as expected.
- Trust abuse test: 9 of 9 pass.
- Trust typecheck: pass. Trust lint: pass. API lint: pass.
- A probe script on `hasAbusiveText`. It lived in the scratchpad, not the repo.

Not run (no database here), owed to the server gate: text-hold.test.ts, takes.test.ts, social.test.ts, moderation.test.ts, pp46_text_hold_test.sql and b30_takes_test.sql.

## Founder said

Nothing.
