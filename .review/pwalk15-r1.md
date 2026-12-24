# pwalk15, round 1: our staff, safety, money and system pages

Sha walked: `9f6e3dfc7f785c47a50a99e0ec2a627a6d82a830`
Blockers: 3, Majors: 5, Minors: 36
Rows walked: 15 of 15
To walk again: 6

**This is not `origin/main`.** The brief says to walk this commit (from `origin/oracle/stack-1224a`) wherever it says main.

**How the console ran.** Most rows were walked with the local stand-in, as in walk 14. Weekly summary and tester codes need the
API, so they ran with it on. With the API on, the other staff actions on these pages all answer "Unknown action." I tried one on
each of `/takedowns/[id]`, `/agents`, `/advisories`, `/cost`, `/staff`, `/moderation`, `/bookings`, `/quality` and `/sources`.
That is fault B1 of walk 14. It is still open, it stops all nine pages on a server, and it is **not counted again here**.

**"To walk again".** On 23 Dec 2026 none of pxrep2, pxagent2, pfsrcm, pvsrcm, pt3 or the pt4 work was on main. Every row of
table B was walked all the same. Its faults are counted, unless the coming task is there to fix them.

## Every row

The result is the worst fault that touches the row. Pictures are in `.review/pwalk15/`.

| # | Page | Person | Result | Faults | Picture |
|---|---|---|---|---|---|
| A1 | `/takedowns` | ops, founder | major | M3, N1, N2 | `m3-founder-alerted.png` |
| A2 | `/takedowns/[id]` | ops, founder | blocker | B2, M1, M2, N3 to N7 | `m1-remove-ready-after-hide.png`, `m2-wrong-listing-refused.png` (none for B2 on purpose) |
| A3 | `/agents` | ops, founder | blocker | B1, N8 to N12 | `b1-everything-paused.png`, `b1-ask-still-answers.png` |
| A4 | `/advisories` | ops, and a person on the web | minor | N13 to N16, N36 | none |
| A5 | `/cost` | founder, ops | major | M5, N17, N18 | `m5-cost-total.png` |
| A6 | `/weekly`, `/weekly/file` | ops, founder | minor | N19, N20 | none |
| A7 | `/activity` | ops, founder | major | M4, N21 to N25 | `m4-activity-ops.png` |
| A8 | `/staff` | founder | blocker | B3, N26, N27 | `b3-give-a-role.png` |
| A9 | every page, each role | curator, moderator, ops, founder, member, signed out | right | none | none |
| B1 | `/moderation` | moderator, founder | AGAIN after pxrep2 (today: minor) | N28 | none |
| B2 | `/bookings` | ops, founder | AGAIN after pt4 and pxagent2 (today: minor) | N29 to N31 | none |
| B3 | `/quality` | curator, founder | AGAIN after pxrep2 (today: minor) | N32, N33 | none |
| B4 | `/quality/sources` | curator, founder | AGAIN after pfsrcm and pvsrcm (today: minor) | N34 | none |
| B5 | `/sources` | curator, founder | AGAIN after pfsrcm and pvsrcm (today: right) | none | none |
| B6 | `/testers` | ops, founder, a tester | AGAIN after pt3 (today: right) | none | none |

N35 touches every page and is not repeated in the rows.

## Blockers

### B1. "Everything is paused", and Tilly keeps answering
- **Does:** something is wrong with Tilly. The founder opens `/agents`, picks Everything, gives a reason and presses Pause.
- **Sees:** "Done." and a red line: "Everything is paused". The page says "The worker checks the switches before every tool call."
  Then a person asks for "a quiet bar in Westlands tonight" and gets a full answer. So does the next person.
- **Should see:** Ask stops, or says plainly that Tilly is off for now.
- **Repeat:** pause Everything, then ask on the web `/ask?q=rooftop bar in Kilimani` or through the API. Tried three times with
  "Everything" and "finder" both paused. The run list shows three new `finder` runs from after the pause.
- **Where:** the table `agent_pauses` is read by the console only. Nothing in `apps/api` or `services` asks it. The booking agent
  has a pause check, but `apps/api/src/modules/bookings/agent/store.ts:135` always tells it "not paused" for agent, venue and
  city. So a paused venue is not protected either. That part I read in the code; I did not send a booking request.
- **Pictures:** `b1-everything-paused.png`, `b1-ask-still-answers.png`

### B2. `/takedowns/[id]`: privacy fault, details held back
- **Severity:** blocker. Seen on more than one listing, and in the production build too.
- The details go to the orchestrator outside this repository. No picture, on purpose.

### B3. The founder cannot add a new staff member
- **Does:** opens `/staff` to give a new curator access. The page says: "The person must already have a Plansy account (they sign
  in once with their work email). Paste their account ID."
