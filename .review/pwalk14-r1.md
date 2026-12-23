# pwalk14, round 1: our staff, content pages

Sha walked: `9f6e3dfc7f785c47a50a99e0ec2a627a6d82a830`
Blockers: 2, Majors: 9, Minors: 37
Rows walked: 18 of 18 (row 2 in part, reason in the table)
To walk again: 0

**This is not `origin/main`.** The brief says to stop if one of the eight parts is missing on main. On 23 Dec 2026 main
(`dfcf13d55`) held six; `optout2` and `pt5` were missing. The orchestrator session, not Nilay, asked for this commit
(`origin/oracle/stack-1224a`) in place of stopping. I checked it: it is that main plus exactly those two commits.

**The console ran in two ways, and it matters.** On a developer machine the console can do the staff actions itself (the "local
stand-in"). That is how I walked most rows. On a server the stand-in is refused, and the console must use the API. I then tried
the same actions with the API on. B1 and B2 show only there. The console is not on the test site today, so no person is stuck yet.

## Every row

The result is the worst fault that touches the row. One fault can touch many rows; the counts above count each fault once.
"Stand-in" is the worst result if B1 and B2 are left out.

| # | Page | Person | Result | Faults | Stand-in | Picture |
|---|---|---|---|---|---|---|
| 1 | `/sign-in`, `/sign-in/link` | curator, member | major | M9, N1 | major | `m9-email-on-its-way.png` |
| 2 | `/sign-in/two-factor` | founder | minor. Walked in part: a right code and a truly wrong code were **not walked**, because authenticator codes are off in the local set-up and enrolment is not built (the README says so). No page opens without the step | N2, N3 | minor | none |
| 3 | `/refused` | member, suspended staff | right (M9 can send a real staff member here) | none of its own | right | none |
| 4 | `/` | curator, moderator, ops, founder | major | M9 | major | `m9-not-allowed.png` |
| 5 | `/queue` | curator | blocker | B1, N4, N5 | minor | `b1-unknown-action.png` |
| 6 | `/queue/[id]` | curator | blocker | B1, M1, M2, N6 to N9 | major | `b1-unknown-action.png`, `m1-price-box.png`, `m2-time-box.png`, `m1-m2-public-page.png` |
| 7 | `/places` | curator | minor | N10, N11 | minor | none |
| 8 | `/places/[id]` | curator | blocker | B1, M3, N12 to N18 | major | `m3-history-empty.png` |
| 9 | `/events` | curator | right | none | right | none |
| 10 | `/events/[id]` | curator | blocker | B1, M4, N12, N18 to N21 | major | `m4-event-saved.png`, `m4-public-finished.png` |
| 11 | `/events/series` | curator | blocker | B1, N12, N22, N23 | minor | none |
| 12 | `/claims` | curator | right | none | right | none |
| 13 | `/claims/[id]` | curator | blocker | B1, M5, M6, N24 to N26 | major | `m5-document-name-only.png` (none for M6 on purpose) |
| 14 | `/categories` | curator, two at once | blocker | B1, N27, N28 | minor | none |
| 15 | `/editorial` | curator | blocker | B1, N29, N30 | minor | none |
| 16 | `/collections` | curator, founder, moderator | right | none | right | none |
| 17 | `/collections/[id]` | curator, founder | major | M7, M8, N31 to N34 | major | `m7-taken-offline.png`, `m8-console-order.png` |
| 18 | `/trending` | curator, ops, moderator | blocker | B2 | right, but Run now needs the API | `b2-trending-sign-in.png` |

N35 to N37 touch every page and are not repeated in the rows. Pictures are in `.review/pwalk14/`. Table B of the brief is empty.

## Blockers

### B1. With the API on, almost every staff action answers "Unknown action."
- **Does:** opens a queue item and approves, takes, edits or rejects it. Or edits or hides a place, calls off an event, adds a
  repeating event, approves a claim, accepts a category, adds an editorial pick.
- **Sees:** "Unknown action." Nothing is saved. Queue tried many times; each of the other pages at least once in the same run.
- **Should see:** the action done. Or, until it is built, plain words that this part is not ready.
- **Repeat:** run the console with `ADMIN_API_URL` set to the API, sign in as a curator, open any queue item, press Approve.
- **Where:** `apps/api/src/modules/admin/index.ts:140` knows only the collection and tester actions (`contract.ts:2-5`).
  `apps/admin/src/server/api/local.ts:84` refuses the stand-in in production, so a server has no way to do them.
- **Known before:** `.handover/idecide-phone.md:57` names it. It is still open. Collections work with the API on.
- **Picture:** `b1-unknown-action.png`

### B2. With the API on, Trending says "Your sign-in has expired" to a person who just signed in
- **Does:** ops or a curator signs in and opens Trending, any tab, or ops presses Run now.
- **Sees:** "Could not read the Trending queue: Your sign-in has expired. Sign in again." Signing in again changes nothing.
  Seen on every try, with a sign-in that was minutes old.
- **Should see:** the list, and Run now starting the job.
- **Where:** `apps/admin/src/server/trending.ts` sends the console's own sign-in token. The API takes only tokens it made itself
  (`apps/api/src/modules/auth/tokens.ts:4,36`; the route is `apps/api/src/modules/places/trending.ts:176`).
- **With the stand-in:** the list, publish, reject and take down all work, and a published item shows on the web. Run now
  says it needs the API. So Run now works in neither way.
- **Picture:** `b2-trending-sign-in.png`

## Majors (each seen twice)

### M1. Editing a price in the queue publishes a price 100 times too low
- **Does:** the source says "Tickets from KSh 5200". The curator presses Edit and types 5200 in the price box.
- **Sees:** it saves. The public page says "From KSh 52", with a "Verified" mark. The other try: 2100 became "From KSh 21".
- **Should see:** a box in shillings, like the one on the event page, or a clear word that it wants cents.
- **Where:** `apps/admin/src/components/QueueBench.tsx:277` puts the raw `price_from_minor` in the box;
  `apps/admin/src/lib/queue.ts:189` saves what was typed.
- **Pictures:** `m1-price-box.png`, `m1-m2-public-page.png`

### M2. Editing a time in the queue publishes a start three hours late
- **Does:** the page shows Nairobi time. The curator presses Edit and changes only the hour in the box, to 20:00.
- **Sees:** it saves. The public page says 11PM. The box holds world time (`2026-12-25T20:00:41.642Z`), not Nairobi time.
- **Should see:** the box in Nairobi time, the same time the page shows.
- **Where:** `apps/admin/src/components/QueueBench.tsx:277` uses `show`, while line 281 beside it uses `showValue`, which turns it into Nairobi time.
- **Pictures:** `m2-time-box.png`, `m1-m2-public-page.png`

### M3. A place's history does not say who hid or removed it, or why
- **Does:** the curator hides a place with a reason, then removes it with a reason, then looks at History.
- **Sees:** after hiding, one line "update" and a name: no what, no why. After removing, "No changes yet." Two places.
- **Should see:** hidden, removed, by whom, when, and the reason typed. A curator cannot open the activity log to look there.
- **Where:** `apps/admin/app/(console)/places/[id]/page.tsx:95-110`
- **Picture:** `m3-history-empty.png`

### M4. Moving an event to a later day makes the public page say it has finished
- **Does:** the curator changes only the start of an event, to 23 January 2027.
- **Sees:** "Done." The old end, 17 December 2026, stays. The public page says "This event has finished." and the ways to plan it
  are gone. Same on a second event. An end typed before the start is also accepted.
- **Should see:** the end moved by the same amount, or a refusal: "The end is before the start."
- **Where:** the edit function `private.admin_event_edit` (`supabase/migrations/20261202170000_b21_01_admin_actions.sql`) does not compare
  the two; `apps/web/app/(consumer)/events/[eventId]/[[...slug]]/page.tsx:68` trusts the end.
- **Pictures:** `m4-event-saved.png`, `m4-public-finished.png`

### M5. The proof documents of a claim cannot be opened
- **Does:** the curator opens a claim whose proof is a document.
- **Sees:** only the file name, "licence.pdf". There is no link. Two claims.
- **Should see:** the document, so the decision rests on it. Or plain words that it cannot be opened here, and what to do.
- **Where:** `apps/admin/app/(console)/claims/[id]/page.tsx:84-90`
- **Picture:** `m5-document-name-only.png`

### M6. `/claims/[id]`: security fault, details held back
- Major. Seen on two claims. This repository is public, so there are no steps, no lines and no picture here. The hand-over asks for a private way
  to pass on the rest.

### M7. Taking one venue out takes the whole collection offline, and only "Done." shows
- **Does:** a live collection has 5 venues and needs at least 5. The curator removes one.
- **Sees:** "Done." The whole collection is now "Not published" and gone from the app. Nothing said so before or after. Twice.
- **Should see:** a warning before, and after: "This collection is now offline: it needs 5 venues." Editorial picks do warn.
- **Where:** `supabase/migrations/20261208171000_ps14_collections.sql:342-350` takes it down and says so to the console;
  `apps/admin/src/collections/CollectionForm.tsx:48` shows only "Done."
- **Picture:** `m7-taken-offline.png`

### M8. The order in the console is not the order people see
- **Does:** the curator checks the preview of a collection. It says "How the collection reads in the app, in this order."
- **Sees:** Pilipili, Ndizi (Westlands), Ndizi, Night Heron Lounge, Jacaranda, Night Heron Club. The public list gives Night Heron
  Club, Ndizi (Westlands), Jacaranda, Pilipili, Night Heron Lounge, Ndizi. The same on a repeat.
- **Should see:** the same order in both, or no promise of an order.
- **Where:** the promise is at `apps/admin/app/(console)/collections/[id]/page.tsx:276`. I did not find the line that sorts the public list.
- **Picture:** `m8-console-order.png` (console side)

### M9. When the database is down, staff are told the wrong thing
- **Does:** staff use the console while the database is stopped.
- **Sees:** they are put back at sign-in with no reason. They ask for a code and read "an email is on its way". No email was sent (twice).
  With only the data service stopped: "Your account has no staff role, or it is suspended." (two pages).
- **Should see:** "Something is wrong on our side. Try again in a few minutes."
- **Where:** `apps/admin/src/server/session.ts:41,53` reads any error as "not signed in" or "not staff";
  `apps/admin/src/server/actions.ts:30-33` passes over every error but the rate limit.
- **Pictures:** `m9-email-on-its-way.png`, `m9-not-allowed.png`

## Minors

| No. | Page | What a person sees | What they should see |
|---|---|---|---|
| N1 | sign-in | After asking for a code, no way to change the email or ask again without a reload | "Use another email", "Send again" |
| N2 | two-factor | No way to sign out or use another account | A sign-out link |
| N3 | two-factor | The founder reads "Ask the founder to enrol one." | What the founder must do |
| N4 | queue | A filter that matches nothing says "The queue is clear." while items wait | "Nothing matches this filter." |
| N5 | queue | 15 presses of Tab to reach the start button | A skip link |
| N6 | queue item | The page does not say who has taken the item; you learn it when refused | The name, at the top |
| N7 | queue item | After pressing `e`, typing goes nowhere; the first box is not chosen | The first box chosen |
| N8 | queue item | The key hints inside the blue buttons can hardly be read (contrast about 1.3), light and dark | Readable hints |
| N9 | queue item | `price_from_minor`, `starts_at`, "risk tier", "Score parts" | Plain words |
| N10 | places | A listing filter with no name and no match shows nothing at all | "No place matches." |
| N11 | places | The list stops at 50 with no word about it (read in `apps/admin/src/server/data.ts`, `placeSearch`; the made-up set is too small to see it) | "First 50 shown" |
| N12 | place, event, series | Database words, such as "violates check constraint", for a wrong status, price band, date, minus price or month 13 | What to fix |
| N13 | place | Phone "abc" and website "notaurl" save as "Done."; the public page then has a Call link with no number | A refusal |
| N14 | place | Status and booking are typed as code words, hours as code, and a merge needs a raw ID | Lists and a search box |
| N15 | place | Saving with nothing filled in says only "Required" | "Change something first." |
| N16 | place | History shows one edit twice | Once |
| N17 | place | An error in the browser's log: the pattern `[0-9a-fA-F-]{36}` on the ID box is not valid, so the box does not check | A working check |
| N18 | place, event | A correction reaches the public page after up to 10 minutes (place) or 5 (event); the console does not say so | "Live within 10 minutes" |
| N19 | event | Calling off asks for no reason and no "are you sure"; the public page then says "Cancelled by the organiser." | A reason and a check |
| N20 | event | A free event reads "from KSh 0" in the console | "Free" |
| N21 | event | History does not say what changed; "performers []" and other raw names | What changed, in plain words |
| N22 | series | Only the next dates of a series can be changed. A wrong title, organiser, month or rule cannot be corrected or removed | An edit and a remove |
| N23 | series | An event in a series shows only a raw ID, and nothing on "this date only" or "all dates" | The series name and the choice |
| N24 | claim | The typed reason is lost after an error | The reason kept |
| N25 | claim | A person who claims from the app is only "Signed-in app user" | Enough to know who asks |
| N26 | claim | The trail says `admin.claim.reject` | "Rejected" |
| N27 | categories | Two people at once: the second choice replaces the first (Café became Club) and nobody is told | "Already sorted by ..." |
| N28 | categories | Nothing confirms a choice; the row just goes | A short "Saved" |
| N29 | editorial | Picks cannot be put in another order | Move up, move down |
| N30 | editorial | A closed pick in a live month shows only in its row, not at the top | A warning at the top |
| N31 | collection | The public page has no promise line and no "checked" dates, though the preview shows both | The same as the preview |
| N32 | collection | A hidden venue still shows on the public page at first (I did not look again after the wait) | Gone, or the wait stated |
| N33 | collection | Adding a venue without the ticks is refused in raw rule text | Which tick is missing |
| N34 | collection | The words of the rules hold code, such as `trading_status = open` | Plain words |
| N35 | every page | On a phone (390 wide) the page is 424 to 1013 wide; buttons are off the screen | It fits |
| N36 | every page | On a slow line nothing shows after a click (`/queue` took 12.5 s) | A loading sign |
| N37 | every page | Codes "X2" to "X11" in the menu | No codes |

## What was right

- Sign-in link works; a used or old link says so; a member is refused in plain words; an unknown address gets the same answer as a known one.
- No page and no address opened for a member, suspended staff, or a founder who had not passed the second step.
- Suspended staff are out at the next page load. Each of the four roles sees only its own pages.
- Five queue items cleared by keyboard alone, about half a second each. Two people on one item: the second is refused, with the reason.
- Reject needs a reason in the queue, claims, trending, hide and remove. Wrong addresses say "Not here".
- Merge and split of places work. A correct phone shows "Plansy checks" as its source.
- Events show in Nairobi time. Claims are oldest first and the claimant's contact stays sealed (the brief expected it partly hidden).
- An editorial month cannot go live with a hidden or closed pick, and says which one. An empty collection cannot go live.
- Dark theme reads well, apart from N8.

## Set-up lines: what was wrong, and what works

Set-up took under 10 minutes on a clean cloud machine. In order:

1. **`pnpm db:start` stops with "network supabase_network_tonightly not found".** As the brief warned. It always happens on a
   machine that never had the network. The script then says it is "recreating" a network that is not there. This works:
   `docker network create -o com.docker.network.bridge.host_binding_ipv4=127.0.0.1 supabase_network_tonightly`, then `pnpm db:start` again (about 1 minute).
2. **Do not run `db:apply`.** The migrations already hold all of it. **But then one row is missing, and the console looks empty without
   saying why.** Sign-in works and the menu opens, but Today shows 0 everywhere, the queue and the claims are empty, and a queue item opened
   by address says "Not here". Do not report that as a fault: only `db:apply` writes the row, and the brief and the README do not say so.
   (Correction: the first push of this file said staff are refused at sign-in. That was wrong; I had not tested it. This is what I saw when I
   took the row away and put it back.) Add it by hand on the local database, once, before you walk:
   `insert into public.app_config (scope, key, value, is_public, note) values ('global', 'admin.require_aal2', 'false', false, 'LOCAL ONLY') on conflict do nothing;`
3. **Docker was not running.** `dockerd` started by hand works.
4. **Browser:** plain `chromium.launch()` from the machine's own Playwright works; `PW_CHROMIUM` was not needed for that.
5. **`pnpm env:local` does not write a file for `apps/admin` or `apps/api`.** Give those two their settings yourself:
   - API (port 5185, `tsx src/server.ts`): `TONIGHTLY_ENV=local`, `DATABASE_URL`, `SUPABASE_JWT_SECRET`, `SUPABASE_URL`, and for the console
     `ADMIN_AUTH_URL` and `ADMIN_AUTH_ANON_KEY` (without these two, staff actions are closed).
   - Console (5186, `next dev`): `NEXT_PUBLIC_SUPABASE_URL`, `SUPABASE_ANON_KEY`, `ADMIN_LOCAL_DB_URL`, `ADMIN_REQUIRE_MFA=false`.
     **Leave `ADMIN_API_URL` empty for almost every page** (corrected: the first push said to set it). With it set, the API answers
     "Unknown action." to every staff action except collections and tester codes. Without it, the console's local stand-in does the
     work. Restart the console with `ADMIN_API_URL=http://127.0.0.1:5185` only for `/weekly` and `/testers` (both
     open that way). `/trending` works only with it empty, and its "Run now" works neither way (see the faults).
   - Web (5180): run `node scripts/copy-maplibre-worker.mjs` first, then `next dev`, with `NEXT_PUBLIC_API_URL` and `NEXT_PUBLIC_SITE_URL`.
6. **Packages to build first:** `pnpm --filter '@tonightly/api^...' --filter '@tonightly/web^...' --filter '@tonightly/admin^...' run build`.
7. **The sign-in email's own link does not open the console** (it goes to the auth server, then to port 5180). Take the `token` from it and open
   `http://127.0.0.1:5186/sign-in/link?token_hash=<token>&type=magiclink`. The email shows no code to type.
8. **The seed gives the console 41 places, 12 events and 70 queue items, but no repeating events, collections, kinds to sort or trending items.**
