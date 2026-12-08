Status: blocked
Model and effort I ran as: Sonnet 5.5 (claude-sonnet-5-5), high

What I did: Put the Plansy mark, wordmark and icon in both UI kits and admin, and changed the old name to Plansy in screen and message text.
Added `tests/unit/visible-name.test.ts`, extended the brand asset test, and renamed stored source names where web and admin show them.
All committed on `oracle/ps12-build-a1`. Nothing pushed.

## Blocked on
One line outside the files this part may touch: `services/payments/test/rules-d1-d12.test.ts:66` still expects
`"No fee for you. The venue pays Tonightly's fee."`. The app now says `Plansy's fee`, so this test is red.
**Question:** may I change that one line to `Plansy's`? (Or the merge seat can change it.)

Three other checks are red and are not caused by this part. Say if you want me to fix any of them:
1. Phone, `apps/mobile/src/features/plan/__tests__/sheet.test.tsx` "Message them on WhatsApp…": it books Sat 5 Dec,
   now past, and does not pin the clock. With `clockIs(FRIDAY_3PM);` added the file passed (35 passed, 2 skipped).
   I took the line out again. It is a one-line fix inside my folders.
2. API, `apps/api/test/contract/plans-cancel.test.ts`, 2 tests (check-in refused as too early; extra timers). They fail
   the same way with my only change to the plans routes (one message) undone. Cause not looked into.
3. Typecheck of the root `tests` package: `apps/mobile/src/shell/optimistic.ts(4,59): error TS6142` ('--jsx' is not set).
   I changed neither that file nor the test that imports it. I did not run it on the starting commit.

## Files changed
- apps/admin: `app/icon.svg` (new), `app/layout.tsx`, `app/refused/page.tsx`, `app/sign-in/page.tsx`,
  `app/(console)/{layout,staff/page,places/[id]/page,events/[id]/page,queue/page,queue/[id]/page,sources/page}.tsx`,
  `src/components/QueueBench.tsx`, `src/lib/brandWords.ts` (new)
- apps/api/src: `config.ts`, `modules/{auth/otp,auth/routes,crews/routes,plans/routes,submissions/queue,takes/contract,takes/takes,whatsapp/config,whatsapp/contract}.ts`
- API tests: `src/modules/takes/test/{helpers,takes.test}.ts`, `src/modules/whatsapp/{test-offline/people.test,test/review-fixes.test,test/webhook.test}.ts`, `test/{auth/sign-in.test,submissions/submissions.test}.ts`
- apps/mobile/src: `features/me/data/say.ts`, `features/plan/logic/invite.ts`, `features/plan/screens/Result.tsx`, `features/settings/consents.ts`, `shell/brand.tsx`
- apps/web/app/(consumer): `page.tsx`, `_lib/{TakesPanel.tsx,takes.ts}`, `events/[eventId]/[[...slug]]/page.tsx`, `places/[placeId]/[[...slug]]/page.tsx`, `get-the-app/page.tsx`, `privacy/page.tsx`, `me/privacy/_parts/{PrivacyScreen.tsx,rights-api.ts}`, `search/{model.ts,search.test.tsx}`, `takes/_tests/takes.test.tsx`
- apps/web/app/(guest): `_components/party/PartyApp.tsx`, `_components/plan/{GetTheApp,ItsOn,VoteCard}.tsx`, `_lib/ics.ts`
- apps/web/app/(venue): `_components/{Shell,SignIn,VenueHome,bookings/BookingsPage,claim/ClaimFlow,help/HelpPage,listing/BookingCard,takes/TakesPage}.tsx`, `_lib/{errors,labels,terms-full,terms,types}.ts`, `venues/terms/page.tsx`, `_e2e/{f10.mjs,gen-terms.py}`
- apps/web: `src/consumer/{components/Logo.tsx,components/Nav.tsx,lib/brandWords.ts (new),me/Privacy.tsx,plan/SquareUp.tsx,plan/chatMine.ts,plan/_tests/views.test.tsx,session/SessionProvider.tsx,test/brand-assets.test.ts,test/chatMine.test.ts}`; removed `public/tonightly-{mark,wordmark,wordmark-dark}.svg`
- packages/ui-web and ui-native: `src/art/svg.ts`, `src/components/Art.tsx`, `src/gallery/Gallery.tsx`, `src/icons/custom.ts`, `src/index.ts`, `gallery/index.html`, `test/__snapshots__/snapshots.test.tsx.snap`; ui-web also `src/styles/kit.css`
- packages/contracts/src/submissions.ts
- services: `agents/src/{booking/agent,booking/reply,plan/manager}.ts`; `notify/src/{catalogue,templates}.ts`; `payments/src/{intents,provider,refund-policy,refunds,rules,shares,types}.ts`; `trust/src/{rules,weight}.ts`
- services/whatsapp: `GO-LIVE.md`, `evals/scope-cases.ts`, `meta/{TEMPLATES.md,VENUE-TEMPLATES.md,templates.json,venue-templates.json}`, `src/{cli/simulate,config,flows/venue,privacy/consent,sim/scenario,templates/catalogue,templates/copy,templates/pack,venue/apply,venue/templates}.ts`, `test/{gateway,go-live,people/done-when,review-fixes,scope-guard,user-flows,venue-flows,venue/templates,weekend-ideas}.test.ts`
- `docs/store/{data-safety-and-privacy-labels,listing}.md`, `scripts/render-icons.mjs`
- tests: `unit/visible-name.test.ts` (new), `e2e/flows.ts`, `e2e/mobile/config.yaml`, `e2e/mobile/flows/f05-booking.yaml`

Wiring files touched: none. (`src/index.ts` in both kits changed in a comment only; `apps/api/src/config.ts` changed only the default SMS sender name.)

