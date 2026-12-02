# Hand-over: p1wire-rev2 (review round 2)

Status: finished
Model and effort: opus, high
What I did: reviewed the fix1 diff on oracle/p1wire (9753b77) against the round 1 findings. I ran the full API tests, typecheck, lint, the contracts tests, the Takes and Ask suites and the build on a local Supabase stack, then made 24 attacks: the built server's notify drain, and upload and read links against real Storage.
Result: Round 2, 10 findings, 0 blockers, 0 majors. Tests: pass. Verdict: minors only. See .review/p1wire-r2.md.
- All three round 1 majors are fixed: the drain runs in the built dist/server.js; `POST /me/uploads` takes the phone's body; Take photos come with signed read links that work and are given only to people who may see the Take. Round 1 minor 6 (the cap race) is fixed too.
- The minors for OPEN-ITEMS:
  - the phone's voice-note upload now gets a confusing 400;
  - profile photos are not signed outside Take views;
  - the phone does not read `photos[].url` yet (mobile lane);
  - each photo costs one Storage call;
  - round 1 minors 4, 5 and 7 and lows 8 and 9 are still open.
Files changed: .review/p1wire-r2.md, .handover/p1wire-rev2.md (nothing else; the probe test was deleted).
Blocked on: nothing.

## Founder said

(nothing)
