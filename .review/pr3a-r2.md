# UX review: prototype v3, round 2 (task pr3a, R3a)

Reviewer: a fresh session that did not design, build or fix prototype v3, and did not write round 1. Model opus, effort high. 9 Dec 2026.
Reviewed: `oracle/pr3a` at `origin/oracle/pr3a`, the fix diff only (`git diff 34fb2362 oracle/pr3a`, shots excluded: 13 files). Walked on a `git archive` copy of `design/prototype-v3` in my scratch folder, never in the checkout. 161 screens.

## In short

The fix did most of what round 1 asked. The vote no longer opens during pitching, on any path. Groups of 3 and 12 each walk to their own "It's on". "Pick myself" locks the plan in. A guest can reach Tilly's entry. Me has a Privacy screen. Every journey round 1 passed still passes, in light and dark.

It is not done. Seven of round 1's majors are only partly fixed or still open:
- **A friend still reaches the organiser's controls.** After answering "Still coming?", "Back to my plans" leads in two more taps to the organiser's "Change the table" and "Ask to change to 5". The friend's "Voting is open" screen has the organiser's "…" (call off).
- **A no-account organiser's own plan sends them into Amani's plan.** "Share on WhatsApp" and "Pitch a spot" open "Amani invited you: Friday choma night". No-account Today still opens Amani's Activity and Today.
- **The group of 3 loses its group** when the organiser sets the time, the kind of night or who is coming.
- **Simply decide still turns into a vote** through "Search for another place".
- **Health facts can be switched back on with no consent**, and the "deleted" Halal comes back.
- **A late guest can still join and pitch**: "Ask Tilly", then "Not now", lands on the pitching invite.
- Booking status, organiser confirm, Tilly's answers and square up are still not drawn. Those belong to other rows (3.4, 3.5) or to Nilay, not to this task.

## Round 1's majors

How I checked: Playwright taps at 390 by 844, each tap on the visible control on top (Playwright refuses a covered element). The major and regression walks ran in light and dark; the extra attack walks in light. I also dumped every link on all 161 screens and searched paths between them. 47 walks for the majors, 11 extra attack walks, 24 regression walks.

