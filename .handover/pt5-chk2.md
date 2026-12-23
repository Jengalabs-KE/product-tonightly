# pt5-chk2: check of PT5 fix round 2

Status: finished

Ran as: opus, effort high, as the brief asked. No helpers or sub-sessions.

## Result

**Ready to land.** 0 blockers, 0 majors, 0 minors, 4 lows. The report is `.review/pt5-c2.md`.

- No picture can be attached on a screen that shows other people, on web or phone. The event page no longer offers one, and the API refuses it.
- The fix broke nothing. Two tests fail, and both fail on `main` without pt5.

Checked `claude/pt5-fix2-privacy-73ze4t` at `4f658c835`, merged locally with `main` at `f58ce8595618f53070db215cbc946f4d01a6e902`.

## What changed

Only `.review/pt5-c2.md` and this file. No code. The local merge was not pushed.

## Tests run

On the merged copy:

- Contracts: `Tests 357 passed (357)`
- API, three parts: `Tests 616 passed, 1 expected fail (617)`; `Tests 1 failed, 625 passed, 9 expected fail (635)`; `Tests 677 passed (677)`
- API modules (seven): 383 passed
- API, WhatsApp: `Tests 82 passed (82)`
- Database: `Files=71, Tests=5693`, `Result: PASS`
- Admin: unit `Tests 161 passed (161)`, database `Tests 240 passed (240)`
- Web: `Tests 2502 passed (2502)`
- Phone: `Tests 1 failed, 2118 passed, 2 skipped (2121)`
- Type checks and lint, five packages: no errors
- Web first-screen check: `63 measured, 0 over 300.0 KB; biggest /me at 300.0 KB`

## Done when

The brief has no "Done when" list. These are its asks:

1. No picture on any screen that shows other people, web or phone: **yes, closed**.
2. The fix broke nothing: **yes**.
3. Tests of each changed package, type checks and the web first-screen check: **run**.
4. The sha of `main`: **`f58ce8595618f53070db215cbc946f4d01a6e902`**.
5. Report in `.review/pt5-c2.md` with the counts and "Tests:" at the top: **yes**. No steps to abuse anything.

## Known limits

- Not checked: a real phone, or a signed-in visit in a browser.
- This branch's name was given by the brief. CLAUDE.md rule 8 asks for names without a vendor, so rename it when it lands.

## What is left

- Merge session: pt5's database step now sorts before two already on `main`. I tested that order and it is safe. The report says why.
- The four lows. None has to be fixed before landing.
- `main`, not pt5: one voting test and the phone's "Ask (answer)" test fail, one voting test fails now and then, and `services/whatsapp` does not build.
- Nilay and the advocate: the tester notice words. The Kiswahili needs a fluent reader.

## Founder said

Nothing.
