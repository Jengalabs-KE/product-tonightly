# pxL1-chk4: the website asks before the first question goes to Tilly, check round 4 of 4

Status: finished
Ran as: the model named in the brief, effort: high. No helpers.
Kind: review, report only. Reviewed: `aac299dfe` against `36ac58026` and `main` at `16cf127c3`.

This repository is public. Open privacy points stand by page and severity only. The orchestrator has the detail from the closing message.

## What changed

Two files: `.review/pxL1-r4.md` (the report) and this one. No code.

## Result

- Blockers 0, majors 3, minors 4. May it land: yes, with the rows of the report.
- The three majors are majors by the brief's strict rule. All three are on `main` too and wider there. None comes from this change.
- One of them is the known limit of the last hand-over. Its row in `docs/OPEN-ITEMS.md` calls it minor and should be put right.

## Tests run

Only what the points of this check need. On the reviewed commit:

```
 Test Files  22 passed (22)
      Tests  311 passed (311)
```

On the join with `main`, in two parts:

```
 Test Files  4 passed (4)
      Tests  129 passed (129)
 Test Files  18 passed (18)
      Tests  182 passed (182)
First screens: 67 measured, 0 over 300.0 KB; biggest /me/privacy at 298.7 KB.
```

The site's test of the app notice, on the join: `# tests 30`, `# pass 30`, `# fail 0`.
Types of the web app and lint of the changed folders: no errors.

The checker's own: 18,000 random days in six set-ups; 30 walks in a real browser, 27 right and 3 wrong (the three majors); 28 pieces of the change taken out, 26 turn a test red.

## Done when

1. The two majors of round 3, at random and in a browser: done. Closed in every ordinary form.
2. The Privacy page and the card: done. Minors 1 to 3.
3. The mark ends: done. Two cases need an answer from the person: minor 2 and major 3.
4. No words of a person stay: done, none found.
5. Consent words and version, size, new and older tests: done. One test gap, minor 4.
- The report is pushed, and no test, server or browser runs any more.

## Known limits

- See "Not checked" in the report. Chromium only, a stand-in for the API, no real phone.
- The size was measured on the join with `main`, not on the reviewed commit alone.
- The branch name was given to this session. By decision 146 it should be renamed when it lands.

## What is left

- The orchestrator decides on landing and adds the rows of the report.
- The owner reads the words named in minors 2 and 3.

## Founder said

Nothing in this session.