- **Sees:** neither step can be done. The new person types their work email on the sign-in page: no email comes and no account is
  made. A person with an app account has no email on it, so they cannot sign in to the console either. No screen I could find, in
  the app's web pages or the console, shows anybody's account ID.
- **Should see:** a way to add someone by work email.
- **Repeat:** sign in with a new work email (tried twice, no mail in the local inbox). Only SQL gets past it.
- **Where:** `apps/admin/src/server/actions.ts:28` (`shouldCreateUser: false`); the words are in
  `apps/admin/app/(console)/staff/page.tsx:47`; `apps/api/src/modules/auth/accounts.ts:8` makes accounts with no email.
- **What works:** with an ID taken by SQL, giving, changing and removing a role all work, at the person's next page.
- **Picture:** `b3-give-a-role.png`

## Majors

### M1. After "Hide", one more press removes the listing for good
- **Does:** picks Hide and presses "Do it". The page says "Done." The person presses "Do it" again, to be sure.
- **Sees:** the listing is removed for good. The choice had jumped to "Remove (final)" by itself. No question is asked and no
  reason is needed. The record then says "removed: —".
- **Should see:** a question before a final step, and a reason.
- **Repeat:** seen twice, on two listings.
- **Where:** `apps/admin/app/(console)/takedowns/[id]/page.tsx:108` picks "remove" as soon as the request is hidden. The form has
  no question, though Take down and Purge on `/sources` have one.
- **Picture:** `m1-remove-ready-after-hide.png`

### M2. Hide the wrong listing and it cannot be put right
- **Does:** hides a listing, sees it is the wrong one, unticks it and saves.
- **Sees:** "a hidden listing cannot be dropped from the request; reject or correct the request to show it again". The place's own
  page also refuses to put it back: "an open takedown covers this listing; decide it on Takedowns". The right listing can only be
  added next to the wrong one, and Remove would then remove both.
- **Should see:** a way to swap the listing and keep the request open.
- **Repeat:** seen three times, on three requests. The one way out is to close a real request as rejected or corrected, which
  puts a false answer on its record while its 24 hours run.
- **Where:** `supabase/migrations/20261208140100_pt41_01_plan_album.sql:139`
- **Picture:** `m2-wrong-listing-refused.png`

### M3. "Founder alerted" is written by the clock; nobody was alerted
- **Does:** ops looks at a request that is 20 hours old.
- **Sees:** "3 h 26 min left · founder alerted". The top of the page says "Alerts at 4, 12, 20 hours; the founder at 20."
- **Should see:** those words only when an alert really went out.
- **Repeat:** seen on two requests. No message or alert row was made for either.
- **Where:** `apps/admin/src/components/Countdown.tsx:20` prints it from the time alone. The rule `founder_alert_h` is used nowhere
  else. The worker only writes a log line once a day (`apps/api/src/worker/handlers.ts:104`). The server health check
  (`infra/monitoring/healthcheck.sh`) can warn when 6 hours are left, but by its own README it is off until someone switches it
  on, and it does not follow the 4, 12 and 20 hours. So ops may wait for a founder who does not know.
- `/cost` makes the same kind of promise: "At 70% the founder and ops are alerted". Only that same health check could do it.
- **Picture:** `m3-founder-alerted.png`

### M4. In the activity log, ops cannot see who did what
- **Does:** ops opens `/activity` to see who removed a listing.
- **Sees:** "d3096be2" and "2c66d2db" for everyone but themselves. The founder sees "Jabari" and "Rehema" on the same rows.
- **Should see:** the first name of each member of staff.
- **Repeat:** every time, signed in as ops.
- **Where:** `apps/admin/src/server/data.ts:632`: ops may read only their own row in `staff_roles`, so other names come back empty.
  `/agents` uses the same names.
- **Picture:** `m4-activity-ops.png`

### M5. "Total in the last 14 days" leaves out most of the money
- **Does:** the founder reads the total on `/cost`.
- **Sees:** "Total in the last 14 days: $0.05." The table for today, higher on the same page, adds up to $11.00.
- **Should see:** one total that holds all spend, or words that say what it leaves out.
- **Repeat:** every load. The sample data makes the gap look large, but WhatsApp spend is never in the total.
- **Where:** `apps/admin/app/(console)/cost/page.tsx:116`; its view `admin_spend_daily`
  (`supabase/migrations/20261202170000_b21_01_admin_actions.sql:1682`) counts agent and discovery runs only.
- **Picture:** `m5-cost-total.png`

## Minors

