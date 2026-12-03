Check: g4plan targeted, after fixf (head b25286d)
Reviewer: opus, high
Result: clean

Scope: the findings of `.review/g4plan-r3.md` (no earlier g4plan-c file). The fixf part changed only its hand-over (`git diff origin/oracle/g4plan..HEAD` on the first-parent line: `.handover/g4plan-fixf.md` only). The plan prototype files and plan tests are the same as on `origin/oracle/g4plan`, so the fixes checked here are the fix3 commit 184f2e8, now on the merged tree. The merge of origin/main changed no plan file.

| Finding | Severity | Fixed / still open / new | Evidence (file:line or test output) |
| --- | --- | --- | --- |
| r3-1 Can't buttons on the 2 live cards open the Kiko sheet | major | Fixed | screens-plan.js:207-208: Saffron card goes to `vote-cant-saffron`, Lantern card goes to `vote-cant`. :239-255: `plCantSheet(behind, place)` names its own place. It uses the floor copy: title "The list stays at 2 places", body "Lantern House stays on. The organiser sees a count, never who or why", dock note "stays on the list". The sheet never names Kiko. Rendered vote-cant shot (light): "Can't go to Lantern House?" with the floor callout. Test: `pass  every Can't button on a vote card goes to a sheet for its own place`, `pass  no sheet names a removed place (Kiko)`, `pass  floor copy: stays on, count only` |
| r3-2 Deciding draws removed Kiko | major | Fixed | screens-plan.js:267-268: `pl-stage two` with Lantern House and Saffron Yard only. styles-plan.css:69-74: ±64px two-card fan, winner lifts. Rendered deciding light and dark: 2 cards, Saffron on top, no Kiko. Test: `pass  deciding lists no removed place`, `pass  deciding draws two cards` |
| r3-3 Removed row runs into the dock when scrolled | minor | Fixed | screens-plan.js:211 `pl-vote-end`, styles-plan.css:104. In the scrolled vote-list shot, the Kiko row ends with clear space above "Lock Saffron Yard now" |
| r3-4 "Keep it" with no confirm, even for a diet limit | minor | Fixed (see new n1) | screens-plan.js:192-194: Keep it removed, row reads "Can't keep: it breaks a diet limit". Test: `pass  removed row cannot be kept (diet limit), no Keep it button` |
| r3-5 Callout title "This place is removed" in past tense | low | Fixed | screens-plan.js:242: new floor title |
| r3-6 Dead `cant` path in plVoters/plVoteCard | low | Fixed | screens-plan.js:37-41, :180. Test: `pass  dead cant count path gone from plVoters` |
| r3-7 Fix part ran as sonnet, medium (rule 4) | low | Still open | `.handover/g4plan-fixf.md:2` says "sonnet, medium". It changed no code, so there is no design risk this round |
| n1 `plRemoved` hard-codes the diet-limit reason for every removed place | minor | New | screens-plan.js:194. Any place removed by a Can't would read "it breaks a diet limit", even for a budget or distance reason. The sheet also says the organiser never sees why. Fix: pass the limit in as a field and show the line only when the place breaks a profile limit |
| n2 Stale comments | low | New | screens-plan.js:191 still says "one plain way back", but the button is gone. styles-plan.css:52 still says "three cards" |
| n3 Floor callout uses the warning tone for news that is good | low | New | screens-plan.js:242 `tone: 'wn', icon: 'info'`. The message is "it stays on". A neutral tone would fit better |
| n4 The organiser is told "the organiser sees a count" | low | Existed before | screens-plan.js:242, :252. The vote list is Amani's view, and Amani is the organiser. r3 suggested naming Amani ("Amani gets a private note") |

Tests run on this Mac (no database or Docker needed; the change is prototype-only and touches no package, so no turbo lint or typecheck applies):
- `bash tests/prototype/g4plan-fix3.sh`: 8 pass, exit 0
- `bash tests/prototype/g4plan-fix2.sh`: 8 pass, exit 0 (last line `pass  deciding: Counting line uses t-2`)
- `node --check design/prototype-v2/screens-plan.js`: syntax ok
- `bash design/prototype-v2/check-kit.sh --list`: "Clean." (rule 8 redeclares a kit name: 0)
- Headless Chrome render, saved outside the repo: vote-list, vote-cant, vote-cant-saffron and deciding in light and dark, plus vote-list scrolled. All rendered. I looked at the vote-list scrolled, vote-cant light, and deciding light and dark shots.

Verdict: both r3 majors are fixed with tests that pass. No blocker or major is open and none is new. The minors and lows above can go to OPEN-ITEMS.md.
