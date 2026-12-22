# pfw1-c2: check of the second web motion fix (round 3)

Status: finished

22 Dec 2026. Ran as: the model set in the brief, effort high. (Model names are left out of committed files.) No helpers were started. Nilay typed nothing in this session.

## Result

Ready to land. No blockers, no majors, two minors. The major from round 2 and its four minors are closed. The full report is `.review/pfw1-c2.md`.

## What changed

Only two files: `.review/pfw1-c2.md` and this hand-over. No product code was changed. The merge was local and was not pushed.

## Tests run

On `pfw1-fix2-jssvws` (`ec8db4db3`) merged with `origin/main` (`e63183157`):

```
packages/ui-web        Test Files  17 passed (17)     Tests  1346 passed (1346)   typecheck 0  lint 0
apps/web               Test Files  109 passed (109)   Tests  1798 passed (1798)   typecheck 0  lint 0
guest browser tests    58 passed (35.5s)
first-screen-check     58 measured, 0 over 300.0 KB; biggest /plans/[id] at 290.4 KB
group plan browser     1 failed, 6 passed (1.4m)
```

Also run, as throwaway scripts that were not committed: 10 cases of leaving during the sign-in renewal and 16 swipe vote cases, in Chromium with the real API and a test database. All gave the expected result.

## Done when

- Each round 2 finding checked: yes, all five closed.
- Did the fix break anything near it: no. One small side effect is finding 1.
- ui-web and web tests, typecheck, lint, guest browser tests, first-screen check: all run, all pass.
- Merge conflict advice: no conflict today; what to do if main moves is in the report.
- `.review/pfw1-c2.md` written: yes.

## Known limits

- Switching app was tested with a made-up event, not on a phone.
- Not run: Safari, a real screen reader, the other consumer browser specs, the API's database tests.

## What is left

- Land the branch as one squashed commit with a new message (decision 146).
- Open list: the two minors in the report. The group plan test's Square up step needs rewriting as separate work.
