# pm3: the main video and eight short videos (rows PM3 and PM4)

Status: finished. Nothing posted or sent. No accounts, no spend, no deploys. No product code changed.

**Run as:** effort medium. Model: the one named on the brief's Model line (model names are not written into repo files). No helpers or sub-sessions.

## What changed

All of it is in `marketing/videos/`:

- `make.sh`: the one command. It builds the app, films it, draws all nine videos and checks them.
- `src/`: the scripts (`videos.mjs`), the filming (`shots.mjs`), the drawing and the check.
- `captions/*.srt`, `covers/*.jpg`, `previews/*.mp4`: one of each per video. The previews are 0.2 to 1.0 MB.
- `README.md`: how to make them, and what to check before posting.

The finished files go to `marketing/videos/out/`. Git ignores that folder. Run `bash marketing/videos/make.sh` to get them.

The screens are real: the phone app's web build and the guest web pages, on the real API and a private test database, with made-up people and places. The scripts follow the content calendar (pm2, commit 0b690764; fetched again before finishing, unchanged).

## Line for STATUS.md

> **22 Dec 2026: pm3, videos (rows PM3, PM4).** One main video (54 s) and eight short ones (17 to 22 s) in `marketing/videos/`, made by code from the real app. `bash marketing/videos/make.sh` makes all nine. Nothing posted. Waits for a Nairobi speaker's check of two lines, and Nilay's yes.

## Tests

No product code changed, so lint, typecheck, unit and database tests were not run. No GitHub Actions were run.

The one command, from nothing (database, build and output folders removed first), took 4 min 20 s. After it, four clips were filmed again to cover the links and numbers fully, and M, V1 and V8 were drawn again. The last check:

```
  ok   m-main: 54.0 s, 1080 x 1920, H.264, no sound, preview 1.00 MB
  ok   v1-send-this-instead: 20.0 s, 1080 x 1920, H.264, no sound, preview 0.34 MB
  ok   v2-form-ni-gani: 21.5 s, 1080 x 1920, H.264, no sound, preview 0.35 MB
  ok   v3-no-download: 17.2 s, 1080 x 1920, H.264, no sound, preview 0.23 MB
  ok   v4-simply-decide: 18.4 s, 1080 x 1920, H.264, no sound, preview 0.24 MB
  ok   v5-only-you: 18.5 s, 1080 x 1920, H.264, no sound, preview 0.18 MB
  ok   v6-in-maybe-pass: 18.2 s, 1080 x 1920, H.264, no sound, preview 0.30 MB
  ok   v7-now-get-there: 18.6 s, 1080 x 1920, H.264, no sound, preview 0.22 MB
  ok   v8-the-bill: 21.0 s, 1080 x 1920, H.264, no sound, preview 0.35 MB
9 of 9 videos pass.
```

The check covers length, size, codec, no sound track, frame count, captions equal to the words on screen, reading speed, ruled-out words and preview size. The drawing step also fails if any words leave the clear area.

## Done when

| Line | Met? |
| --- | --- |
| Each video checked at the start, middle and end for cut-off or unreadable text | Yes. Looked at by eye: the first and last frame, and the start, middle and end of every scene. After the last redraw, the changed bars were looked at in the filmed pictures |
| Its length fits | Yes. Main 54.0 s (45 to 60). Short ones 17.2 to 21.5 s (15 to 25) |
| Each claim is true in the app | Yes, see the table |
| One command makes all nine | Yes, `bash marketing/videos/make.sh` |

| Words | What the app does on film |
| --- | --- |
| "Friends vote. No app needed." "They don't have to." | A guest votes in a browser. The page says "No app needed" |
| "Totals, not names." | The Huddle shows counts only |
| "One link. Amani sends it." "You send it." | The invite is written; the button is "Share on WhatsApp" |
| "The message is written. Amani sends it." | Booking shows the message and "Message them on WhatsApp" |
| "One tap." "You're in." | One tap on "I'm in" opens "You're in." |
| "Nobody else sees it." | The sheet says "Nobody else sees these." |
| "See when to leave." "Directions." "Add it to your calendar." | "Leave in about 40 min", the map choice, "Calendar file ready" |
| "Your ride app, from the same screen." | The Ride tile. Its sheet was not opened on film; checked in `Night.tsx` only |
| "Everyone sees their part." | The guest page says "Your part is KSh 2,100." |
| "Plansy never holds the money." | Square up says "Nobody pays through Plansy." |

## Where the videos differ from the calendar

1. **Main video:** the Dinner tap is not shown. "Drinks" sits beside it, and the brief says no alcohol in words. The shot starts just below. Dinner is the app's own first choice.
2. **V1:** picks Birthday, not Dinner, for the same reason.
3. **V3:** one tap (In), not three. The "You're in" note goes away at the next vote.
4. **V4:** adds "Tap Simply decide." **V6:** adds "Swipe through the spots." The calendar had no words there.
5. **V5:** no "Not tonight" chip. That row holds "No alcohol tonight".
6. Every video ends on a logo card with "Everyone's in." V8's card has its own line. A few seconds moved to make room.

## Known limits

- **Two lines need a Nairobi speaker's yes:** "Form ni gani?" (V2) and "Form iko set: Furahiday, 8pm." (V4). `WORDS=english bash marketing/videos/make.sh draw` swaps in the calendar's English lines. That option was not run.
- The made-up places are filed as "Hospitality", so that word shows under their names. The app's drawing for "Food" has two filled glasses that could pass for drinks. The one used shows breakfast and a glass of juice.
- The night screen says "Not booked yet." It is true for this plan, so it stays.
- In V4 the first screen shows 7:30pm and the guest's plan is at 8pm. They are two plans.
- The made-up plan's join code is readable on the invite. The code only exists in the test database.
- Filmed in a phone-sized browser, not on a real iPhone or Android phone.
- Dates move: the plan is a Friday about two weeks after the day of filming. This set says Fri 8 Jan.
- Main moved by one commit (Takes) while this ran. No filmed screen is in it.
- The branch name has a vendor's name in it. Land it without carrying the name over.

## Found while working

- `scripts/db-start.sh` failed on a fresh Docker here, because its network did not exist yet. `src/stack.sh` makes the network first. The script itself is unchanged.

## What is left

- Nilay: watch the nine previews and say yes or no.
- The Nairobi speaker's check, then draw again if a line changes.
- Post them (not this session).