| # | Round 1 major | Now | How I checked |
| --- | --- | --- | --- |
| 1 | Voting opens before pitching closes | fixed | `plan-join`, `plan-join-2`, `plan-join-friend`, `plan-12`, `plan-12-after`, `plan-3-after`: "Preview the vote" opens a read-only preview ("Nobody can vote yet", no Yes or Maybe). `guest-pitch`: Pitch and Skip both end on `guest-pitched` ("We'll send you the vote at 6pm"). A path search from 20 pitching screens finds no live vote screen unless it goes through the Today or Activity tab (later in time). `activity` → "Voting closes at 7pm" → `vote-open` → `vote-list` → `decided` works. |
| 2 | Groups of 3 and 12 | partly (finding 3) | `plans` → "Work Fridays" → `new-plan-3` → … → `vote-preview-3`; `activity` → `vote-open-3` → `vote-3` → `decided-3`; `activity` → `vote-open-12` → `vote-12` → `decided-12`. All pass. But on `new-plan-3` the Time, Who and kind-of-night taps all land on Uni crew · 6. |
| 3 | Simply decide "Pick myself" became a vote | partly (finding 4) | `second-best` → "Pick myself" → `pick-myself` → `decided-own-sauti` ("No vote ran"). Mlima Rooftop and Stage Nine Bar can each be chosen, sent and kept. But `simply-decide` → "Search for another place" → `pitch-search` → `plan-join-2`, a Join and pitch vote. |
| 4 | No-account organiser; guest tabs | partly (finding 2) | `place-guest` → Add to plan → keep on this phone → `no-account-me` → `no-account-plan` (Mlima Rooftop) works. Guest tab bars open guest screens. But the plan's "Share on WhatsApp" and "Pitch a spot" open Amani's plan. `today-guest` bell → Amani's `activity`. Explore tab → `explore` → Plans tab → Amani's `plans`. |
| 5 | Organiser confirm/override (3.4); booking status (3.5) | still open, other owners (finding 7) | `decided` → "Book with Tilly" → `book-entry-note` ("not drawn yet", names no place) → `plans`. No more landing on a losing place. "Runner-up" still only opens a place page. |
| 6 | Tilly not drawn; "Ask" opened search | still open, other owner (finding 8) | `today` → Ask Tilly → `tilly-entry` → "Ask (entry point only)" → `tilly-not-drawn` → Back → `today`. The wrong landing is fixed and labelled. Tilly's answers are still not drawn. |
| 7 | A guest could not ask Tilly | fixed (entry only) | `guest-join` → "Ask Tilly" → `guest-tilly` ("No account needed") → `guest-tilly-not-drawn` → Back. The entry sits on seven guest screens. Its "Not now" is a problem for late guests (finding 6). |
| 8 | A friend's "Yes" opened the organiser's table change | partly (finding 1) | `activity` → `still-coming` → Yes, Late or No → `coming-*` ("Amani is told"). The table line says "if the table is confirmed". But `coming-no` → "Back to my plans" → "Tonight" → `plan-tonight` → `resize` → "Ask to change to 5" works for the friend. |
| 9 | Getting home not drawn | fixed for R3a | `plans` → Tonight → `plan-tonight` → Getting home → `getting-home` (Bolt, Uber, Little, Share my trip, Home safe, each labelled "Stand-in") → `home-safe`. plan/17 puts T42 under row 3.5, so that session owns the real design. A friend cannot reach it (finding 12). |
| 10 | Square up not drawn | still open, other owner (finding 9) | `decided` and `plan-tonight` → "Square up later" → `square-up-note` ("not drawn yet", "Plansy never holds money"). Honest, but the journey cannot be done. |
| 11 | No Privacy screen in Me | partly (finding 5) | `me` → "Privacy and consents" → `privacy` (Contacts, Location, Health facts) → `privacy-ask` → "Turn off and delete" → `privacy-health-off`. But one tap on the Off row turns health facts on again, with no consent. Location and Contacts cannot be tapped. |
| 12 | No state for a late guest | partly (finding 6) | `guest-activity` → each of `guest-late-voting`, `guest-late-closed`, `guest-late-decided`, `guest-late-off`. None has "Join and pitch". But "Ask Tilly" → "Not now", and "See the plan" after voting, both land on the pitching invite. |

## Findings

