# plmn15-fix1 hand-over

Status: finished

Model: sonnet, effort: medium

## What I did
- Finding 2 (README line 237): still true on main. Added "except the reader on our own server (next point)". Fixed.
- Finding 1: still true, but the fix belongs in `knowledge/research/2026-12-explore-source-facts.md` (rows 4, 7, 14, 15, 20). That file is not on this part's list, and the finding names no change to `fetch.py` (it says the fetcher already treats a missing or empty robots.txt as "no rules" and follows redirects). Not done.
- Finding 3: the finding text given to me is cut off after "would overwrite main's B36". I could not tell what the fix should be, so I did not guess. What I saw on main: `scripts/render-icons.mjs` writes `splash-icon.png` at 480 px, but `apps/web/src/consumer/test/brand-assets.test.ts:69` expects 512 px, and the script never writes `adaptive-icon.png`, which `app.json` uses as the Android foreground (with a solid `#2457F5` background). The `-foreground` and `-background` files the script writes are not used by `app.json`. Not done.

## Files changed
- services/discovery/README.md
- .handover/plmn15-fix1.md

## Tests run
None. A one-line documentation change; no code touched.

## Self-check
- No file outside the list changed.
- Findings 1 and 3 are named below, not fixed.

## Known limits / what is left or risky
- Finding 1: needs a change to the research file (outside this list). Send it to a part that may touch `knowledge/research/`.
- Finding 3: needs the full finding text. The facts above may help whoever picks it up.

## Blocked on
Nothing for finding 2. Findings 1 and 3 need a wider file list or the full text.

## Founder said
(nothing)
