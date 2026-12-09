Status: finished
Model and effort I ran as: sonnet (claude-sonnet-5-5), medium
What I did: the phone app now makes open-vote (group-loop) plans, so their guest links open. Guests can pitch with Tilly's picks off, under the member rules.
Read first: a phone build already installed is NOT covered, and the web app's "New plan" page still makes plans whose guest link says "expired" (items 1 and 2 under "What is left or risky").

Findings table:

| Finding | Change | Test |
| --- | --- | --- |
| 1 blocker: link from a phone-made plan says "expired" | NewPlan.tsx sends `mode: "open"`. Chosen as the smallest safe change: the screens already vote In / Maybe / Pass, which Simple mode refuses, and making the API put every new plan on the loop would also change the web app and every older caller. The phone's screens were adjusted for such a plan: "Pitches each" removed (the loop ignores it), pitch counts follow the loop rules (API view and Pitch screen), "N voted" instead of "N of M" (guests vote too), the result shows the tally and "Locked by the organiser" | apps/api/test/guests/phone-plan.test.ts (3 cases); apps/mobile plan screens.test.tsx (body sends `mode`; new group-loop walk: home, pitch, vote, result, booking) |
| 2 major: guest refused with picks off; turning picks off withdraws guests' places | Only `by_tilly` makes a pitch Tilly's now. A guest's pitch reaches the engine as `guest:<id>` marked `guest`, so it always counts and gets the limit checks. Removed the 403 and the settings trigger | phone-plan.test.ts (5 cases: accepted and wins; picks turned off keeps place and votes; hard limits; removed guest's winner still checked after re-open; anonymous); engine pitches.test.ts; ps11 pgTAP |

Choice that differs from the brief's example: a guest's pitch counts whether or not that guest is still "in" (the brief suggested "counted while the guest is in"). In the group loop every listed place stays on the list, so dropping it from scoring would leave it votable with no limit check.

Files changed:
- Phone: apps/mobile/src/features/plan/screens/{NewPlan,Pitch,Vote,Result}.tsx, logic/rules.ts, __tests__/{fakePlanApi.ts,logic.test.ts,screens.test.tsx}
- API: apps/api/src/modules/plans/{engine,loop,read}.ts, pitches/guest.ts
- Engine: packages/huddle-engine/src/{pitches,types}.ts, test/pitches.test.ts
- Database: supabase/migrations/20261208140000_ps11_01_guest_pitches.sql (edited: it is not on origin/main), supabase/tests/ps11_guest_pitches_test.sql
- Tests and docs: apps/api/test/guests/{phone-plan.test.ts (new),guest-pitch-ask.test.ts}, docs/ops/STAGING.md (step 3 wording)

Wiring files touched: packages/huddle-engine/src/pitches.ts, packages/huddle-engine/src/types.ts, the ps11 migration. packages/contracts was not touched.

Tests run and result (all through the heavy gate, in a few scripts to queue less; my own test database, dropped afterwards):
- Red first, new tests against the code from before the fix (435e6264):
  - phone-plan.test.ts: "Tests 6 failed | 2 passed (8)". The 2 that pass send `mode` themselves; the blocker's red proof is the phone test below.
  - mobile screens.test.tsx: "Tests 2 failed | 14 passed (16)"
  - engine pitches.test.ts: "Tests 1 failed | 10 passed (11)"
- API (guests/, route-table, no-leak, contract plan*, votes*, wiring*, scenarios/, ask module): TWO FILES RED, both listed in the brief as red before. "Test Files 2 failed | 28 passed (30) / Tests 13 failed | 373 passed | 11 expected fail | 2 skipped (399)": scenarios/shapes-bc.test.ts and contract/plans-cancel.test.ts.
- Mobile plan feature: "Test Files 1 failed | 3 passed (4) / Tests 1 failed | 80 passed | 2 skipped (83)": the failure is sheet.test.tsx (WhatsApp button), listed in the brief.
- Web guest tests: "Test Files 12 passed (12) / Tests 155 passed (155)"
- Engine, all: first run "Tests 1 failed | 174 passed (175)", second run "Test Files 14 passed (14) / Tests 175 passed (175)". The failure is a random property test ("raising your vote for the winner never makes it lose"). Replayed with its seed 311012790, it fails the same way before and after this fix, so it is an older fault in the older engine's tie rules. It never makes a guest pitch.
- `turbo run typecheck lint` for api, mobile, huddle-engine: "Tasks: 10 successful, 10 total"
- pgTAP (ps11, 001, 003, 009, g2_group_loop, g2_review_fixes, g2_vote_keys): "Files=7, Tests=1872", exit 0

Self-check against the brief:
- Phone-made plan gives a link that opens and the guest votes: phone-plan "gives a guest link that opens", with the phone test pinning that NewPlan sends `mode: "open"`.
- Phone plan screens work with such a plan: new group-loop walk in screens.test.tsx (against the test stand-in API), and phone-plan "serves the phone's screens" against the real API (vote, lock, result, re-open).
- Picks off, guest pitches and it counts: phone-plan "is taken, and wins the vote like anyone's"; engine test.
- Turning picks off keeps places and votes: phone-plan "stays, with its votes"; pgTAP "the guests' places stay".
- Hard limits and anonymity: phone-plan "gets the group's hard limits", "still gets the limits after its guest is removed", "keeps an anonymous pitch anonymous".
- No file outside the list: `git diff --stat 435e6264` shows only listed paths.
- Hand-over finished and committed (this session does not push).

Known limits:
- No walk on a device or in a browser: the screens were checked by their tests only.
- Phone plans now follow the group-loop rules, which differ from before: no automatic lock when everyone has voted (the organiser locks, or the plan locks on the leader after the closing time); no nudges; no automatic time confirm; the list takes 6 places and each friend suggests 1; friends stop suggesting shortly before closing; the private "may not work for someone" warning after a pitch does not appear (the list still shows the group flag).
- Guests are not in the phone's "Who's coming" list.
- A guest's place still shows as "the crew" on the phone (review finding 4, not changed).

What is left or risky:
1. A phone build already installed still sends the old call, so its links still say "expired" until it is updated.
2. The web app has the same fault: apps/web/src/consumer/plan/NewPlan.tsx (the `createPlan` call, line 81) sends no `mode`. The change is to add `mode: "open",` to that body, then check the web plan pages against such a plan. I did not check them: their pitch counter and vote buttons may not suit it. Outside my file list. It should be owned before F11 is called closed.
3. Older fault, not changed: on a group-loop plan, a place whose member pitcher later said "can't make it", or one of Tilly's picks after picks are turned off, stays on the list without a limit check (apps/api/src/modules/plans/loop.ts, the `scoreAll` call in `loadLoop`, uses the older engine's filter). Guests' places do not have this gap.
4. Older fault: the engine property test above fails on some random seeds.
5. Sibling ps15 also edits plans/* and the phone plan screens. My edits there: engine.ts (pitcher of a pitch), loop.ts (one line), read.ts (loop pitch counts).
6. Staging has not been redeployed (a person does that).

## Founder said
nothing
