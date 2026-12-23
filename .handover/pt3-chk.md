# PT3-CHK: check of pt3 (testers kept apart from demo data)

Status: finished
Ran as: the model the brief set, effort high.
Branch: the one this session was given.

## Result

0 blockers, 2 majors, 6 minors. Tests: pass. The full report is `.review/pt3-chk.md`. pt3 needs one fix round before it lands.

1. Major: a tester who joins a demo plan by its link with only a first name is shown on "View as", and is deleted by the reset with no word about it.
2. Major: the database step fails on a second run. Nothing is changed, and the deploy runs it once, so the real harm is low.

A tester with an account is safe, and no user can set or change a mark.

## What changed

Two files only: this one and `.review/pt3-chk.md`. No code. The merge of 46d4f8697 with the stack at 7debf0ce3 was local and was not pushed.

## Tests run

```
API         Tests  158 passed (158)
API         Tests  149 passed (149)
Web         Tests  70 passed (70)
Web kit     Tests  341 passed (341)
Phone kit   Tests  322 passed (322)
Fixtures    Tests  37 passed (37)
pgTAP       5814 ok, 0 not ok
test-staging.sh  0 FAIL
Type checks (8 packages)  exit 0
```

## Done when

- Merged locally with the stack, not pushed: yes, no conflict.
- Reset, demo plans and seeds never touch or show a tester's data: checked. Holds for accounts, not for link guests (major 1).
- Testers never see demo people as real: checked. Holds, with small gaps (minors 4 to 6).
- The mark can't be set or changed by a user: checked. Holds.
- The step runs twice and on existing accounts: checked. Twice: no (major 2). Existing accounts: yes, one gap (minor 4).
- Only tests of changed files and neighbours, database tests, type checks: yes.
- Report written, with no steps to abuse anything: yes.

## Known limits

- One web test (`browserKeys.test.tsx`) failed once in the first run and passed 14 times after. Cause not caught. pt3 does not touch it.
- Not run: browser tests, a real phone, the takedown drill, the seed scripts from their own commands, staging.

## What is left

- A fix round for the two majors.
- One choice for Nilay: should a demo plan with a link guest in it stay after a reset, or go with a clear line that says so?

## Founder said

Nothing.
