Status: finished
Model and effort I ran as: sonnet, medium
What I did: Fixed the 5 majors in .review/g6play-r1.md (crew-board counts and left edge, stamp-earned confetti/medal/Share, challenges hero/links/See all, feed-live counts). Also fixed minors on lines I already changed: 6 (photos), 7 (times), 8 (motion rank stage), 16 ("14 min away").
Files changed: design/prototype-v2/screens-game.js, styles-game.css, motion.html, .handover/g6play-fix1.md (MOTION-AND-PLAY.md needed no change: its row 14 already says "podium swap"). shots/ restored, not committed.

| Finding | Change | Test / quoted line |
| --- | --- | --- |
| 1 crew-board counts rank the rest | "Also out" rows are name and face only; head "Also out with the crew this month", foot "A to Z, no counts." | `li({ avatar: 'Brian', title: 'Brian' })`; crew-board shot shows no counts |
| 2 crew-board two left edges, empty band | Stats moved into `grp([...], { head: 'Together in December', foot: "Your crew's best month yet." })`; podium bottom padding cut (`.gm-pod` padding `var(--space-1) 0 0`) | crew-board-light shot: heads line up, podium card tight |
| 3a confetti frozen in shots | `body.shoot .gm-confetti{display:none}` | stamp-earned shot has no loose pieces |
| 3b flat medal | Two-tone rim gradient, recessed cobalt face, engraved icon (two 1px shadows), dotted ring dropped; shine kept (kit `stamp xl shine` not in kit yet) | stamp-earned shot |
| 3c Share twice | Nav Share removed; dock Share stays | `nav({ back: 'profile', close: true, collapses: false })` |
| 4 challenges | Hero is lit `lantern` rooftop, `scrim: true`, `pos: 'center 35%'`; rows `chev: true, go: 'explore'`; added row `See all 5` | challenges-dark shot: lit skyline; rows show a chevron |
| 5 feed-live counts | `avStack([...5 names], 28, { max: 3, more: 7 })` shows "+9" (12 total); challenge card names "Vista Rooftop", not visited | `{ max: 3, more: 7, ...}`; "Vista Rooftop is 12 min away and new to you." |
| 6 photos vs names | Skyline Terrace uses `lantern2`; drop and stamp ambient use `sundowner`/`kanzi` | shots |
| 7 times | Drop "in 22h 18m" (from 6:42); feed-live and drop-wrapped status bar set to 3:48 so "in 1h 12m to 5pm" is true; error state "saved at 3:12pm" | `sbar(false, '3:48')` |
| 8 rank stage | motion.html stage 14 now swaps two podium faces (450 ms, enter easing), reduced-motion cross-fades faces | board renders, no script error |
| 16 | "Free · 14 min away" | line quoted |

Tests run and result:
- python3 design/prototype-v2/shoot.py streak stamp-earned challenges crew-board drop reactions feed-live level: pass, 16 shots written; I looked at stamp-earned, crew-board, challenges-dark, drop-light.
- google-chrome headless dump of index.html, count of `class="fr `: 218 (twice 109, same as the reviewer's 218 frames), no script error. (The `chromium` command is not installed here; I used google-chrome with --no-sandbox.)
- motion.html headless: renders, 4 `.pod` nodes found, no errors.
- check-kit.sh --list: screens-game.js and styles-game.css hits: before 0, after 0 (other groups' files still list drift; not mine).
Self-check against the brief:
- Each blocker and major has a fix and a test or quote: the table above (findings 1 to 5).
- No file outside the list changed: `git status --short` shows only motion.html, screens-game.js, styles-game.css and this hand-over.
- Hand-over says finished and is pushed.
Known limits: Minors 9 to 15 not fixed (9 and 10 are the orchestrator's; 11, 12, 13, 14 are on lines I did not change; 15 is the kit's). I did not scroll every state frame in dark. The drop photo is a sunset rooftop with speakers (stand-in), closer to "Terrace" than the old lounge doorway but not a jazz band.
What is left or risky: nothing blocking. Vista Rooftop is a made-up name. "See all 5" links to profile.
KIT REQUEST: `stamp({size:'xl', shine:true})` so the medal can move to the kit; a hit area for `.shelfHead .see` (44pt).

## Founder said
nothing
