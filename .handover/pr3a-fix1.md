Status: finished
Model and effort I ran as: sonnet, medium
Copied from origin/main at: b99220edb09980785c84836174397d82fb1609e5 (the `design/prototype-v3/` folder; the review walked b86e9f51407bf606acdf9848c701dcf08ddada7c; `git diff b86e9f51..origin/main -- design/prototype-v3` was not empty, so the folder changed on main after the review. The copy is committed unchanged on its own first.)
What I did: fixed all 12 majors in `design/prototype-v3/` (48 new screens, 161 in all, 322 shots), each proved by new lines in `check.py` (link sweeps, `has()`, `lacks()`, `tap()`, required journeys) and by `app.js` journeys.
Per major (1 to 12):
1. fixed. Preview is read-only (`vote-preview*`), "Voting is open" is its own screen (`vote-open*`), a guest who pitches gets "We’ll send you the vote at 6pm" (`guest-pitched`). Same for the group of 12.
2. fixed. Group of 3 end to end (`new-plan-3` to `decided-3`), the vote of 12 (`vote-12`, `decided-12`), a tapped group opens its own `new-plan`, every vote screen names its plan. Left: Simply decide for 3 is not redrawn (it shows the options for 6); "Invite people" on `plan-solo` still goes to the Uni crew who-picker.
3. fixed. "Pick myself" opens `pick-myself`; the choice ends on a locked-in "It’s on" with "No vote ran". All three options can be chosen and sent.
4. fixed. `no-account-plan` (keeps Mlima Rooftop), `guest-plans`, `guest-activity`; guest tab bars never open Amani's Plans, Activity or Me. Left: Explore tab and Appearance on `no-account-me` still open shared screens.
5. partly. Draws neither confirm/override (owner row 3.4) nor booking status (row 3.5). `book-tilly` says the booking status is not drawn yet; every "It’s on" opens `book-entry-note`, which names no place and returns to Plans, so no booking path lands on a losing place.
6. partly. `tilly-entry` button is "Ask (entry point only)" and opens `tilly-not-drawn`, no place search. Tilly's answers stay with row 3.5.
7. fixed (entry only). "Ask Tilly" row on `guest-join`, `guest-pitch`, `guest-vote`, `guest-done`, `guest-pitched`, late screens, opening `guest-tilly`.
8. fixed. Yes, Late and No end on `coming-yes/late/no` ("Amani is told"); `resize` is linked only from the organiser's `plan-tonight` (Plans → Tonight); table lines say "if the table is confirmed". Row 3.5 still owns the real booking status.
9. fixed, with a hand-over note. `getting-home` and `home-safe` have the five T42 items (Bolt, Uber, Little, share my trip, home safe? ping). Links are stand-ins that open nothing. plan/17 places T42 under row 3.5: that session may replace these two screens.
10. fixed. "Square up later" opens `square-up-note` ("not drawn yet", "Plansy never holds money"). No bill split designed; where it lives is still an open question for Nilay.
11. fixed. Me → `privacy` lists contacts, location and health facts with switch state and delete note; health facts can be turned off (`privacy-ask`, `privacy-health-off`).
12. fixed (state facts only). `guest-late-voting`, `guest-late-closed`, `guest-late-decided`, `guest-late-off`, reached from `guest-activity`; none has "Join and pitch". The rule for what a late person may do is row 3.4's.
Files changed: design/prototype-v3/ only: screens-plan.js, screens-plan2.js (new), screens-takes.js, screens-kit.js, screens-today.js, screens-explore.js, screens-account.js, kit.js (guest tab bar), app.js (journeys, board row 3.5), index.html (script tag), check.py, README.md, shots/ (322 PNG, 96 new). .handover/pr3a-fix1.md.
Wiring files touched: none
Tests run and result:
- `timeout 900 python3 design/prototype-v3/shoot.py`: exit 0. Last line: `322 shots for 161 screens`
- `timeout 900 python3 design/prototype-v3/check.py`: Last lines: `161 screens, 322 shots expected, 13 art files used` then `PASS`
- A headless Chromium click-through at 390 by 844, light and dark (17 walks each, tapping only the visible control on top: pitch to preview, guest pitch, vote path, friend answer, night organiser, resize, privacy, pick myself, Mlima option, group of 3 pitching and voting, group of 12 voting, no account, late guest, square up, book entry, Tilly): all walks ok. The script is in my scratch folder, not committed.
Self-check against the brief:
- No path from a pitching-stage screen reaches a live vote: `check.py` `never()` walks every link from 26 pitching screens (tab-bar screens are reached, not walked through) and finds none of the 13 live-vote screens; the sweep itself is sanity-checked.
- Yes, Late, No never reach `resize` or booking: `never()` from `still-coming` and the three answers; and only `plan-tonight` links to `resize`.
- Me → Privacy: `tap("me","privacy")` and `has()` for Contacts, Location, Health facts, "delete".
- Pick myself ends on a locked-in "It’s on": journey and `has("decided-own-*","No vote ran")`; each of the three options sends and keeps (`has("Send <name>")`, `tap` lines, required journeys).
- No-account plan: `tap` and `has("no-account-plan","Mlima Rooftop", …)`; guest tab links and guest screen links are checked against a signed-in list.
- Late states: `has()` and `lacks("Join and pitch")` on each.
- Groups of 3 and 12: required journeys that end on `decided-3` ("All 3 voted") and `decided-12` ("All 12 voted"); `vote-list`, `vote-3`, `vote-12` name their plan.
- Guest Tilly entry: `tap` from seven guest screens to `guest-tilly`.
- Square up and Getting home: `tap` and `has()` lines (five items).
- Tilly and book entry: `has("not drawn yet")`; `tilly-entry` no longer links to `search`; every "It’s on" links to `book-entry-note`, which links to no place or "It’s on".
- shoot.py and check.py pass on the final commit: see above.
Known limits: Simply decide for a group of 3 shows the options for 6. Explore tab and Appearance from `no-account-me` still open shared or signed-in screens. The late states are drawn only in the browser. Plans shows one plan at several times (Tonight and Pitching). Last vote reaches "It’s on" by a link under the list (Yes on the first card only). Minors and lows 13 to 30 untouched except where a line overlapped. The checks and Chromium walks check taps and text, not the look; pr2 owns the look.
What is left or risky: the folder was copied from main, so landing may meet add/add conflicts if main or pr2 changed the prototype after the commit above (b99220ed); it changed once already since the review's b86e9f51. The 3.5 session may replace `getting-home`, `home-safe` and `book-entry-note`; the 3.4 session owns confirm/override and late-person rules. Several commands in this session edited README text with a short Python script instead of the Edit tool (two times); no other file was changed that way.

## Founder said
nothing
