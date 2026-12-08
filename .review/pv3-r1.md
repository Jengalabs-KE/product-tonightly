# Review: prototype v3, round 1 (first pass, in progress)

Reviewer: fresh session, Opus 5.5, effort high. Branch reviewed: `oracle/pv3` at fca25c17, against `main` (5da80a5e).
Status: first findings from reading the code; shots and the full walk still to come. This file is replaced as the review goes on.

Round: 1
Findings: 4
Blockers: 2
Majors: 2
1. [blocker] screens-plan.js:169 `decided` One static "It’s on" screen ("All 6 voted. Moto Choma Garden won with 5 yes") ends every path, so the Simply decide journey (second best Mlima Rooftop offered) ends on the wrong place and a vote that never happened. Fix: draw the decided state per path, and a waiting state after "Offer Mlima Rooftop".
2. [blocker] screens-takes.js:42 `take-posted` Leave a Take for Moto Choma Garden ends on Mlima Rooftop's place page, and the new Take is not shown. Fix: show Moto Choma Garden with the new Take first.
3. [major] screens-plan.js:115, screens-explore.js:108 Pitches never land and the cap disagrees: "2 of 3 pitches left" vs "2 of 2"; Mlima is "Already pitched by Zawadi" yet Add to plan offers to pitch it; the guest's pitch is missing from the guest vote. Fix: one cap, and show each new pitch.
4. [major] screens-today.js:81, screens-account.js:55 No location consent is drawn (Near me, Right now, "from you" distances), and allergies, a health fact, link to the contacts consent screen. Fix: draw location and health consent screens.

Tests: pass
Verdict: fix needed
