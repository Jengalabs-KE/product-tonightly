# Venue page (B20): claim your listing and keep it right, on a phone

A venue owner or manager claims their listing, proves it is theirs, accepts the venue terms, says
yes or no to booking requests on WhatsApp, then keeps the page right: hours, contact, how guests
book, photos, menu with allergens per dish, Takes with one reply each, and requests to remove or
correct what they cannot change. Screens V1 to V8 (`docs/product/10`, `11`; prototype boards
`venue-claim` and `venue-dash`).

## Status (30 Nov 2026, branch `oracle/tonightly-venue`)

**Built and tested.** Real API for sign-in, claims and the WhatsApp opt-in (B22), and Takes and
replies (B30).

**8 Dec 2026 (ps2010): the listing is live.** `GET` and `PATCH /venues/:placeId/listing` and
`POST /venues/:placeId/listing/confirm` are served by the API (`apps/api/src/modules/venue`), so the
listing editor's hours, status, contact, booking method, prices, about, tags, parking and security
cards talk to the real API. The venue's answers are stored as the `venue` source, which beats every
other source; a cleared field shows the next source's value again. Differences from the mock:

- Only an owner or manager may read or change the listing, and only while the place's claim is
  verified. A host gets the same 403 as a stranger (the mock lets hosts read).
- A listing that is hidden, removed or closed for good answers 409 to a change or a "still right";
  so does every change while the `venue` source is paused.
- Special days in the past are refused (400), not dropped. Phone numbers are stored without spaces
  and the Instagram handle without the @, in lower case.
- `photos` is always empty and `menu` counts the latest menu; photos, menu, uploads, bookings and
  requests stay `pending` below and still run on the mock.

The photos, menu, bookings list and remove-or-correct requests run on
a **local mock** because no API route exists for them yet: the routes are proposed below for B09,
and the mock follows the same rules. With the mock off (staging, production) those parts say
"opens soon" and the claim, opt-in and Takes still work.

## Screens

| Screen | URL | What |
| --- | --- | --- |
| Home | `/venues` | Sign in (own phone, one-time code), your venues, claims waiting, find your venue. |
| V1 Claim landing | `/venues/claim/<placeId>` | "Is this your place?" with the listing, its source and freshness, the listed WhatsApp (masked). Not yours: the public takedown form. |
| V2 Verify | same page | WhatsApp code (default when a WhatsApp is listed): send `CLAIM <code>` from the listed number, page waits and moves on by itself; or a link from your site or Instagram; or documents (PDF, JPG, PNG, 10 MB, up to 5). Role (owner or manager) and first name. |
| V3 Terms and opt-in | same page | The three promises, a summary of the rest and a link to the full VT-1 (`/venues/terms`), an unticked acceptance box; then, **on its own screen**, the V-OPT v1 question with the full business number and Yes / No (docs/legal/07: a consent never sits inside the terms). |
| V4 Listing | `/venues/<placeId>` | Checklist (hours, how guests book, photos, menu, allergens), open or closed for now, hours with split days and holidays, "still right", contact, parking and security, how guests book, booking requests on WhatsApp (B22: on, pending with code, paused, stopped, off), photos, about and prices, tags. Each card saves on its own; every save publishes at once and resets "Checked" on the public page. |
| V5 Menu | `/venues/<placeId>/menu` | Upload photos or a PDF, or paste a link; we read the dishes; check names and prices (unsure rows outlined); per dish: contains, may contain, diet, "Checked". Plan/03 G4: only the venue marks allergens; a reading only adds "may contain"; a risk read from the menu cannot be removed here. All checked: "Info verified". |
| V6 Bookings | `/venues/<placeId>/bookings` | Read-only list from Plansy, upcoming and past: time, first name, party, how, status; waiting ones highlighted. Staff answer on WhatsApp. |
| V7 Takes | `/venues/<placeId>/takes` | Takes about the venue, one public reply each, editable 48 hours, take it down, report a Take. |
| V8 Remove or correct | `/venues/<placeId>/help` | Nine request kinds (including "a dish's allergen info we read is wrong" and "stop managing this venue"); each starts the 24-hour clock ("Due in 24 hours"). |

