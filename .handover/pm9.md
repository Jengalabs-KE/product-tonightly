# pm9: marketing content for "I decide"

Status: finished, except the pictures themselves (see "Done when")

Model and effort: not named here; the orchestrator knows. Branch `mac/i-decide-content`, from `main` `dfcf13d55`, which was still the newest `main` at the last check. New files only. Nothing filmed, posted or sent.

## What changed

`docs/marketing/i-decide/`: `README.md` (what is true, the two lines, the month, changes for other files, Nilay's choices), `VIDEOS.md` (three scripts: 24, 23 and 21 seconds), `PICTURES.md` and `posts.json` (three picture posts: words, panels, alternative text).

## Checks run

```
41 published strings, 0 flagged
captions same in json and md: True | headlines in md: True
screen strings missing: [] of 23
```

The first line runs `honest()` from `brand/social/check.py` on every caption, headline, cover, on-screen line and alternative text, and on the two single lines. The last looks for each quoted screen word in the web files on `main`. The script was a throw-away and is not in the repository. No app tests were run: no code changed.

## Done when

| Line | Result |
| --- | --- |
| Each piece names the screen that will prove it | Met |
| The honest-words check passes | Met |
| You have looked at each picture at phone size | **Not met.** No picture was made. The builder needs a browser, and the order for this run was reading and writing only. It also needs three new panels in `brand/social/src/panels.mjs`, another session's file |

## Known limits

- The feature is on `main` for the web only and is switched off for the public. The phone app part and a link that opens the app are not built. So no piece shows the app or says the link opens it.
- The preview has not been seen inside a real WhatsApp chat.
- The screens were read in the code, not walked.
- Two Swahili and Sheng lines need a Nairobi speaker.
- `TEST-INVITE-2026-12-22.md` and `TEST-GUIDE-2026-12-22.md` say who the test is for by age. Not edited; listed in the `README.md`.

## What is left

1. A fresh read.
2. Nilay's four choices in the `README.md`.
3. The three panels, then the pictures, then a look at phone size.
