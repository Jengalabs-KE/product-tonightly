# Hand-over: pui11b rev1 (review round 1)

Status: finished
Model: opus, effort: high

What I did: reviewed `oracle/pui11b` (base 4dece94) against the build brief, as a fresh session. Report:
`.review/pui11b-r1.md`. Nothing in the build was changed.

Result: 11 findings, 1 blocker, 1 major, 7 minor, 2 low. Tests: pass. Verdict: fix needed.

- Blocker (1): in a live build the poster card says "A person on our team will look at it", but the server has no image
  reader, so every photo ends as a draft that no one sees and that is deleted after 7 days. The old flow let the person
  type the details and send; the new card does not. Fix: show the empty check form when nothing is read, with a true line.
- Major (2): a card moves from the end of the list into a turn when the next turn arrives, so React remounts it. A person
  checking a poster who asks Tilly anything loses their edits and the rights switch; the page or poster is read again
  (a second upload in live). Shown with a throwaway test, not committed.
- Minors: double trailing dot gets past the classifier; other Meta and X hosts are `web`; private DNS names are `web`;
  an offline paste wipes the field; a keyboard suggestion can empty the field mid-typing; a second web link goes to Tilly
  as raw text; a poster is read again after sign-in without a new tap.

Tests run: `pnpm exec vitest run src/features/ask/anywhere` 6 files, 230 tests pass; `pnpm run typecheck` pass;
`pnpm exec eslint src/features/ask/anywhere` pass. The dependency packages were built by hand first. No device,
database or GitHub Actions.

Files written: `.review/pui11b-r1.md`, `.handover/pui11b-rev1.md` only.

Next: a fix round for findings 1 and 2 (and the minors if cheap), then review round 2.

## Founder said

(nothing in this session)