- **N1** `/takedowns`: code words: "remove_listing · via venue_page", "stop_reading", "received".
- **N2** `/takedowns`: with nothing closed yet, "Recently closed" is a heading with nothing under it.
- **N3** `/takedowns/[id]`: tick a listing, forget to save, act: "set the listings this request covers first". It does not say to press Save.
- **N4** `/takedowns/[id]`: a search with no match does not say that nothing was found.
- **N5** `/takedowns/[id]`: "from a other", "not built yet (B09 and B24)" and a button named "Do it" are not plain words.
- **N6** `/takedowns/[id]`: remove and correct take no reason, so the record shows "—" where the reason goes.
- **N7** `/takedowns/[id]`: a long event name drops to its own line, away from its tick box.
- **N8** `/agents`: a failed run is only a number. Nothing says which run or why.
- **N9** `/agents`: the same agent can be paused twice. Lift one and it is still paused, with no word about it.
- **N10** `/agents`: Pause Everything asks no question first.
- **N11** `/agents`: ops sees a Lift button for Everything, and is refused when they press it.
- **N12** `/agents`: a venue must be typed as a raw ID and is shown as one. "Ended pauses" does not say who ended them.
- **N13** `/advisories`: a new message or hidden area took about five and a half minutes to reach the web's Today page (production build). The page says nothing about a wait.
- **N14** `/advisories`: the public message does not name its area, and the form does not say to name it. A Westlands message shows on the Kileleshwa view.
- **N15** `/advisories`: a warning and a hide for the same area and day are both taken with no word. People then see both messages.
- **N16** `/advisories`: the list does not say who raised an advisory.
- **N17** `/cost`: raw errors: "capMicroUsd must be an amount in dollars.", "Number must be less than or equal to 1000000000". The $1,000 limit is not said.
- **N18** `/cost`: code words: "warn_70", "model_large".
- **N19** `/weekly`: a week with nothing in it shows "0" in one place and "held back" in the rest, as if there were something to hide.
- **N20** `/weekly`: a week in March 2027 opens and says "not ended yet".
- **N21** `/activity`: type a name in Staff ID and it is ignored: the full list comes back, with no word.
- **N22** `/activity`: no match gives an empty table with no words.
- **N23** `/activity`: filters need the exact start ("admin.") and the full target ID.
- **N24** `/activity`: advisory and booking rows do not say which area, or what was decided and why. Role changes do not name the person.
- **N25** `/activity`: the list stops at 200 rows and does not say so (read in the code).
- **N26** `/staff`: giving the founder role asks no question first.
- **N27** `/staff`: a wrong ID gives "Invalid uuid".
- **N28** `/moderation`: the appeals list does not show the reason given the first time.
- **N29** `/bookings`: an ordinary booking has no Take over button, and nothing says why.
- **N30** `/bookings`: "Someone else on the desk has this booking" does not say who.
- **N31** `/bookings`: code words: "human_review", "no_reply".
- **N32** `/quality`: a curator can answer the rows marked for the founder. They then count as "Founder's share: 3 of 3 pass".
- **N33** `/quality`: when every area is short, it says "their share goes to the other areas". There are none.
- **N34** `/quality/sources`: "never: nothing stored yet" stands next to 18 stored rows (`supabase/migrations/20261224020500_pu2_01_source_quality.sql:93`).
- **N36** `/advisories`: places in a hidden area stay in the plain list on `/explore`, with no message. The page names suggestions, feeds and Tilly's picks, but does not say that Explore keeps them.
- **N35** every page, light theme: small text on red and green badges and messages has a contrast of 4.1 to 4.3. It should be 4.5.

**Seen again from walk 14, not counted here:** no way to skip the menu by keyboard (its N5), a pattern error in the browser console (N17),
the menu takes half the screen at 390 px (N35), no sign of loading on a slow line (N36), codes such as "X2" in the menu (N37).

## What was right

- **Roles:** 29 addresses for six kinds of person, no mismatch with the role table. The wrong role gets "Not here" and no data.
- **Takedowns:** order, clock and overdue are right. Reject and escalate need a reason. Ops cannot close a legal notice.
- **Advisories:** warn, hide and lift work in the API at once. Wrong dates and more than 14 days are refused in plain words.
- **Cost:** only the founder moves a cap, and the breaker follows. The code of Ask reads the same caps.
- **Weekly:** small numbers are held back ("fewer than 5"), and no guest's name is in the page or the file. With the API stopped it says so.
- **Staff:** the last founder cannot be removed. **Moderation:** the same moderator cannot judge an appeal.
- **Bookings:** no venue was messaged by any press. **Testers:** a code is shown once, works for its own number only, and can be cancelled.

## How it was walked

- 1440 px for every page, then once at 390 px and once in the dark theme. `/agents` and `/activity` on a slow line.
- Every blocker and major was tried at least twice. Made-up people only.
- **Set by SQL, not by hand:** nine takedown requests with older times, three demo venues with their plans and bookings, one appeal,
  plans, guests and feedback for the weekly page, some run and budget dates, one source switched on, and account IDs for `/staff`.
