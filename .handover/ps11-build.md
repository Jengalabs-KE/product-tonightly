Status: finished
Model and effort I ran as: Sonnet 5.5, high
What I did: a guest with a shared link and no account can now pitch a spot and ask Tilly, as well as open and vote. Staging passes the optional guest secret, and the runbook has the redeploy and check.
Read first: the phone app still makes plans the older way, and a guest link to one of those says "This link has expired" on any build (first item under "What is left or risky").

Files changed:
- API: apps/api/src/modules/guests/routes.ts, pitches/routes.ts, pitches/guest.ts (new), pitches/room.ts (new), ask/guest.ts (new), apps/api/src/lib/limits.ts
- Web guest page, all under apps/web/app/(guest)/: _components/guest/Extras.tsx (new), GuestApp.tsx, _lib/guest/{backend,client,contract,http,mock,outcome}.ts, guest-api/[code]/[action]/route.ts, _styles/guest-v2.css
- Contracts: packages/contracts/src/guests.ts, plans.ts
- Database: supabase/migrations/20261208140000_ps11_01_guest_pitches.sql (new)
- Staging: infra/staging/compose.yaml, staging.env.example, test-staging.sh, docs/ops/STAGING.md
- Tests: apps/api/test/guests/guest-pitch-ask.test.ts (new), apps/web/app/(guest)/_tests/guest-extras.test.ts (new), packages/contracts/test/guests.test.ts, supabase/tests/ps11_guest_pitches_test.sql (new)

Wiring files touched: apps/api/src/lib/limits.ts, packages/contracts/src/guests.ts, packages/contracts/src/plans.ts, the new migration, infra/staging/compose.yaml. apps/api/src/app.ts was not needed.

Tests run and result (through the heavy gate; one run of the final code unless said):
- `turbo run typecheck lint` for api, web, contracts: PASS. "Tasks: 11 successful, 11 total", exit 0.
- `vitest run --root packages/contracts`: PASS. "Test Files 3 passed (3) / Tests 27 passed (27)"
- `vitest run --root apps/web "app/(guest)/_tests"`: PASS. "Test Files 12 passed (12) / Tests 155 passed (155)"
- `vitest run --root apps/api` (guests/, route-table, no-leak, guest-site-ip, coverage, the plan and vote contract files, wiring, scenarios/): ONE FILE RED, not from this work. "Test Files 1 failed | 24 passed (25) / Tests 11 failed | 267 passed | 11 expected fail | 2 skipped (291)". All 11, and the 2 failed suites, are in test/scenarios/shapes-bc.test.ts ("K13 is 2 hours before the table"). I ran that file on the code from before ps11 (be46a4d5 sources, without my migration): "Tests 11 failed | 1 passed | 2 expected fail | 2 skipped (16)", the same failures. It ran around 22:00 Nairobi time; I did not find out whether it depends on the time of day.
- New API file: 19 of 19 pass.
- Database tests (pgTAP: the new file plus 001, 003, 009 and the three g2 files): PASS. "Files=7, Tests=1875"
- `bash infra/staging/test-staging.sh` (static checks and a dry run; nothing deployed): 19 of 19 ok.
- By hand: the web app and API run locally on ports 5181 and 5186 with made-up places. Open, join, search, pitch, vote and ask worked through the web app. At phone size, light and dark: no page errors, no sideways scroll. Both servers are stopped and the test databases dropped.

Self-check against the brief:
- Guest with no account opens a v2 link and votes; whole path: API test "opens the link, joins, votes, finds a spot, suggests it and asks Tilly", plus the local walk.
- A joined guest pitches and everyone sees it: same test; the walk showed the place on the guest page; members read it through plan_pitches.
- Refusals, one case each (limit, decided plan, suggestions closed, reset or switched-off link, another plan's token, removed guest): API tests under "a guest's pitch".
- Anonymous pitches never show the guest's name: API test "an anonymous pitch never shows the guest's name" and the database test.
- Ask Tilly with no member personal data: test "uses and says nothing of any member's diet, allergy, budget, start or name" plants it and looks. No model is called, so there is no prompt to a host; the test with a model switched on records no call.
- Past the daily limit is 429 and nothing runs: API test "past the guest's daily limit is 429, nothing runs, and the plan's allowance is not used".
- Guest page shows both actions and the error states: page tests in guest-extras.test.ts.
- STAGING.md has the redeploy and check: section "Redeploy and check a guest link", read against deploy.sh; its sign-in and create-plan calls were run against a local API.

Choices a reviewer should know:
- Ask Tilly for guests uses the rules only (free, no model), the plan's own area and time, and stores nothing but the daily count. Limits: 10 a day per guest, 40 a day per plan.
- A visitor taps "I'm in" before pitching or asking, because joining counts them as in.
- While the organiser has Tilly's picks off, guests cannot pitch, and turning it off withdraws guests' places. Reason: the vote treats a place with no member behind it as Tilly's and would not check the group's limits on it.

Known limits:
- Simple plans have "Suggest another" off by default, so guests (like members) cannot pitch on them unless the organiser turns it on.
- A guest is a browser. Someone with the link can join again in a fresh browser and get another pitch and another 10 questions. The caps that hold are 20 link joins an hour, 40 questions a plan a day and the size of the list. The organiser can remove guests or reset the link.
- The guest's place search lists any live listed place, including gyms and spas.
- Where a plan has no area, Tilly takes the area of its first place.
- On staging all guests share one request limit: the front door (Caddy) shows every visitor as one address, even with GUEST_GATEWAY_SECRET set.

What is left or risky:
1. **The phone app's links.** apps/mobile/src/features/plan/screens/NewPlan.tsx (the createPlan call, line 94) sends no preset, mode, shape or options, so it makes an older-style plan, and the guest routes answer "link gone" for those. This is a second cause of "expired" (F11), and a redeploy does not fix it. The change is to send `mode` (for example `mode: "open"`, which also lets guests pitch). I did NOT check that the phone's plan screens work with such a plan (plan/12 G6). Someone must own this before F11 is closed.
   What else I found: main opens a link to a newer-style plan correctly. "Expired" is also shown, on purpose, for a reset or switched-off link and a cancelled or expired plan. A missing API address shows "can't open this right now", not "expired".
2. **The staging redeploy has NOT been run.** Steps for the person who runs it: docs/ops/STAGING.md, "Redeploy and check a guest link" (merge to main, `git pull --ff-only`, `deploy.sh deploy` dry run, then `--apply`, make the test plan, open the link). The new migration is applied by the deploy.
3. Going-out places only (plan/19 1.3, another part): apply that filter to `findGuestSpots` in apps/api/src/modules/guests/routes.ts when both are merged.
4. Phone app, guest pitches show as "the crew": apps/mobile/src/features/plan/screens/Pitch.tsx:99 and Vote.tsx:86 should show `p.guestName` when it is set.
5. To let guests pitch with Tilly's picks off: apps/api/src/modules/plans/engine.ts:194 treats a pitch with no `pitchedBy` as Tilly's; it needs to count a guest's pitch as a person's. Then the 403 in pitches/guest.ts and the withdraw trigger can go.
6. apps/api/src/modules/pitches/room.ts repeats the "which place is swapped out" logic of plans/list.ts (not mine to change), so keep the two together.
7. apps/api/test/scenarios/shapes-bc.test.ts is red before and after this work (see Tests).

## Founder said
nothing
