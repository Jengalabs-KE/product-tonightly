Status: finished
Model and effort I ran as: Opus 5.5, medium

What I did: Added "Going home" (Uber, Bolt and Little, no drop-off) and "Share my trip" (WhatsApp or SMS, venue name only, no location) to the night screen on web and phone.
Added a "Home safe?" ask to the crew: new route `nightAskHomeSafe`, at most one ask per plan per 30 minutes (`HOME_SAFE_ASK_EVERY_MIN`), enforced on the server. It notifies only members still in who have not said they are home.
New notify type `night_home_safe_ask`. The phone's home-safe screen shows "I'm home" when a friend has asked. Nothing that already worked was rebuilt.

Files changed:
- apps/web/app/(consumer)/night/_night/NightView.tsx, NightPage.tsx, links.ts (`smsUrl`, `shareTripMessage`), load.ts (`askCrewHomeSafe`, `askOffer`, `askNote`), tapGuard.ts (generic, new key `askCrew`)
- apps/web/app/(consumer)/night/_tests/going-home.test.tsx (new), world.ts (fake answers the new route), squareup.test.tsx (route allow-list adds `nightAskHomeSafe`)
- apps/mobile/src/features/night/screens/Night.tsx, screens/HomeSafe.tsx, logic/homeSafe.ts (`shareTripMessage`, `askOffer`, `askNoteText`, `crewAskedMe`), data/useNightMarks.ts (`askCrew`)
- apps/mobile/src/features/night/__tests__/share-trip.test.ts (new), ride-links.test.ts, screens.test.tsx, fakeNightApi.ts, noPayments.test.ts (route allow-list adds `nightAskHomeSafe`)
- apps/api/src/modules/night/routes.ts (handler `nightAskHomeSafe`; `readNight` adds `ask`)
- apps/api/test/contract/night-ask-home-safe.test.ts (new, database)
- packages/contracts/test/night-ask.test.ts (new)
- services/notify/test/templates.test.ts, config-catalogue.test.ts, policy.test.ts, phone-link.test.ts

Wiring files touched:
- packages/contracts/src/night.ts: `HOME_SAFE_ASK_EVERY_MIN = 30`, `NightAskResult`, route `nightAskHomeSafe` (POST /plans/:planId/night/ask-home-safe, no body), optional `ask: { lastAt, nextAt } | null` on `NightView`. Older answers without `ask` still parse.
- services/notify/src/catalogue.ts: type `night_home_safe_ask`. Rules chosen: push only (`whatsapp: "never"`). Outside the per-plan cap (`planCap: "outside"`): a friend asked, and it is about safety. Quiet hours are kept (no `ignoresQuiet`): around tonight's plan they do not hold it anyway (policy step 5). Away from the night, `staleAfterMin: 30` means it is dropped rather than arriving as a 9am "home safe?". Switchable, like `night_home_safe`. Live in decided plans and happened.
- services/notify/src/templates.ts: "Home safe?" / "<first name> asks if you got home. Tap to say you're home safe." Opens tonightly://plan/<id>/home-safe.
- supabase/migrations/20261208140000_pt42_01_night_asks.sql: table `plan_night_asks` (plan_id primary key, asked_by, asked_at). RLS on, no policy, service key only. No place column.
- supabase/tests/001_coverage_test.sql: `plan_night_asks` added to the service-only list.

Tests run and result (no database; run here in a cloud container):
- `pnpm install --frozen-lockfile`: packages installed, but the command exits with ERR_PNPM_IGNORED_BUILDS (esbuild and sharp build scripts not approved). This is the environment, not the change. I built ui-web, analytics, fixtures, geo, huddle-engine and payments locally (dist is not committed) so the tests could load them.
- `pnpm turbo run ...` could not start any task here ("Exec format error" when turbo spawns). I ran the same scripts with `pnpm --filter`:
  - `pnpm --filter @tonightly/mobile --filter @tonightly/web --filter @tonightly/api --filter @tonightly/contracts --filter @tonightly/notify run lint`: pass (all 5 "Done")
  - the same with `run typecheck`: pass (all 5 "Done")
- apps/mobile `npx vitest run src/features/night` (existing night tests plus new): pass
  `Test Files  8 passed (8)` / `Tests  141 passed (141)`