Anyone signed in but not on the venue's team sees "This page is for the venue's team" and a
claim button. Hosts see everything and change nothing. Phone first (390 px); from 1024 px a
sidebar as in the prototype. Light and dark follow the device.

## How it is built

- **Route group `(venue)`** with its own layout (kit styles, `noindex`, no referrer). Everything
  lives here: `_components/`, `_lib/`, `_mock/`, `_styles/venue.css`, `_tests/`, `_e2e/`.
- **Components:** all from `@tonightly/ui-web` (Button, TextField, Chip, Toggle, Badge,
  TrustLabel, CredentialMark, Freshness, Notice, SegmentedControl, TabBar, TrackerSteps,
  TakeCard, Illustration, Wordmark, Icon, Text, Skeleton, RowSkeleton). The kit has no select, text area, checkbox or
  file picker: those are native elements styled with kit tokens (`v-select`, `v-textarea`,
  `v-check`, `v-file`). Links that look like buttons reuse the kit's classes, as B18 does.
- **API calls:** the shared client from `@tonightly/contracts` for sign-in, places and `updateMe`;
  `_lib/client.ts` for the venue routes, built from the contract's `fillPath`, `ErrorBody` and
  `ApiCallError`, over the table in `_lib/routes.ts`. Each route there names its owner and whether
  the API serves it (`live`) or not yet (`pending`). Pending routes go to the mock only when it is on.
- **Shapes:** `_lib/types.ts`. apps/web has no zod, so B22's and B30's shapes are mirrored as
  types; `_tests/contract-drift.test.ts` parses them with B22's and B30's own schemas and checks every
  live route's method, path and access, so a change there fails here.
- **Session:** `_lib/session.tsx`, the venue page's own (key `tn.venue.session.v1`, refresh under a
  browser lock, one retry after a 401). Own because the consumer provider does not share its token
  getter (request 2).
- **Mock:** `_mock/` and `venues/mock-api/[...path]/route.ts`. Server only; on only with
  `VENUE_MOCK=1` and `TONIGHTLY_ENV` local or test. Who is calling comes from the real API
  (`getMe`); which venues they run comes from their verified claims (`listMyVenueClaims`, B22).
  Data: the place from the real `getPlace`, menus from `@tonightly/fixtures`, made-up bookings,
  everything in memory. It serves back venue photos only, never claim documents or menu files.
  **Delete `_mock/` and `venues/mock-api/` when B09's routes land, and flip the routes to `live`.**

## Proposed routes for B09 (the mock implements each rule)

The three listing rows below are now live (ps2010, see Status); the rest are still proposed.

All `member`, venue staff only (`private.is_venue_staff`); writes owner or manager only, hosts
read. 403 for anyone else. Paths and shapes: `_lib/routes.ts` and `_lib/types.ts`.

