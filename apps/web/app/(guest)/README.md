# Guest pages: plan vote and party RSVP (B19)

## Guest plan page v2 (2 Dec 2026, branch `claude/pguest-build-a1-chz4iq`)

`/p/<code>` is rebuilt to prototype v2 (`design/prototype-v2`: screens `guest`, `guest-done`, `web-guest`). A friend with no app opens the link, taps **I'm in** on a place, and is in. No phone, no code, no account. Plain English for the organiser's view: the guest is a "light guest" (G2: `plan_guests`, first name and a browser token).

| Screen | What |
| --- | --- |
| Plan | Poster (organiser, "Dinner, Friday 8pm", area, "N in so far"), "Which works for you?", the places with one **I'm in** each, "I can't make it". |
| You're in | The signature tick, "Your pick: X. N in so far.", an optional name, a light "Get the app" nudge (once per plan), Done. |
| Plan, joined | Your pick ticked (tap another to change it), who's coming (first names, only for a guest who is in), name field while still "Guest". |
| Open vote | The organiser opened "More options": **In / Maybe / Pass** on each place, saved on every tap, "Are you coming?", totals after your own vote (GD-10), a line that small plans are not anonymous. |
| It's on / RSVP | Locked plan: the winner, when, who's coming, "I'm coming" or "I can't make it". Votes are closed. |
| Messages | Expired link, wrong or ended token ("Your spot on this plan has ended", with "Start again as a new guest"), outage, called-off plan. Each shows no plan data, not even in the page title. |

