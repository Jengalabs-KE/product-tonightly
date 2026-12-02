Status: finished
Model and effort I ran as: sonnet, medium
What I did: Fixed the 1 blocker and 3 majors of review round 1 in screens-night.js and styles-night.css; no other file changed.
The night card scrolls again; the push cap, the running-late text and the flow-end screens are fixed.
Files changed: design/prototype-v2/screens-night.js, design/prototype-v2/styles-night.css, .handover/g5night-fix1.md

| Finding | Change | Test |
| --- | --- | --- |
| 1 blocker night cannot scroll (also 5 minor home-safe) | Dropped kit class `layer` from `.main` of night and home-safe; the ambient stays behind because `.main` is absolute and later in the DOM | Shot with `&scroll=900` differs from `&scroll=0`; the scrolled shot shows Getting there, Later (Home safe switch) and After (Square up, Share plan) |
| 2 major friends' summary beats push cap | Sub now reads "One summary a day, 7pm · in the app only, never a push" | Quoted line in screens-night.js (notif-settings, Friends group) |
| 3 major false "others are on time" | Sheet: "Brian is about 20 min late too; the others are on their way." WhatsApp text to the venue now says only "Amani is running 20 min late." | Quoted lines in running-late |
| 4 major flow ends use one grey template | party-guest-done: cover hero, tag "Request sent", "Amani approves guests", "Your answer Going · Sami" (also fixes 8, guest side). home-safe-done: ambient warmth, crew faces, crew list. report-sent: place card plus what was reported ("Wrong hours · 12pm – 1am"), one SLA (48 hours), time 6:42pm (also 13). submit-event-error: poster context row. night-empty: ambient warmth | Looked at light and dark shots of each |

Tests run and result:
- shoot.py (12 main screens): pass, 24 shots; the 5 changed state screens also shot and looked at, light and dark
- check-kit.sh --list: 0 hits in screens-night.js and styles-night.css (before: 0). It flagged a raw font-size I first wrote; removed it.
- board dump-dom grep -c 'class="fr ': 206 (no script error)
Self-check against the brief:
- Each blocker and major has a fix and a test or quote: see the table.
- No file outside the list changed: git diff --stat shows only the two files and this hand-over. shots/ is not committed (reverted the tracked ones, left new ones untracked).
- Hand-over says Status: finished and is pushed.
Known limits:
- Minors not fixed (rule: only on lines already changed): 7 (leave-by times), 8 Wanjiru "Plus Nia" line, 9 dead taps (Review, See all going, etc.), 10 "slide for halves", 11 quiet hours 8am vs 9am, 14, 15, 16. 12 is a process note: the next review must check a scrolled shot differs from the first view (done here for night).
- KIT REQUEST (finding 6): flip `.sbar.on-photo` and `.gb.on-photo` to ink when `.scrolled`.
- KIT NOTE: `.layer` on `.main` breaks scrolling for other groups' screens too (review says board frames at 927, 1019 and 1780 px).
- Home-safe scrolled view not shot; it fits at 788 of 852 px and no longer depends on `layer`.
What is left or risky: nothing blocking; the listed minors.

## Founder said
nothing
