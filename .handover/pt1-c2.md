# pt1-c2: round 2 check of the first fix, tester sign-in codes

Status: finished
Ran as: opus, effort high
Report: `.review/pt1-c2.md`. Checked: the first fix (0cefdb778), merged locally with main. Nothing was fixed, merged on a pushed branch, or deployed.

## Result

0 blockers, 0 majors, 6 minors (3 new, 3 still open from round 1). **The major is closed.** Nobody got in without a code, and no tester was signed out or locked out.

**Before landing:** main moved during this check and now conflicts with the branch in seven files. One line on the web sign-in page merges without a conflict mark and would hide the reason for a wrong invite code. Finding 1 says how to merge it.

## What changed

Only two files: this one and `.review/pt1-c2.md`.

## Tests run

With main at c12aff4cd (when the check began):

- API, three parts: `Tests  506 passed | 1 expected fail (507)`; `Tests  509 passed | 9 expected fail (518)`; `Tests  1 failed | 575 passed (576)`
- API modules: Takes `Tests  134 passed (134)`; consents `Tests  31 passed (31)`; seen `Tests  20 passed (20)`; Ask `Tests  1 failed | 116 passed (117)`; WhatsApp `Tests  2 failed | 71 passed (73)`
- Database: `Files=66, Tests=5440`, `Result: PASS`
- Web: `Tests  1081 passed (1081)`; `Tests  1021 passed (1021)`. Phone: `Tests  1910 passed | 2 skipped (1912)`. Console: `Tests  110 passed (110)`. Contracts: `Tests  346 passed (346)`
- Staging files: 148 ok, 0 FAIL. Type checks and lint of the changed parts: clean.

The 4 failed API tests fail on plain main too, so they are not this branch's.

With main at 2331776c4, conflicts resolved by hand:

- API sign-in parts: `Tests  191 passed (191)`. Web, all: `Tests  2169 passed (2169)`. Phone sign-in parts: `Tests  372 passed (372)`
- Web page sizes: `62 measured, 0 over 300.0 KB`; the plan page is at the limit.
- Six probes of my own: `Tests  6 passed (6)`

## Done when

- Is the major closed: answered, yes, all three parts, on the real database and the built server.
- Can anyone sign in without a code that should be needed: answered, no way in found.
- Is anyone signed out or locked out who should not be: answered, no. Some testers may miss notifications for longer than the page says (finding 2).
- Does the page say what really happens: answered, yes except for two sentences (findings 2 and 3).
- Did the fix break anything: answered, no.
- Diff tests with the database, and type checks: run.
- No steps to abuse anything: met.
- Report only, with counts and the tests line at the top: met.

## Known limits

- Not checked: the live server, a real phone, a browser run, a push message really sent.
- Main moved again (e75d7fa89) as this was written. The conflicts are the same seven files; the tests were not run on it.
- `scripts/db-start.sh` stopped on its network check in this container. I made the network by hand and it then ran. Not changed.

## What is left

1. Merge main into the fix branch as finding 1 says, correct the two sentences on the page, and measure the plan page again. Then land.
2. Nilay: one line of copy for the number screen for testers (finding 5).
3. A small task for the 4 tests that fail on main.