- apps/web `npx vitest run -c "app/(consumer)/night/vitest.config.ts"` (night.test, squareup.test, going-home.test): pass
  `Test Files  3 passed (3)` / `Tests  84 passed (84)`
- services/notify `npx vitest run` (templates, catalogue, policy, phone-link and the rest): pass
  `Test Files  11 passed (11)` / `Tests  228 passed (228)`
- packages/contracts `npx vitest run`: pass
  `Test Files  4 passed (4)` / `Tests  31 passed (31)`

For the batched server gate (need Postgres; not run here):
- apps/api/test/contract/night-ask-home-safe.test.ts (new): who is asked, the 30-minute limit, two at once, the limit passing, nobody to ask, refusals, no-location columns and payload, "I'm home safe" unchanged.
  Command: `pnpm --filter @tonightly/api exec vitest run test/contract/night-ask-home-safe.test.ts`
- apps/api/test/contract/night-homesafe.test.ts and wiring2.test.ts (existing; `getNight` now also reads `plan_night_asks`)
- apps/api/test/route-table.test.ts: the new route is mounted once. It needs no database, but the API's vitest global setup starts one.
- supabase/tests/001_coverage_test.sql (pgTAP; `plan_night_asks` is service-only)
- services/notify/test/db/* (unchanged code paths; the new type goes through the same delivery)

Self-check against the brief:
- Web and phone show Bolt, Uber and Little for going home, with no venue as drop-off and no made-up parameter: true. ride-links.test.ts has a new "going home" case with the exact URLs. going-home.test.tsx draws the web page: links present, no dropoff, pin, address or venue name. screens.test.tsx "going home and share my trip" taps all three on the phone and checks the URLs.
- "Share my trip" names the venue being left, with no home address or live location: true. Unit tests run with and without a venue (phone share-trip.test.ts, web going-home.test.tsx). Screen tests decode the WhatsApp text: no maps link, no pin, no address.
- A ping notifies only members still in who have not said they are home, never the sender or someone who left: written as contract cases (server gate). Covered in the fakes too: web `world.notified`, phone `night.notified`.
- A second ping inside the limit, and two at once, send nothing more and say why: contract cases (server gate). The server locks the plan row, checks the last ask, then writes the ask row only when the old one is at least 30 minutes old. The answer is `outcome: "too_soon"` with `night.ask.nextAt`, and the screens say "You can ask again at …".
- A non-member, an undecided or called-off plan, or one not yet started cannot ping: contract case (404, 409, 409, 409). A "maybe" member gets 409 too.
- When everyone is home the ping is not offered: true. Web test "when everyone else still in is home, the ask is not offered"; phone screens test with the same name; `askOffer` unit tests.
- No location is sent or stored: packages/contracts/test/night-ask.test.ts walks every key of `NightAskResult` and `NightView` and finds no place-like key. The route has no body. The contract test checks the table's columns and the payload keys.
- Existing "I'm home safe" behaviour and tests unchanged: all existing phone and web night tests pass. The home-safe screen shows its check card exactly as before unless a friend has asked (new test "without an ask … unchanged"). The night-homesafe contract test file is untouched.
- Hand-over lists the database tests owed, says finished, and is pushed: yes.

Known limits:
- Guests without the app, and anyone with notifications off or a dead phone, get no push. The ask is push only, with an in-app row. Plansy does not text or call anyone, and the screens say "Plansy doesn't check on anyone by itself."
- A dead phone cannot send "Share my trip" or answer an ask; nothing tells the trusted contact by itself (unchanged from before).
- The ask counts "still in" as plan state `in`. A "maybe" can neither ask nor be asked. "I'm home safe" still tells everyone not out, as before.
- The phone's "Share my trip" analytics event reuses `share_to_whatsapp` with `what: "plan"` (no new event name added).
- The web night page cannot open the notification's tonightly:// link. On the web the "I'm home safe" button is already on the night page.

What is left or risky:
- The database tests are written but not run. They assume three things: an admin update can move `agreed_window` into the past, `setMyState` to "maybe" or "out" works on a booked plan, and `tstzrange(...)` is accepted for both window columns. Check these at the server gate.
- The prototype v3 does not draw these blocks. I used the existing night-screen parts (Section, Button, Notice) with no redesign. No new screenshots.

## Founder said
nothing
