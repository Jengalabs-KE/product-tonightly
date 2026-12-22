# PM5: pictures for posting, and the Plansy brand pack

Status: finished. Drafts wait for Nilay. Nothing posted, sent, bought or deployed. No accounts made.

**Run as:** effort medium. Model: the one named in the brief (model names are not written into repo files). No helpers or sub-sessions.

## What changed

- `brand/social/`: 3 profile pictures (TikTok, Instagram, YouTube), YouTube banner and thumbnail, 9 video covers, 6 empty post and story templates, the code that makes them, a check, its tests and a README.
- `docs/marketing/posts/`: the twelve picture posts (18 cards, each in post and story size), `posts.json` (words, captions, alternative text, proof) and `POSTS.md` (one page to look through).
- `brand/pack.json`: voice, colours, allowed claims, banned words, channels and limits, for tools.
- No product code, no `STATUS.md`, no other session's files.

## Line for STATUS.md

> **22 Dec 2026: pm5, brand pack for posting, drafts.** `node brand/social/build.mjs` makes 56 pictures from brand v2: profiles, covers, templates and the twelve picture posts with captions and alternative text. `brand/pack.json` holds the rules for tools. Nothing posted. Waits for Nilay, a Swahili and Sheng check, and PM8.

## Tests

`node brand/social/build.mjs` (run twice, same files byte for byte):

```
56 pictures made, 0 layout problems
honest words: 12 captions, 0 problems
honest words: words and alternative text of 56 pictures, 0 problems
pictures: 56 files, 6.4 MB, 0 problems
proof: 75 app words and claims, 12 colours, 0 problems
content calendar: not in this folder yet, NOT compared
All checks passed.
```

The calendar is on another branch, so it was compared separately, at the end (`check.py` with a copy from `claude/pm2-marketing-calendar-3jf44t`, 0b690764):

```
content calendar: 12 captions and 9 covers compared, 0 problems
```

Honest-words tool alone, strict, on the captions: `copylint on 12 captions: exit 0`. Tests of the check: `Ran 3 tests ... OK`. No app code changed, so app lint, typecheck and tests were not run. No GitHub Actions were run.

## Done when

| Line | Met? |
| --- | --- |
| Looked at every picture at phone size and fixed what looked wrong | Yes, at 390 px wide; profiles as 110 px circles. Fixed: bad line breaks, crowded panels, a wrapped price, straight apostrophes |
| One command makes them all again | Yes, `node brand/social/build.mjs` |
| The honest-words check passes on every caption | Yes, 12 of 12 |
| Right size per channel, alternative text, under 15 MB | Yes, 6.4 MB. Checked by the command |
| Brand pack readable by a tool | Yes, `brand/pack.json` |

## Known limits

- **The app panels are drawings, not screenshots.** They use the app's words (checked against the code) in brand v2 colours. The app was not run. The calendar wants pictures from the finished app, so PM8 must compare each one with it.
- Icons stand in for place pictures. The app's own artwork still has the old orange and purple, and the dinner one shows glasses.
- P3 shows six of the app's occasions. "Drinks" is left out (no alcohol).
- **The pictures for P9 and P10 show "Fri 15 Jan".** Change `plan_date` in `posts.json` to a coming Friday before posting, and build again.
- P2, P4 and P6 say 7:30 to 10pm. P9 and P10 say 8 to 10pm, to match the P9 caption ("saa mbili usiku", 8pm): the group agreed a shorter time. PM2 may prefer one time everywhere.
- Swahili and Sheng are not checked: captions P1, P4, P9 and cover V2.
- Instagram and TikTok have no header picture, so "covers" there means video covers. PM3 may make its own; use one set.
- YouTube pictures are ready, but the calendar does not use YouTube.
- Some channel limits come from guides, not the channel. `limits_checked` in `pack.json` lists them. Guides disagree on the clear space in stories.
- The banner uses "Everyone's in.", which Nilay has not confirmed. It is one line in `pack.json`.

## What is left

- Nilay: approve the pictures and the open choices in the message guide.
- A Nairobi speaker, then PM8, before anything is posted.
- After the message guide and calendar land: run the command once more, so it compares the captions itself.
- Orchestrator: the assigned branch name carries an AI vendor's name, which `CLAUDE.md` (decision 146) does not allow. Land the commits without that name.
