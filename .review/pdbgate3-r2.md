# Review: pdbgate3, round 2

Reviewed: the fix diff `git diff 70c88894 7e92ed2b` on `oracle/pdbgate3` (three hand-over files), checked against
`infra/monitoring/test.sh` at plmon 5718ddaa and round 1's findings. Report only; nothing fixed.

Round: 2
Findings: 1
Blockers: 0
Majors: 0
1. [minor] .handover/pdbgate3-results.md:89 The fix added "The other 3 part 2 tests are the one-account PASS cases, which have success-path counterparts in part 3." For one of the three this is only half true. Part 2's test "only the account id is copied into the scratch auth.users" checks two things: the id row is filled in, and the account's email address does not appear in the drill output (`! has "$out" "example.invalid"`). Part 3's counterpart checks only the id. Its account is made with no email (`private.create_auth_anchor`, "no phone, no email"), so it cannot check the address at all. So the check that the drill does not copy an email address out of staging ran nowhere in this gate, and the sentence says it was covered. This is a personal-data check (Kenya DPA), so a reader should not take it as tested. Suggested fix: change the sentence to say the 3 have success-path counterparts in part 3, except that the "email address is not copied" half of the account-id test has none; or count it with the untested checks.

## Major 1 from round 1: fixed

- Both summaries now read "passed, with the drill's failure checks untested" (results :11, tests :15). Row 2.4
  (results :38) and "Not run" (tests :22) say 13 of part 2's 16 tests ran nowhere and point to the list.
- "part 3 ran instead" is gone. Both files now say part 3 is not a stand-in (results :12, tests :22-23).
- The 13 are listed by name (results :76-88), and the file says to run part 2 with `PGBIN` set before relying
  on the drill's FAIL detection (results :91-92).
- The only "every named test passed" left is pltrend's (results :10, tests :14), which round 1 did not dispute.

## What holds

- Look for 1: holds. No line in either file still reads as full drill coverage of plmon. Grep output below.
- Look for 2: holds, apart from finding 1. At 5718ddaa, part 2 has 16 `pass` calls and part 3 has 7. The 13
  listed match part 2's tests one to one (pruning keeps 3; nothing written to the deploy.sh folder; drill with a
  writer; ranking and pseudo counted; drill dump deleted; failed `pg_dump` leaves no file; cut to 85% FAILS;
  health check flags it; missing table FAILS; `pg_restore` error outside the allow-list FAILS; foreign key into a
  missing table FAILS; NOTRUN logged; WARN after NOTRUN). None of the 13 ran in part 3. Nothing is missing. The
  3 not listed are: one-account drill PASSES, account id filled in, `--from-latest` on a good backup PASSES. Each
  has a part 3 match, except the email half named in finding 1.
- Look for 3: holds. The fix changed no count, result or other row. Row 2.3 still reads 30 / 0 / 0, every other
  row is the same as round 1, and the totals agree. The diff only adds wording to the summaries, row 2.4's last
  cell, "Notes on plmon" and "Not run", and adds the fix hand-over.
- Look for 4: holds. Only the three hand-over files changed: no product code, test or `main` change. No secret,
  personal or client data in the three files. The fix hand-over writes the model as "sonnet, medium". Low 6 from
  round 1 (`claude-sonnet-5-5` in tests :4) is unchanged, not made worse. Minors 2 to 4 and lows 5 and 6 were left
  on purpose and are not raised again.

## Checks run in this review

Ran (8 Dec, cloud, no database, none needed):

```
$ git diff --name-only 70c88894 7e92ed2b
.handover/pdbgate3-fix1.md
.handover/pdbgate3-results.md
.handover/pdbgate3-tests.md
```

`git show 5718ddaa:infra/monitoring/test.sh`: part 2 (between "Part 2: throwaway Postgres" and "Part 3") has 16
`pass` calls; part 3 has 7. Matches the list, see Look for 2.

```
$ git grep -n -i "instead\|every named test" 7e92ed2b -- .handover/pdbgate3-results.md .handover/pdbgate3-tests.md
7e92ed2b:.handover/pdbgate3-results.md:10:- **pltrend fb3d5a0c:** every named test passed.
7e92ed2b:.handover/pdbgate3-tests.md:14:- pltrend fb3d5a0c: every named test passed.
```

Both matches are about pltrend, not plmon. Neither reads as full coverage of plmon.

Tests: pass
Verdict: minors only