| Route | Rule |
| --- | --- |
| `GET /me/venues` | Places where I am in `venue_staff`, with role. |
| `GET /venues/:placeId/listing` | Current values, the source of each (`venue`, or the winning source's name and date), photos, tag options, `lastVerified`, stale fields (hours 30 days, status 60), menu counts. |
| `PATCH /venues/:placeId/listing` | Only the fields in `ListingFields`. One transaction: write `place_field_values` with source `venue` (licence `venue`, so it wins), `private.recompute_place_fields`, set `places.last_verified = now()`, audit row (who, fields). Temporarily closed writes `status` and a `venue_changes` row `closure_temporary` with the reopen date. Rules in `_lib/rules.ts` (`checkListing`): https links, phone format, handle, price band 1-4, capacity 2-2000, age 0-25, description up to 600 with no phone numbers, notes up to 200, tags from the shared list (15 at most), hours `HH:MM-HH:MM` at most 3 a day, special days not in the past. Closed for good is a request (V8), never an edit. |
| `POST /venues/:placeId/listing/confirm` | "Still right": marks the named fields as checked by the venue today (new `place_field_values` row with the same value) and resets `last_verified`. 400 for an empty field. |
| `POST /venues/:placeId/uploads`, `POST /venue-claims/uploads` | One-time signed upload link (Storage). Photos: JPG, PNG, WebP up to 8 MB. Menus: those plus PDF up to 15 MB. Claim documents: PDF, JPG, PNG up to 10 MB, path `<user id>/<uuid>.<ext>` (bucket `venue-claims`, the shape B22's `POST /venue-claims` accepts). 10 minutes. |
| `POST /venues/:placeId/photos`, `DELETE .../photos/:photoId` | Attach your own finished uploads (`place_photos`, origin `venue`, up to 30); delete only venue photos. Others' photos go through V8. |
| `GET /venues/:placeId/menu` | The current menu (`menus`, `menu_items`) and the latest reading, if any. |
| `POST /venues/:placeId/menu/extractions`, `GET .../:draftId`, `DELETE .../:draftId` | Read uploaded pages (up to 6) or one https link: B26/B28's menu extraction (plan/03, "S first; L on low confidence"), no tools, fixed output. Each dish: name, section, price, confidence, suggested diet labels, **may-contain risks from the text**, a note when unsure. Never allergens. One reading at a time. |
| `PUT /venues/:placeId/menu` | Replace the menu. G4 on the server, never trusting the page: `allergens` and diet labels only on dishes with `allergens_confirmed`; a dish's **locked risks** are the union of what the saved menu held for it (matched by dish id, then by name) and what the reading found (by name); each must still be in `may_contain` or `allergens`, or 400 (so a rename or a blurry re-reading never drops one). Stored as the dish's locked risks (needs B08 request 7; until then B09 treats every earlier `may_contain` value as locked). `confirmed_by_venue_at` when every dish is checked. Resets `last_verified`. 400 dishes at most; allowed allergen and diet keys only. |
| `GET /venues/:placeId/bookings?when=upcoming|past&before=` | From the `venue_bookings` view (never `notes`): time (confirmed, else asked), first name, party, route, state, code, asked at (the view needs `route` and `created_at`: B08 request 7). Upcoming until 3 hours after the time; past goes back 90 days only (the terms ask venues to delete guests' details then). Paged. |
| `POST /venues/:placeId/requests`, `GET` | `takedown_requests`, written by B09 with the service key (app roles are forced to channel `site_form`): channel `venue_page`, requester verified, scope `venue` or `item`, `due_at` = received + 24 h (trigger). Needs `place_id` and `requested_by` columns and a kind mapping (B08 request 7): `correct_details`, `correct_menu` and `not_this_venue` → `correct`, `end_claim` → `other` (staff end the claim and its `venue_staff` rows), `remove_event` and `remove_photo` → `remove_content`, `stop_reading` → `stop_reading`, `remove_listing` → `remove_listing`, `closed_for_good` → `other` (or a new value). Detail 10-1,000, optional https link, 5 open a day per venue. |

## Run it

Own database and port 5184 only; never the shared `postgres` database.

```bash
cd apps/web
WEB_TEST_DB=tonightly_b20 ./node_modules/.bin/tsx src/consumer/e2e/setup/build-db.ts      # made-up Nairobi (B18's builder)
NEXT_PUBLIC_API_URL=http://127.0.0.1:5184/__api npx next build                              # or HARNESS_DEV=1 below
NEXT_PUBLIC_API_URL=http://127.0.0.1:5184/__api API_URL=http://127.0.0.1:5184/__api TONIGHTLY_ENV=local VENUE_MOCK=1 \
  DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:54422/tonightly_b20 \
  ./node_modules/.bin/tsx "app/(venue)/_e2e/harness.ts" > /tmp/venue-harness.log 2>&1 &   # http://127.0.0.1:5184/venues
node "app/(venue)/_e2e/f10.mjs" --web http://127.0.0.1:5184 --db tonightly_b20 --log /tmp/venue-harness.log --out "app/(venue)/_e2e/shots"
npx vitest run --config "app/(venue)/_tests/vitest.config.ts"
```

The harness (`_e2e/harness.ts`) is one process on one port: B09's API with B22's and B30's
routes mounted under `/__api`, the WhatsApp worker, a `/__sim/whatsapp` endpoint that sends a
made-up venue's message through the real webhook (signed with the local test secret; local only),
and the Next app. Sign in with a number in the reserved fake range (`+254 000 …`); the mock SMS code
is in the log.

## Checks (30 Nov 2026)

- Unit tests: 61 in `_tests/` (hours, listing rules, G4 menu rules including re-readings and renames,
  checklist, the caller, the mock's access, freshness and upload rules, contract drift against B22's
  and B30's own schemas).
- F-10 in a real browser (`_e2e/f10.mjs`) on a production build, phone size, about 30 s: claim link,
  sign-in, WhatsApp code (a code from another number is ignored), VT-1 and V-OPT,
  `venue_claims` verified and `venue_messaging_optins` written with `claim_flow` and evidence, an edit
  publishes at once and resets the freshness date, photo, menu reading with dishes it missed kept,
  allergens, a save dropping a risk read from the menu refused, bookings, a guest's Take and the
  venue's reply (`venue_replies` row), a request with its 24-hour clock, and a member refused on every
  venue URL and route. No console errors.
- Screenshots, phone light and dark and two desktop boards: `_e2e/shots/`.
- Reviews: two rounds of three Opus reviewers (the cap for B20); no blocker in either; every major
  fixed with a test. Open minors: root `STATUS.md`, B20 section.

## Requests to other workstreams (one line each)

1. **B09:** build the proposed routes above (`_lib/routes.ts`, `pending`), move B22's and B30's contracts into `packages/contracts`, and let `createClient` take a route table, so `_lib/client.ts` can go.
2. **B18 (`src/consumer/session/SessionProvider.tsx`):** expose `getToken` on the context, so the venue page can share the consumer sign-in instead of its own.
3. **B18 (`apps/web/vitest.config.ts`):** add `"app/[(]venue[)]/**/*.test.ts"` to `include`.
4. **B18 (place page):** "Is this your venue? Claim it free" linking to `/venues/claim/<placeId>` on unclaimed places, and "Manage this venue" for its staff.
5. **B18 (`next.config.ts`):** when uploads go to Storage, add the Storage origin to `connect-src` and `img-src`.
6. **B10:** a select, text area, checkbox and file picker in the kit; icons the prototype's venue side uses (`book-open-text`, `calendar-check`, `chat-circle-text`, `chart-line-up`, `eye`, `phone`, `upload-simple`, `trash`); a countdown wording for whole days ("in 24 hours" rather than "1d").
7. **B08:** `menu_items.may_contain_from_menu text[]` (the locked risks, G4); `takedown_requests.place_id` and `requested_by` plus the kind mapping above; `route` and `created_at` in the `venue_bookings` view; columns for the parking and security notes (`parking_note`, `security_note`, or one `venue_notes` jsonb) and the special days in `hours` (proposed: `hours.special = [{date, ranges, note}]`; the consumer parser ignores the key); a retention rule for claim documents in `venue-claims` (suggested: deleted 30 days after the claim is decided).
8. **B22:** record the opt-in wording version (`V-OPT-1`) with the opt-in, beside `termsVersion`, on `POST /venue-claims` and `PUT /venues/:placeId/whatsapp`; add `codeReceivedAt` (or `needsReview`) to `VenueClaim`, so a code claim on an already-claimed venue can say "got it, our team checks it" instead of waiting.
13. **B21 or B24:** tell the claimant when staff decide a link or document claim (today the page says "come back to see the answer"; nothing is sent).
14. **B37:** the advocate-approved VT-1 replaces the draft on `/venues/terms` (generated from `docs/legal/03-venue-terms.md` by `python3 "apps/web/app/(venue)/_e2e/gen-terms.py"`); the bracketed placeholders show until then.
9. **B21:** the console's claims queue shows site-link and document claims from this page (B22's staff routes) beside B05's site form claims, and acts on `takedown_requests` from channel `venue_page`.
10. **B26 or B28:** the menu reader behind `POST /venues/:placeId/menu/extractions` (may-contain only, never allergens).
11. **B33:** the F-10 stub in `tests/e2e/web/specs/venue/` can call `_e2e/f10.mjs` or take its steps.
12. **Integrator:** drop the database `tonightly_b20` on the server after the merge.