**Token.** The first tap calls `POST /guest-api/<code>/join`; this site's server stores the token in an httpOnly, SameSite=Lax cookie (`pgt_<code>`, 30 days) and never sends it to the page's scripts. Every later call reads the cookie and passes it on as `x-guest-token`. A token that does not match this plan (reset link, removed guest, another plan's token, a malformed cookie) is refused even with a good link.

**Signed in.** When someone is signed in to Plansy in this browser, the page says so and their tap joins them as themself (`_components/guest/AsSelf.tsx`, loaded with the tap), then opens the plan in their account. The join goes through `POST /guest-api/join`, for the link here and for the 6-letter code on Plans: it sends the guest tokens this browser holds, and the API moves the guest place one of them proves into the account. No token, no move. A browser can be shared, so the API answers with `guestPlaceQuestion` first and moves nothing until the join says `guestPlace: "mine"`; the page asks "Is that you?". On a no the guest stays and the person joins on their own.

**Where the data comes from.** The page calls the real guest routes on the API: `GET /guest/plans/<code>`, `POST .../join`, `PUT .../vote`, `PUT .../answer`, `PUT .../name`. They live in the API's guest module (`apps/api/src/modules/guests` on `main`; `modules/guest` on `oracle/plg3g` has the same paths; merge only one). `_lib/guest/contract.ts` holds the card shape and error codes the page expects. This branch does not carry that module; the page was checked against `main`'s.
- Once a plan is decided (locked, booking, booked; an RSVP plan from the start) the vote is closed (409 `plan_closed`), but a guest can still join, say in or out and set a name, so "It's on" offers those. "Out" clears the guest's pick, also after the lock. A vote on an RSVP plan is refused (409 `conflict`). Every link the API opens is a group-loop plan; any other plan is a 404. A happened plan takes nothing and says "Answers are closed". A refusal with a code the page does not map (a 409 `conflict`, say) shows the API's own message.
- Rate limit: this site's server calls the API for every guest. When `GUEST_GATEWAY_SECRET` is set on both this site and the API, this site sends `x-guest-gateway` and `x-guest-client-ip` (the browser's address from `x-forwarded-for`) so guests do not share one limit. Without the setting nothing is sent. Set it on both sites before launch.
- `GUEST_PLAN_MOCK=1` (and `TONIGHTLY_ENV` `local` or `test`) turns on `_lib/guest/mock.ts`, an in-memory copy of the rules with made-up plans: `FRIDINNER` (Simple mode), `OPENVOTE1` (open vote), `LOCKEDPLAN` (It's on), `RSVPNIGHT`. It follows the same rules as the API, including `plan_closed`.
- If the API answers 404, 405 or 501 with no known code, the page falls back to the earlier phone-and-code page (`PlanApp`), so the link never stops working.

**Run it** (own port 5186; stop only your own process):

```bash
cd apps/web && NEXT_PUBLIC_SITE_URL=http://127.0.0.1:5186 pnpm build
TONIGHTLY_ENV=local GUEST_PLAN_MOCK=1 ./node_modules/.bin/next start --port 5186 --hostname 127.0.0.1 &
# then open http://127.0.0.1:5186/p/FRIDINNER (or OPENVOTE1, LOCKEDPLAN)
PW_CHROMIUM=/opt/pw-browsers/chromium npx playwright test -c "app/(guest)/_e2e/playwright.config.ts" --trace off
PW_CHROMIUM=/opt/pw-browsers/chromium node "app/(guest)/_e2e/shoot-v2.mjs" --web http://127.0.0.1:5186 --out "app/(guest)/_e2e/shots"
```
`PW_CHROMIUM` is only for machines where the Playwright browser for the pinned version is not installed.

**Found again without an account.** The page keeps the link's code, the plan's title and day, and when it was opened in `localStorage` (`_lib/linkPlans.ts`, at most 20). The consumer site's Plans and Activity list them for someone with no account, and each can be removed there. No names and no answers are kept, and the list is never shown on `/p/<code>`, so one link never shows another.

**See and delete my data (pfgdel).** `/p/<code>/my-data` lists what Plansy keeps about this browser's guest for this plan, says what goes and what stays, and deletes it. It reads the same cookie, works after the plan has ended or its link is switched off, and shows no plan data to anyone else with the link. After the delete the cookie and the entry in `linkPlans` go. Files: `p/[code]/my-data/page.tsx`, `guest-api/[code]/my-data/route.ts`, `_lib/guest/my-data.ts`, `_components/guest/MyData.tsx`, `_tests/guest-my-data.test.ts`, `_e2e/my-data.e2e.ts`. A new thing a guest can add must show in `rows()` too.

**Files.** `_lib/guest/` (contract, outcome, backend, mock, session cookie, http helpers, browser client, words), `_components/guest/` (GuestApp, Parts, Message, Frame, Logo, Icons), `guest-api/[code]/` (this site's routes), `_styles/guest-v2.css` (Plansy Cobalt, light and dark, scoped to `.pg`), tests `_tests/guest-*.test.ts` and `_e2e/guest-v2.spec.ts`, screenshots `_e2e/shots/v2-*.png`. The party pages and the earlier plan components are untouched.

**Known limits.** No place photos until the API sends `photoUrl` (a calm "No photo yet" tile and the night gradient stand in). Time slots (shapes B and C), "Add a place", the Can't button and the re-pick ask are not on this page yet; the contract has no routes for them. "Get updates on WhatsApp" waits for WG2's number. The link card image still says the earlier name. First load is about 312 KB on the wire, of which about 70 KB is two fonts the root layout loads and this page does not use.

---

## Earlier guest pages (30 Nov 2026)

A friend taps a WhatsApp link and votes in under a minute, with nothing to install.

## Hand-over (30 Nov 2026, branch `oracle/tonightly-guest`)

**Done:** W1 to W4 on `/p/<code>`, the party invite on `/party/<code>` (local mock until B31), the
WhatsApp link card for both, 55 unit tests, two browser checks, and three Opus review rounds plus a
verification pass (all majors fixed). Screenshots for the taste review: `_e2e/shots/` (phone, light
and dark; two desktop).

**Stubbed:** the party page talks to a local mock, because `packages/contracts` has no party routes.
Without `GUEST_PARTY_MOCK=1` it says "Party invites aren't open yet". The proposed routes are in
`_lib/party.ts` and in `STATUS.md`.

**Changed outside this folder (one line each, for the integrator):**

| File | Change | Why |
| --- | --- | --- |
| `apps/web/package.json` | adds `@tonightly/contracts`, `@tonightly/fixtures`, `@tonightly/ui-web` | the pages use them |
| `apps/web/next.config.ts` | `transpilePackages` adds `@tonightly/contracts` | it ships TypeScript source |
| `apps/web/vitest.config.ts` | `include` adds `app/[(]guest[)]/**/*.test.ts` | runs these tests |
| `pnpm-lock.yaml` | the three workspace links | regenerate at merge |

**Check it:** see "Run it" below. Measured on 30 Nov 2026: first load 270 KB on the wire; link to
"all voted" 12 to 15 s on a throttled 3G profile; the Plan locks and "It's on" shows; the app prompt
shows once; "I can't make it" stays after the lock; party address hidden until the host accepts;
the 18+ check is enforced and its error clears; no console errors.

## What a guest sees

| Screen | Where | What |
| --- | --- | --- |
| W1 Invite | `/p/<code>` | Night card: who invited you, the plan, when, how many. First name, phone, an unticked WhatsApp reminders box, "Send code". If the organiser approves each person, a note says so. A link that has ended, been switched off or never existed shows one "expired" page (no hints). |
| W2 Code | same page | 6-digit code, auto-checks at 6 digits, resend after the API's wait, change number. Wrong, expired and used-up codes each say what to do. |
| Waiting | same page | "Almost in" while the organiser approves; asks again every 15 s. |
| W3 Plan home | same page | The time question (works, a different time on the slider, can't make it); the Huddle vote as a list or one card at a time, saved on each tap, with totals only; pitch a place with the limit counter and a private warning for the pitcher; private needs (budget, not tonight) marked "Only you see this"; "I can't make it" always in the sticky bar. Refreshes every 15 s. |
| It's on | same page | The moon rises once per Plan (still with Reduce Motion: the kit turns animation off), the winner, why it won, when, the address, who is going, directions, add to calendar; booking status when there is one. "Nothing could win" and called-off states too. |
| W4 Get the app | same page | Shown once per Plan after the lock, in this browser. |
| Party invite | `/party/<code>` | Host, party, date, area (never the address), 18+ and plus-one badges. Sign in, then Going, Maybe or Can't go, plus-ones and the host's questions. 18+ parties say "18+, bring ID" and ask nothing. The address shows only once the host accepts. |

## How it is built

- **Next.js App Router route group** `(guest)`: its own layout (kit styles, `noindex`, no referrer).
  Pages are server components that read the share-link preview through `@tonightly/contracts`
  (`_lib/server.ts`) for the first paint and the link card; everything else is client components.
- **Components:** all from `@tonightly/ui-web` (Button, TextField, Chip, HuddleVote, SwipeCard,
  RoundVoteButtons, PitchCounter, TimeRangeSlider, SegmentedControl, Notice, Badge, TrustLabel,
  Avatar, Illustration, Mark, Wordmark, ErrorState). `_styles/guest.css` only lays them out, with kit
  tokens.
- **API calls:** every one through the contracts client (`_lib/api.ts`), with `x-device-id`. The
  access token stays in memory; the refresh token and session end time sit in `localStorage`
  (guests stay signed in for the Plan plus 7 days, as B09 sets). Refreshes take turns across tabs
  (Web Locks) so a single-use refresh token is never sent twice. A refused call gets one refresh and
  one retry, then the page goes back to sign-in.
- **Joining:** opening a link while signed in never joins by itself. It goes straight in only for a
  Plan this person joined in this browser, or a closed link (where the API lets only members back in);
  otherwise one tap on "Join as <name>".
- **Weight:** the first screen does not load the API client (and its schemas) or the plan home. They
  load when the guest focuses the form. Fonts come from the root layout (`next/font`).
- **Privacy:** totals only, never names next to votes, but in a small plan the totals can show how each person voted, and the vote card says so (founder decision #4, 30 Nov 2026); private needs read and written only by their owner; the
  pitch warning only for the pitcher; phone shown as its last three digits; the reminders box is
  unticked and uses C-WAR v1 word for word: a tick records "yes"; an unticked box records "no" only
  for a brand-new account, so it never withdraws an earlier "yes"; the link card says "A friend
  invited you to" and shows the plan, date and count (never the organiser's first name, Nilay's
  checklist decision, Dec 2026), and the party card says the same with the area only.
- **Link card** (`_og/card.tsx`): 1200 × 630 PNG (about 84 KB), night gradient, brand fonts. The two
  TTF files in `_og/fonts/` are OFL (licences beside them). The picture over-line, the page title,
  and the Open Graph and Twitter titles all come from `inviteOverline()` and `inviteTitle()` in
  `_og/text.ts`, which take no name. A plan or party title the organiser typed stays as typed.
  The first name still shows inside the page once it opens, and in the host's own share message.

## Run it

Use your own database and ports; never reset the shared one.

```bash
TEST_DB_NAME=tonightly_b19 bash apps/api/scripts/test-db.sh          # own database
cd apps/api && DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:54422/tonightly_b19 API_PORT=5188 \
  ./node_modules/.bin/tsx src/server.ts > /tmp/api.log &                # API (mock SMS codes go to the log)
DATABASE_URL=... ./node_modules/.bin/tsx src/worker.ts &                 # the worker locks Plans
cd apps/web && NEXT_PUBLIC_API_URL=http://127.0.0.1:5188 NEXT_PUBLIC_SITE_URL=http://127.0.0.1:5189 pnpm build
TONIGHTLY_ENV=local API_URL=http://127.0.0.1:5188 GUEST_PARTY_MOCK=1 ./node_modules/.bin/next start --port 5189 --hostname 127.0.0.1 &
node "app/(guest)/_e2e/flow.mjs"  --web http://127.0.0.1:5189 --api http://127.0.0.1:5188 --db tonightly_b19 --log /tmp/api.log --out shots
node "app/(guest)/_e2e/party.mjs" --web http://127.0.0.1:5189 --log /tmp/api.log --out shots
pnpm --filter @tonightly/web test                                         # unit tests
```

`_e2e/seed.mjs` makes the places (made-up venues from `@tonightly/fixtures`) and a Plan through the
real API, with the organiser on a number in the reserved fake range (+254 000 1…). It refuses the
shared `postgres` database.

## Settings

| Variable | Where | What |
| --- | --- | --- |
| `NEXT_PUBLIC_API_URL` | build | The API the browser calls: a full address, or a path on this site such as `/_api`. Default `http://127.0.0.1:5185`. |
| `API_URL` | server | The API the server calls for previews (falls back to the public one). |
| `NEXT_PUBLIC_SITE_URL` | build and server | This site's address, for absolute links in the link card. Left out (staging): the address the page was opened by. |
| `NEXT_PUBLIC_GET_APP_URL` | build | Where "Get the app" goes. Default `/` until store links exist. |
| `GUEST_PARTY_MOCK` | server | `1` turns on the local party mock, and only when `TONIGHTLY_ENV` is `local` or `test` (unset means off). |
| `TONIGHTLY_ENV` | server | `local`, `test`, `staging` or `production`. |
| `NEXT_PUBLIC_LANDING_URL` | build | The landing site, for the privacy notice link (`/privacy/app/`). Not set: the link opens this app's own `/privacy`. |

## Not done here (needs someone else)

- Party routes in the API and contracts (B31): see `STATUS.md`.
- A list of a city's areas, for the "start area" private need (no route yet).
- Live totals over Realtime: the page polls every 15 s instead, which keeps `supabase-js` out of the
  first load. Worth revisiting if 15 s feels slow.
- Real store links for "Get the app" (B36), and the production domain for link cards (founder).
- The Playwright stubs in `tests/e2e/web/specs/guest/` belong to B33; the checks here can move there.
