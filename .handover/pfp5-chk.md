# pfp5-chk: first check of the plan screens (premium feel, group P5)

Status: finished

Ran as: the model set in the brief (named in the session's reply, not in committed files), effort high. No helper sessions.

Branch: the one assigned to this session, started from origin/main at ec4f8a8b2. The assigned name starts with a vendor's name, which the repo rules forbid. It was used because the brief says to push only there.

## What changed

- `.review/pfp5-r1.md`: the review of 54426a4af6b0fef50138ce022a7749d578a2fe82. 0 blockers, 4 majors, 13 minors. Verdict: not clean.
- This hand-over. No code changed.

The four majors, in short:

1. "Everyone's in for X" can show while someone has not voted.
2. "Time agreed" can stay on screen after a refusal, if the person left the page first.
3. A new time answer can be shown as given and never sent, when the one before it gets no answer.
4. A refusal that comes after the person left the page is never told.

## Tests run

In `apps/mobile`, on the reviewed commit.

`vitest run src/features/plan`:

    Test Files  17 passed (17)
    Tests  266 passed | 2 skipped (268)

The app tests named in pfp5's hand-over:

    Test Files  16 passed (16)
    Tests  324 passed (324)

Type check (`tsconfig.json` and `tsconfig.node.json`): exit 0. Lint on the changed folders: exit 0. Throw-away tests for the findings ran on the reviewed commit and some also on main. They are not committed. The full suite and GitHub Actions were not run.

## Done when

- Points 1 to 6 of the brief tried, not only read: yes. The review says where something was only read.
- Tests, type check and lint run, with count lines pasted: yes.
- `.review/pfp5-r1.md` written with every heading the brief names: yes.
- No code changed: yes.

## Known limits

- Nothing was seen on a phone, a simulator or a browser.
- The server side of major 1 was read in the database function and the route, not run against a database.
- The stand-in for the kit list in tests lays nothing out, so reuse of cards is unchecked.

## What is left

- A fix session for the four majors, then a second check.
- The phone checks listed in the review.
