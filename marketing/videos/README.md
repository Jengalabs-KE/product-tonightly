# Plansy videos

One main video (54 seconds) and eight short ones (17 to 22 seconds). They are upright, 1080 x 1920, and work with the sound off. Each one films the real app on made-up people and places.

## Make them

```
pnpm install
bash marketing/videos/make.sh
```

That builds the app, films the screens, draws all nine videos and checks them. The finished files land in `marketing/videos/out/`. They are not kept in git.

You need Docker, Node 22, pnpm, ffmpeg, and Chrome or Chromium. The app runs on ports 5182 and 5183. Nothing leaves your computer.

| To | Run |
| --- | --- |
| Change words or timing | edit `src/videos.mjs`, then `make.sh draw` |
| Film the screens again | `make.sh film` |
| Use English in place of the two Swahili lines | `WORDS=english bash marketing/videos/make.sh draw` |

## What is here

| Folder | What |
| --- | --- |
| `src/videos.mjs` | The nine scripts: shots, seconds, words |
| `src/shots.mjs` | What is filmed in the app |
| `captions/` | The words on screen, as `.srt` files |
| `covers/` | The cover picture of each video |
| `previews/` | A small copy of each video, to look at |

The scripts follow the content calendar of 22 December 2026.

## Before you post

- **Do not use V4 (`v4-simply-decide`) yet.** After the tap it shows "Get the app", and at the end the "Ask Tilly" panel. There is no app to get, and the calendar leaves Tilly out. Crop or cover both in `src/shots.mjs`, then film and draw it again.
- **The date does not match the picture posts.** The videos show Fri 8 Jan; posts P9 and P10 show Fri 15 Jan.
- **Language check.** "Form ni gani?" (V2) and "Form iko set: Furahiday, 8pm." (V4) need a yes from a Nairobi speaker.
- **Sound.** There is none. If you add music, keep its licence.
- **Dates.** The screens show a Friday about two weeks after the day the videos are made. Make them again if that date looks old.
- **Look at `out/check/`.** It holds the start, middle and end of every scene.

## Rules the videos keep

- Made-up names and places only. Every place says "(demo)".
- Plan links and phone numbers are covered with a grey bar.
- No alcohol in words or pictures. The shots stay below the "Drinks" button on the new plan screen.
- No button that messages or calls anyone is pressed.
- The logo and the colours come from `brand/v2`. The font is Figtree (SIL Open Font License), already in this repository.
