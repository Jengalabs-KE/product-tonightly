Status: finished
Model and effort I ran as: sonnet, medium
What I did: Fixed all 6 majors from .review/g4plan-r1.md (the review lists no blockers) in screens-plan.js and styles-plan.css.
Minors fixed only where I already changed the line: 8, 9, 12 (deciding part), 13 (suggest-error and vote-list-error). Quoted Done-when for minor 14 is below.
Files changed: design/prototype-v2/screens-plan.js, design/prototype-v2/styles-plan.css, .handover/g4plan-fix1.md

| Finding | Change | Test / quoted line |
| --- | --- | --- |
| 1 vote-list, vote-cant: wrong Can't | A quiet "Can't go here" button on each vote card (`plVoteCard`, `.pl-cant`). It opens the sheet "Can't go to Kiko's Kitchen?" with place reasons (Allergy or diet, Over my budget, Too far for me, Been there too recently, Something else). Callout: "Removes it for everyone / The organiser sees a count, never who or why." Footer: "One Can't per plan, and the list always keeps 2 places." The Kiko card's voter line shows "1 can't". The button reads "Can't go here" (no colon), the textarea is now a one-line field, and it returns to vote-list. The old "I can't make it" row is removed. | Shot vote-cant-light/dark; DOM: `data-go="vote-cant"` on 3 cards; `grep "I can't make it" screens-plan.js` finds nothing |
| 2 deciding | Cards 140x196, fan at ±100px and 5deg (left edge 20px from the screen edge in the shot). Light mode gets the same soft ambient (`.theme-light .pl-amb`). The tie-rule footnote is gone. One line under the cards: "Checking a table for 5…". Stage moved down and made taller. Card captions wrap so the overlap no longer cuts the names. | Shots deciding-light/dark looked at. Quoted: `<span class="sb t-2">Checking a table for 5…</span>` |
| 3 availability | Tilly's line moved under the card (above "Can you make it?"), space-4 above the card, and a dashed "You" ring added before "+1 Waiting", so the strip shows 5 faces for "3 of 5 answered". | Shot availability-light/dark: whole Tilly line visible, 5 items in the strip |
| 4 re-plan | t2 headline "8:00 is full. 9:00 is free." with the venue's reply as a quoted bubble under it. One Tilly line. Choices in a `stack-3`, sections 24 apart (`mt-6`). The crew-hears line moved to the dock note. | Shot re-plan-light/dark |
| 5 suggest | Order is now search, "Suggest 1 place" (t2) with "Your 1 suggestion. Tilly adds up to 2 more that fit everyone.", "Already in the plan" (2 rows), then "Or take one of Tilly's picks". Also applied to suggest-loading and suggest-empty (shared top). | Shot suggest-light/dark |
| 6 crews | Favourites `sub` is now `<span class="fn mu">4 visits</span>`. Past plans go to `booked`, Other crews go to `crews`, See all goes to `saves`. Added a tinted sm "Plan with this crew" button (go `new-plan`). | Shot crews-light/dark; links check below |
| 8 vote-list-error (minor, line changed) | Copy now "Votes didn't load / Your 3 taps are saved and send when you reconnect." Not claiming stale votes. | quoted |
| 9 suggest-error (minor, line changed) | "Tilly's picks didn't load / Search still works. Try again in a moment." | quoted |
| 13 retry (minor, only the two error screens I changed) | `plRetry()` puts `data-go` on the kit's Try again button: suggest-error -> `suggest`, vote-list-error -> `vote-list`. | DOM dump: `<button data-go="suggest" class="btn tinted md">Try again` |
| 12 (partly) | The `.pl-c .ov` rule is gone, replaced by own class `.pl-c-cap`. `.pl-msg .bub-in` (plan-chat) not touched. | `grep '\.pl-c \.ov' styles-plan.css` finds nothing |

Tests run and result:
- python3 design/prototype-v2/shoot.py invite availability private-needs suggest vote-list deciding booking-tracker re-plan crews plan-chat: pass, 20 shots (10 screens, light and dark), all rendered; I looked at the changed ones. Also shot vote-cant, suggest-error and vote-list-error. Shots are not committed (the tracked shots were restored; new ones removed).
- bash design/prototype-v2/check-kit.sh --list: before and after, screens-plan.js and styles-plan.css have 0 hits on all 8 rules (no lines listed for either file).
- chromium board: `google-chrome --headless=new --virtual-time-budget=15000 --dump-dom index.html | grep -c 'class="fr '` prints 224 (2 x 112 screens). No script error. (`chromium` is not on this machine; used google-chrome with --no-sandbox.)
- Link check: every `go:`, `back:` and `data-go` target in screens-plan.js is a screen id; none missing.

Self-check against the brief:
- Each blocker and major has a fix and a test or quote: yes, table above (0 blockers, 6 majors).
- No file outside the list changed: `git diff --stat` lists only screens-plan.js and styles-plan.css, plus this hand-over.
- Hand-over says Status: finished and is pushed.
- Minor 14 (Done-when quoted): "Each blocker and major has a fix and a test or quote. No file outside the list changed. The hand-over says Status: finished and is pushed."

Known limits:
- Minors not fixed because the lines were not otherwise changed: 7 (invite strip end padding and wrapped sub), 10 (chat vs availability story time), 11 (Nudge copy), 12 (`.pl-msg .bub-in`), 13 (invite-error, crews-error, plan-chat-error retry targets), 15, 16, 17.
- The Can't-go-here button on each vote card makes the cards taller; only card 1 and the top of card 2 show above the dock at first view.
- Light-mode ambient on deciding is a soft grey-pink wash (opacity .32), not a strong glow.
- The Can't sheet is a static design: no enforcement of the 2-place minimum (stated in the footer).

What is left or risky: the minors above; the Mac re-shoots after merge.

## Founder said
nothing
