# pfp5-chk2: second check of the plan screens and three layout repairs

Status: finished

Ran as: the model the brief names, effort: the brief asks for high; the session's own setting was not changed by me and I could not confirm it. No helper sessions.

Reviewed commit: 3aa19c043f8a215f9fef3106dd843b368d7dc623

## What changed

Two files: `.review/pfp5-r2.md` (the check) and this hand-over. No code was changed.

Result: 0 blockers, 1 major, 9 minors. The major: the new line about a refused change can stay, or appear, after the change was saved. The three layout repairs hold.

## Tests run

The whole run of the phone app and the kit, once, on the reviewed commit:

    App 1/6  Test Files  30 passed (30)   Tests  339 passed (339)
    App 2/6  Test Files  30 passed (30)   Tests  471 passed (471)
    App 3/6  Test Files  30 passed (30)   Tests  477 passed (477)
    App 4/6  Test Files  29 passed (29)   Tests  439 passed (439)
    App 5/6  Test Files  29 passed (29)   Tests  543 passed | 2 skipped (545)
    App 6/6  Test Files  29 passed (29)   Tests  447 passed (447)
    Kit      Test Files  30 passed (30)   Tests  1401 passed (1401)

Type check and lint of both: exit 0. A first start failed because the shared packages were not built in the clean copy; they were built and all of it was run again.

## Done when

- The four majors tried by their triggers: yes, all four are mended.
- The store of refusals: yes. Clearing holds; what it says does not always (the major). A real second account was not signed in; the key holds the account, and sign-out clears it.
- Trying again after the limit: yes. No double answer, no double person, no untrue time.
- The shared sheet: yes, twelve sheets drawn before and after; the others use the same part and were not drawn.
- Tabs and title bar: yes, 384 drawings. What a screen reader says needs a phone.
- No test weakened, and the whole run: yes, counts above.
- `.review/pfp5-r2.md` written, committed and pushed: yes.

## Known limits

- The browser drawings use the real parts with stand-ins for text size, keyboard and phone strip. They are not a phone.
- `e2e/walk.mjs` was read, not run.
- That the server writes a notice twice (minor 4) was read, not tried.
- The assigned branch name starts with an AI vendor's name, which the repo rules forbid. I used it because the brief says to push only there.

## What is left

- One small fix round for the major, then a check of that alone (round 3 of at most three). Minors 1 to 3 sit in the same lines.
- The phone list at the end of the review.
- The layout repairs are a commit of their own (0bfbf5982) and could land first. I did not try them alone on main.
- `STATUS.md` was not edited. Suggested line: "Premium feel P5 (plan screens): second check done, one major left; layout repairs hold."