Round: 2
Findings: 15
Blockers: 0
Majors: 9
1. [major] `coming-yes`, `coming-late`, `coming-no`, `vote-open`, `plan-join-friend`, `vote-list`: a friend still reaches organiser actions in normal use (round 1 major 8, partly fixed). After answering, "Back to my plans" → `plans` → "Friday choma night · Tonight" → `plan-tonight` → "Change the table from 6 to 5?" → `resize` → "Ask to change to 5" (4 taps). On the friend's vote journey (`activity` → `vote-open`), the "…" button opens `plan-calloff-ask` (call off). On `plan-join-friend`, "Nudge 1" opens the organiser's `plan-join`. From the friend's `vote-list`, "a tie at 7pm" → `vote-ended` → "Pick Moto Choma Garden" picks for the group. The root is round 1's minor 27: the friend uses Amani's app. Fix: give the friend's screens their own targets, as the guest tabs now do. "Back to my plans" goes to a friend Plans or Activity whose Tonight card opens `still-coming`. Add a friend `vote-open` with no "…". Remove Nudge from `plan-join-friend`. Remove the organiser's time-up links from the friend's vote. Owner: pv3.
2. [major] `no-account-plan`, `today-guest`, `no-account-me`: a no-account person still lands in Amani's screens (round 1 major 4, partly fixed). On their own plan (Mlima Rooftop, `plansy.app/p/mlima-fri`), "Share on WhatsApp" opens `guest-join` ("Amani invited you · Friday choma night"). "Pitch a spot" opens `guest-pitch` for `plansy.app/p/friday-choma` and ends "Kona Late is in the list" of Amani's plan. On `today-guest`, the bell opens Amani's `activity` ("Amani invited you"). The Tonight and Tomorrow chips open the signed-in `today`. Ask Tilly opens `tilly-entry` over the signed-in Today. "Want to go · See all" opens Amani's `me`. The Explore tab opens `explore`, whose Plans and Me tabs are Amani's. Appearance → `me-theme` → Amani's `me`. Fix: a share note for the person's own link that returns to `no-account-plan`; a pitch search for their own plan that returns to it; guest targets for `today-guest`'s header, chips and rows and for `explore` in guest mode. Owner: pv3.
3. [major] `new-plan-3`, `new-plan-3-vote`, `time-picker`, `add-people`: the group of 3 loses its group in normal use (round 1 major 2, partly fixed). Tapping a kind of night (Brunch … Party), Time → Done, or Who → Done on `new-plan-3` or `new-plan-3-vote` lands on `new-plan`: "Uni crew · 6", Simply decide. Setting the time is a normal step, so the organiser of 3 ends in the group of 6. Also open (named by the fix): "Show me strong options" for 3 opens "Strong options for 6, Friday 8pm", and "Invite people" on `plan-solo` opens the Uni crew picker. Fix: carry the group through the slots, `time-picker` and `add-people` (Done back to `new-plan-3` or `new-plan-3-vote`); draw Simply decide for 3, or mark that screen "for 6" on the 3 path. Owner: pv3.
4. [major] `simply-decide` "Search for another place": Simply decide still becomes a vote (round 1 major 3, partly fixed). It opens `pitch-search` ("2 pitches each for 6 people. You have 1 of 2 left"), and pitching ends on `plan-join-2`, a Join and pitch plan with a vote at 6pm. This is the same fault as round 1's "Pick myself", through the other link on the same screen. Fix: point it at `pick-myself`, or at a search whose choice is sent as the Simply decide pick. Owner: pv3.
5. [major] `privacy-health-off`, `privacy`: health facts can be turned back on with no consent (round 1 major 11, partly fixed). After "Turn off and delete", the Health facts row ("Off. Your food needs were deleted") opens `privacy`: "On. Halal is kept to filter places". There is no consent sheet, and the deleted need comes back. Kenya Data Protection Act 2019 and the prototype's own rule ("health facts have their own yes") are got round in one tap. The Location and Contacts switches cannot be tapped, so location cannot be turned off. Fix: the Off row opens `health-consent`, then the food needs, starting empty; Location and Contacts each get a turn-off sheet like `privacy-ask`. Owner: pv3.
6. [major] `guest-late-closed`, `guest-late-voting`, `guest-tilly`, `guest-done`: a late guest can still join and pitch (round 1 major 12, partly fixed). From "Voting closed at 7pm" (`guest-late-closed`) or "Voting is open" (`guest-late-voting`), "Ask Tilly" → "Not now" (also the dim, and Back on the Tilly note) lands on `guest-join`: "pitching closes 6pm", "Join and pitch" → `guest-pitch` → `guest-pitched`. After voting, `guest-done` → "See the plan" also lands on `guest-join`. Late states are drawn only for the browser. A friend with the app who opens the invite late still gets "Join and pitch by 6pm". Fix: Tilly's sheet and note go back to the screen they came from; "See the plan" after voting opens a read-only "You voted" plan; add a late version of `join` for the app. Owner: pv3 (screens); the 3.4 session (what a late person may do).
7. [major] `decided*`, `book-entry-note`, `book-tilly`: decide and book cannot be finished (round 1 major 5, still open). Organiser confirm or override after a vote is not drawn: "Runner-up" only opens a place page. The booking status is not drawn either. The stand-ins are honest, and no booking path lands on a losing place any more. This is not pv3's to fix. Owners: the 3.4 session (confirm or override) and the 3.5 session (booking status). The orchestrator should close this R3a journey on their work, or take it out of R3a's list.
8. [major] `tilly-entry`, `tilly-not-drawn`, `guest-tilly`: Tilly's answers are not drawn: recommend, book, change, cancel, declined, waitlist (round 1 major 6, still open). The entry is fixed and labelled "entry point only". This is not pv3's to fix. Owner: the 3.5 session.
9. [major] `square-up-note`: square up (T40, bill split and who has paid) cannot be done (round 1 major 10, still open). The note is honest and says "Plansy never holds money". This is not pv3's to fix. plan/17 gives T40 to P3 with no named design row, and the 3b.3 logic row needs a design first. Owner: the orchestrator, with Nilay's answer on where bill split lives.
10. [minor] `design/prototype-v3/check.py` (pr3a block): the new checks pass while findings 1 to 6 are open. `reach()` stops at every tab-bar screen (`HUBS`), so `never()` from `coming-*` cannot see `plans` → `plan-tonight` → `resize`. The guest sweep does not include `today-guest`'s own links (bell, chips) or `explore`. No `tap()` covers `new-plan-3` → `time-picker`, the late guest's Tilly exits, or `privacy-health-off`'s row. `tap()` checks only that a link exists, not that it is on top. Fix: walk through tab screens for friend and guest starts (the friend and guest tabs are not "later in time"); add `today-guest` and guest `explore` to the guest sweep; add `lacks()` lines for the exits above; check that each `tap()` target is on top. Owner: pv3.
11. [minor] `plan-3`, `vote-open-3`, `vote-open-12`: the "…" button opens `plan-calloff-ask` for "Friday choma night · Uni crew", and Undo returns to the group of 6's `plan-join`. Fix: a call-off sheet for each plan, or hide "…" on these screens. Owner: pv3.
12. [minor] Getting home is reachable only from the organiser's `plan-tonight`. The friend's night (`still-coming`, `coming-*`) has no Getting home link and no way to answer "Home safe?", though `getting-home` says "Each person answers with one tap". Fix: a Getting home row on the friend's night, and a friend "I'm home safe" state. Owner: pv3 for the entry; the 3.5 session for T42.
13. [minor] `vote-12` → `decided-12`: the vote says "9 of 12 voted" and Moto Choma Garden "6 yes". One Yes ends on "All 12 voted. Moto Choma Garden won with 8 yes". Fix: show the vote at 11 of 12 before the last Yes, or word the result to match. Owner: pv3.
14. [minor] `plans`: "Friday choma night" shows twice: "Tonight · 8pm · Moto Choma Garden" and "Fri 12 Dec · 8pm · Join and pitch · Pitching". "Date night" still opens Friday choma night. A first-time person cannot tell these are the same plan at two times. Fix: label the stand-ins ("Same plan, later") or rename one. Owner: pv3.
15. [low] `vote-list`, `vote-3`, `vote-12`: the last vote reaches "It's on" by a text link under the list, or by Yes on the first card only. Yes on the other cards stays put. Fix: let the voter's last answer on any card lead on. Owner: pv3.
Tests: pass
Verdict: fix needed

