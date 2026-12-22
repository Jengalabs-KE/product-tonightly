# Plansy social pictures

Profile pictures, covers, templates and the twelve picture posts, made by code from brand v2. **Drafts. Nothing is posted.**

## Make them all again

```
node brand/social/build.mjs
```

It makes every picture, writes `manifest.json` and `docs/marketing/posts/POSTS.md`, then runs the checks (`check.py`). It takes a few seconds. It stops if words are cut off, too small to read on a phone, or under a channel's buttons.

You need Node 22, Python 3.11 and Playwright with a Chromium (`pnpm install`; set `CHROMIUM_PATH` if it is not found).

## What is here

| Path | What |
| --- | --- |
| `profile/` | The app icon at each channel's size. The channel cuts the circle. |
| `covers/` | YouTube banner and thumbnail, and a first-frame cover for each of the nine videos. Instagram and TikTok have no header picture. |
| `templates/` | Empty post and story backgrounds with the logo in place. |
| `../pack.json` | Voice, colours, allowed claims, banned words, channels and limits, for tools. |
| `../../docs/marketing/posts/` | The twelve posts: `posts.json` (words), `POSTS.md` (pictures, captions, alternative text). |

## Make one new picture

```
node brand/social/build.mjs --make --template statement --ground cobalt --format post --headline "Your words" --out /tmp/new.jpg
```

Templates: `statement`, `panel` (add `--panel huddle` or another name from `src/panels.mjs`), `cover`. Grounds: `paper`, `cobalt`, `dark`. Formats: `post`, `story`.

This does not check the words. To check a line: `python3 ops/tools/copylint.py text "Your words"`, and read `banned_words` in `brand/pack.json`.

## Change things

- **Words of a post:** `docs/marketing/posts/posts.json`. Captions must match the content calendar.
- **The date in the pictures:** `plan_date` in the same file. It must be a Friday. Move it before posting so it is not in the past.
- **The signature line:** `voice.signature_line` in `brand/pack.json`.

## Good to know

- The app panels are **drawings** of the app's screens in its own words, not screenshots. Icons stand in for place photos. The check confirms the listed words are still in the code; a person still compares them with the finished app.
- Type: Figtree and Roboto Flex (SIL Open Font License). Icons: Phosphor (MIT). Licence files sit beside them. No photos, no music.
