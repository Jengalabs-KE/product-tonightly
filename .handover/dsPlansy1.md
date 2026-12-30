# dsPlansy1: designer review, round 1

Status: finished

- Kind: review, read only.
- Model and effort: opus, high, as named in the brief.
- Reviewed commit: d9959bbac8215c57807aea80e63934936789c3b8
- Branch: the one assigned to this session. The repository's rules ask for another branch name style; the session may push only here, so the name was kept.

## What changed

- `.review/dsPlansy1-r1.md`: the report. Serious: 4. Small: 21. "One more, told to the owner" is not counted and not described.
- `.review/dsPlansy1/`: 39 pictures, each under 150 KB, made-up data only. Links and the spoken plan code are covered.
- `.handover/dsPlansy1.md`: this file.
- No program file changed. `STATUS.md` was left alone, because this session was read only.

## Tests run

No test suite was run; the review needs none. No GitHub workflow was started. What ran, to get the app on screen:

- Web database: `Built tonightly_web_test: 315 places, 150 events (27.2 s)`
- Phone app database: `Built tonightly_mobile_test from 170 migrations`
- Web build: finished without error.
- Phone app's web build: `Exported: dist`
- Look-through: every main screen on phone and Mac, light and dark. No page error and no failed request on the signed-in web pages. No sideways scroll on any web page.

## Done when

- "The report and its pictures are pushed": yes, with this commit.
- "Nothing that you started runs any more": yes. The server, the worker, both previews, the database and its container service were stopped by process number. Ports 5180, 5181, 5187 and 54422 are closed.

Task points:

1. App started with its own made-up data: yes, web app and the phone app's web build.
2. Pictures of each main screen: taken for all screens named. The report keeps 39 of them. Loading, empty and error states were seen for the most used ones.
3. Marks from 1 to 5 with a reason under 4: yes. "–" where a mark could not be judged here.
4. Faults with picture, what instead, serious or small, file, size of work, rule: yes.
5. The ten to mend first and what must stay: yes.

## Known limits

- The phone app was seen as a web build, not on a phone. Feel, buzzes and speed on a phone are not judged.
- The street map and real photos could not be seen.
- Stand-in letters were used where a page asks for the system's own.
- Files named in the report were found by reading the code; the fixes were not tried.
- The full list is under "Not looked at" in the report.

## What is left

- The builders mend the ten faults, in the order of the report.
- The owner gets the points about sign-in, safety and privacy in the closing message, not here.
- Round 2 of the review after the mending.