## Rules (look-for 4)

- Plain English: the new screens read plainly. No personal data: names and numbers are made up. No vendor mention in the fix diff (I checked the diff text). No secrets.
- Consent: contacts, location and health facts are still asked before use. Turning health facts back on skips consent (finding 5).
- Money and booking: nothing books or holds money without a tap. `book-entry-note`, `book-tilly`, `getting-home` and `square-up-note` all say nothing is booked, sent or held. `resize` asks before sending, but a friend can reach it (finding 1).

## Landing risk (look-for 5)

`git fetch origin main`, then `git log b99220ed..origin/main -- design/prototype-v3/` prints nothing. `design/prototype-v3/` has not changed on `origin/main` since b99220edb09980785c84836174397d82fb1609e5. No conflict expected from main. (pr2 may still change the folder on its own branch.)

## Tests

Both run on the `git archive` copy in my scratch folder only (never in the checkout), each under `timeout 900`. Both pass, but `check.py` passing does not prove the journeys (finding 10).

`timeout 900 python3 <copy>/design/prototype-v3/shoot.py`: exit 0.
```
…
tilly-entry-dark.png
322 shots for 161 screens
```

`timeout 900 python3 <copy>/design/prototype-v3/check.py`: exit 0.
```
…
journey ok to tap: Health facts have their own yes (3 screens)
161 screens, 322 shots expected, 13 art files used
PASS
```

My own checks (scripts in my scratch folder, not committed): a Playwright dump of every link on all 161 screens, with whether it is on top; a path search over that dump; 47 major walks and 24 regression walks in light and dark, and 11 attack walks in light. Every regression walk (sign-up, sign-in, first open, Today, Explore, place page, Simply decide, second best, group of 1, full vote organiser and friend, friend food need, guest join, group of 12 pitching, tie, no votes, call off and undo, Leave a Take, location first) ended where it should, in both themes.