## Tests run and result
All through the `heavy` gate. I ran each changed package's whole test suite.

`turbo test` (every changed package except the API):
```
ui-web            Test Files 14 passed (14)            Tests 1268 passed (1268)
ui-native         Test Files 15 passed (15)            Tests 1248 passed (1248)
web               Test Files 41 passed (41)            Tests 711 passed (711)
admin             Test Files 3 passed (3)              Tests 38 passed (38)
mobile            Test Files 1 failed | 60 passed (61) Tests 1 failed | 1203 passed | 3 skipped (1207)   <- red item 1
whatsapp-gateway  Test Files 27 passed (27)            Tests 843 passed (843)
agents            Test Files 31 passed (31)            Tests 1852 passed (1852)
notify            Test Files 11 passed (11)            Tests 221 passed (221)
trust             Test Files 4 passed (4)              Tests 60 passed (60)
payments          Test Files 1 failed | 6 passed (7)   Tests 1 failed | 190 passed (191)                 <- the blocker
contracts         Test Files 3 passed (3)              Tests 26 passed (26)
tests             Test Files 21 passed (21)            Tests 367 passed | 4 expected fail | 48 todo (419)
```
API (private database, dropped afterwards):
```
auth, submissions                        Tests 55 passed (55)
takes module                             Tests 94 passed (94)
whatsapp module, offline                 Tests 20 passed | 9 skipped (29)
whatsapp module                          Tests 50 passed (50)
plans, guests, integration, route table  Tests 2 failed | 270 passed (272)   <- red item 2
crews, plan rules, wiring2               Tests 43 passed (43)
```
Lint and typecheck of the changed packages: `Tasks: 31 successful, 32 total`, `Failed: @tonightly/tests#typecheck` (red item 3).

## Self-check against the brief
- (a) No visible old name in web, phone, admin, API messages, notifications, WhatsApp copy: `visible-name.test.ts` passes
  (in `tests`, above). Stored database names are not in the code; see "Known limits".
  Remaining hits in the areas the test reads, all code names:
  ```
  package names @tonightly/*                      415
  database, module and enum names tonightly_*      37
  storage keys and session settings tonightly.*    33
  deep link scheme tonightly://                    31
  environment variables TONIGHTLY_*                21
  service names tonightly-api, tonightly-notify     5
  other code names                                 30
  ```
  The "other" ones: API rating field `tonightly` and `tonightlyRating`; `tonightlyShortcodes` (payments); app slug and
  scheme; a link pattern that accepts both schemes; the guards that rename the old name; calendar event id
  `@tonightly` (kept so calendars still match events they hold); `tonightly.invalid` (path parsing);
  `staff.tonightly.test` (admin seed emails).
  A further 641 hits are in tests, developer tools, `package.json`, `.env` examples and developer notes.
- (b) Web and phone show the Plansy wordmark and mark, light and dark: `brand-assets.test.ts` compares both kits'
  drawings with `brand/v2/logo`; kit snapshots pass. A script comparison showed only the two logo snapshots in each
  kit changed in content; the other changes are generated ids.
- (c) Favicon, app icon, splash are Plansy art: `brand-assets.test.ts` reads each PNG and the admin `icon.svg`.
- (d) Display name Plansy, slug, scheme and bundle ids unchanged: case in `brand-assets.test.ts` reading `app.json`.
- (e) No storage key, cookie, variable or package name changed: I compared code names on every removed and added
  line. What went is placeholder `tonightly.example` links, old notes about `app.tonightly.dev` in the store pages,
  and two download file names people see (`tonightly-plan.ics`, `tonightly-party.ics`).
- (f) Not met: status is blocked, for the one line above.

## Known limits
- No browser or device walk. The logo is checked by tests only.
- Database rows still hold the old name. Web search results, admin screens and the phone's Explore cards rename it
  when shown. Other screens that print a stored source name (for example a Buzz ticket source) would not.
- App icon PNGs were not re-rendered (they were already Plansy art).

## What is left or risky
Outside the files this part may touch, still visible:
- `services/warehouse/tonightly_warehouse/scorecard.py:94,113`: staff see "Tonightly scorecard".
- Stored names, need a new migration: `supabase/migrations/20261130100200_b08_03_places.sql:35,36` (source names),
  `20261202130100_b31_02_submissions.sql:13` ("Sent in by Tonightly users"),
  `20261130101200_b08_13_b11_areas.sql:106` (map area credit), `20261130100900_b08_10_reference_seed.sql:132,134`.
- `apps/api/.env.example:27` `SMS_SENDER_NAME=Tonightly`, and `apps/api/src/modules/whatsapp/.env.example:40-41`.
  Whoever runs staging should check the live sender name. I read no env file with real values.

Needs a decision:
- Booking codes start `TNL-`, short for the old name (`apps/api/src/modules/bookings/self/routes.ts:177`,
  `services/whatsapp/src/{flows/venue.ts:367,venue/apply.ts:89,templates/catalogue.ts:289}`, and a database check in
  `supabase/migrations/20261130100500_b08_06_bookings_payments.sql:24`). Changing it needs a migration.
- The old line "Tonight, sorted" remains where the brand now says "Everyone's in.":
  `apps/mobile/src/features/onboarding/screens/FirstOpen.tsx:21,27`, `services/notify/src/templates.ts:255`,
  `packages/ui-web/src/gallery/stories.tsx:61`.
- Tilly's avatar is still the first-version moon bubble, and illustrations keep the old colours.

Check at merge:
- WhatsApp templates: same meaning and ids, new name in the text. Any already registered with Meta need resubmitting.
- Another part also works on the guest page: here `ItsOn.tsx` changed the mark, the calendar description and file name.

## Founder said
nothing
