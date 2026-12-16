# 16. Next sprint backlog (from 8 Dec 2026)

Written 7 Dec 2026, when Plansy was put on staging for Nilay's review (`plan/15`). Everything here is left for the next sprint: it does **not** block the review. Small review findings stay in `docs/OPEN-ITEMS.md`.

Order: A first (finish what is nearly done), then B (Nilay's answers unblock it), then C. Nothing paid until Nilay says so (decision #40).

## Nilay's review feedback, 8 Dec (do first, in this order)

From the review checklist (Claude Doc, tracker table "Feedback tracker"): https://claude.ai/artifact/V82uf8Jw4SBtWcD2XgivWJ. Update the doc's Status column as each row moves.

| # | Feedback | What we will do |
| --- | --- | --- |
| F1 | Not "tonightly" anywhere; the app is Plansy | R3 below, then redeploy staging |
| F2 | Explore shows offices and everyday places | R4 below; going-out places only on Explore and Today |
| F3 | None of the collections work | Find why each collection fails (`apps/admin/src/collections`, `apps/api/src/modules/places/discovery.ts`, Explore `ItemCard`), fix, check each on staging |
| F4 | Sign-up as well as sign-in; usable without an account | Sign-up and sign-in pages (dummy code check, decision 44). Guest mode keeps plans and saves on the phone and moves them to the account on sign-up |
| F5 | Light and dark mode; cleaner, Apple-like design | Light theme beside dark, following the phone, switch in Me. Clean-up pass on spacing, type and cards in both kits |
| F6 | Illustrations poor, not Nairobi or Plansy | R7 below, in a Plansy style drawn from Nairobi apps; collections art too |
| F7 | Today too simple: must be immersive, interactive, addictive | Opus design and architecture session with research first, then a Netflix-style Today of rows: trending near you, social trending with numbers, what's on nearby, visited, want to go, our picks |
| F8 | Accurate places, reviews, events, social trends ("we cannot move forward without this data") | Nilay, 8 Dec: the app stays free, so data must be nearly free; he accepts the risk of open-source scrapers, including ones that get round bot blocks. Build agents build the free sources (Overture, OSM, Foursquare open places data, free API tiers, Instagram's official hashtag search) and our own public-page scraper; they do not build CAPTCHA or bot-block workarounds, logged-in scraping or fake accounts (Nilay runs that part himself if he chooses). Repo rule 1 is unchanged until Nilay edits it. Next: a free-source plan with Nairobi coverage; no builds until he approves. Then switch on B27 vendor import, the event readers (decision 3 on the checklist) and social trending through the vendor. No own scraper that gets round logins or bot blocks (repo rule 1) |
| F9 | Tilly answers badly, does not recommend, cannot book | Rebuild Tilly as the full assistant on F8's data; booking rules get a Fable review (repo rule 4) |
| F10 | Explore is a boring list (Nilay, 8 Dec): needs trending, events, a premium map, better search, full place pages | One design session with F7 (research first). Then: trending places (social and Plansy activity) and events; picks from what the person likes; premium map, tapping a pin opens the place; search that finds the right place and suggests similar ones for a plan; full place page with Book with Tilly, details, Add to plan. Trending needs F8 |
| F11 | Shared plan link says "link expired" (Nilay, 8 Dec); guests must join, pitch and use the AI without signing in, free | **Fix first.** Find why fresh invite links expire on staging, fix, check a guest can open, vote, pitch and ask Tilly without an account; re-check area 5 |
| F12 | Make a plan is hard to use (Nilay, 8 Dec) | Time slots set by the kind of night (dinner, drinks …); bigger, simpler time picker; add people from recents and groups with suggestions; Not tonight as free text the app parses; search-as-you-type with cards to pitch from; Pitch to plan from Today and Explore; researched, illustrated, interactive Pitch a spot that lists only going-out places (restaurants, bars and the like) and helps people find what they want (mood, area, budget, suggestions); full UI and UX audit (dropdown arrows sit outside the inputs) |
| F13 | Big groups need a pitch limit; add a "Simply decide" mode (Nilay, 8 Dec) | Pitches per person from one to three, three at most. Research and design Simply decide: the organiser gets a few strong suggestions, picks on the spot, the group is told; if someone rejects the pick, the second-best comes up. Must-have: the full pitch-and-vote flow is too long for some users, so this is the quick route. Part of the F12 design session |
| F14 | Send the agent to book, with a live status screen (Nilay, 8 Dec) | "Book it for me" opens a screen showing the agent messaging the venue on WhatsApp, then phoning if no reply, with each request's status (sent, waiting, confirmed, declined). Design and a demo on demo venues first. Real messages and calls need WhatsApp Business (after Meta verification) and a paid phone-call service: Nilay decides. Fable review of the booking rules (repo rule 4) |
| F15 | No way to review Make a plan as a non-organiser (Nilay, 8 Dec) | Staging only: a "View as" switch between demo people in one plan (organiser, friend with the app, guest without an account), plus seeded demo plans at each stage (pitching, voting, decided, on the night, split). Done with F11. Demo people are made-up, never real (repo rule 2) |
| F16 | A smooth group workflow in Make a plan (Nilay, 8 Dec: "research this and get this done") | Research first, then build. Saved groups people define and name; reuse a past plan's group in one tap; suggested groups from who you plan with most. Signed-in web users are the same members as app users, so groups work across app and web. Contacts only with consent (Kenya DPA 2019). Part of the F12 design session |
| F17 | No undo after calling off a plan (Nilay, 8 Dec) | Undo for a few seconds after "Call it off", before the group is told; "Bring it back" on a called-off plan later, restoring votes and people and telling the group. A booking already cancelled stays cancelled and the plan says so |
| F18 | Deciding as a group: list or swipe, with photos, reviews, social posts (Nilay, 8 Dec: research and do the UI and UX) | Research group-decision and swipe apps and Respia's 2020 swipe flows (`knowledge/respia-2020/`). Design: places in play as a list to pick from or full-screen swipe cards, each with photos, reviews, Takes and social posts; matches show as they form. Part of the F12 design session |
| F19 | A plan gets stuck when no one else is in the group (Nilay, 8 Dec) | Bug: find where the plan waits for other people and fix it. The organiser alone can always move on (Simply decide, book, invite later); the plan says what the next step is |
| F20 | Plan decides after the votes before everyone has joined (Nilay, 8 Dec) | Add a first step, "Join and pitch": invitees join and pitch until a time the organiser sets; the organiser sees who has not joined and can nudge. Voting opens after. The plan decides only when everyone has voted or the vote time ends; the organiser can decide early (Simply decide) |
| F21 | The logic that picks the winning spot is not right (Nilay, 8 Dec: simulate and improve) | Write down today's rules; simulate many made-up groups (sizes, split votes, no-shows, vetoes, budgets, Not tonight, ties) and find bad picks; improve and re-simulate until right. New end: the app proposes a winner with its reason and a runner-up; the organiser confirms, sends it to book, or overrides. Fable review of the rules (repo rule 4) |
| F22 | Apply the same ideas to areas 6 to 9, 11, 12 (Nilay, 8 Dec: "make your own feedback and apply the same concepts and redesigns to the Takes etc") | Own review of each area on staging against Nilay's feedback so far (immersive and interactive, Apple-like, light and dark, Nairobi and Plansy art, social and trending, Tilly and booking built in, no dead ends, works without an account). Findings into each area's Feedback column marked "Team review", new tracker rows. Takes redesigned in the same spirit |
| F23 | The app must feel buttery smooth, premium and expensive: smooth scrolling and animation like Claude Duet and other top apps (Nilay, 16 Dec: "review the UI … research and add that task") | Plan and audit tasks in `plan/23-premium-feel-and-motion.md`: M1 audit every screen on real phones against ten checkable points (no dropped frames, instant touch response, finger-following and interruptible springs, shared-element moves, no layout jumps, restraint, Reduce Motion, same feel on web); then a motion system, Reanimated 4, Gesture Handler, FlashList v2 and haptics on the phone, view transitions on the web, and the screens; M10 re-audit with before and after frame rates. Free libraries only. Not started |

## Found in the 7 Dec staging check (do first)

| # | Item | Note |
| --- | --- | --- |
| R1 | Android test build (APK) pointing at staging | No Android build tools on jenga-cloud. Free routes: install the Android SDK on the server, or the EAS free tier (needs an Expo account, Nilay). Until then the phone uses the staging link in the browser |
| R2 | No events on staging | The event reader is not switched on for staging (B5). Today feed shows "Nothing listed yet" |
| R3 | **Rename to Plansy everywhere users see it** (Nilay, 7 Dec: "i thought we called it plansy with the full branding") | Do first at the reset. Swap the drawn wordmark, mark and app icon in `packages/ui-web/src/art/svg.ts` and `packages/ui-native` (`wordmarkSvg`, `markSvg`, `appIconSvg`) for `brand/v2/logo/plansy-wordmark*.svg`, `plansy-mark*.svg`, `plansy-icon*.svg`; aria labels in both `components/Art.tsx`. Visible text: web `Logo.tsx`, `Nav.tsx` footer, `get-the-app/page.tsx`, `TakesPanel.tsx`, venue `Shell.tsx`, `VenueHome.tsx`, `terms-full.ts`, guest `PartyApp.tsx`, `ItsOn.tsx`, `chatMine.ts`; mobile `app.json` slug and scheme stay (code names). Code names `@tonightly/*` stay. Then redeploy staging (also brings the four 7 Dec merges and 405c6e9c) |
| R4 | Explore "All" lists everyday places first (Kenya Power, offices) | Default to going-out places; Everyday only by filter (plan/11 gap 5) |
| R5 | OpenStreetMap hours and phones not matched on staging | Run `python -m tonightly_ingest.cli osm --area nairobi` against `tonightly_staging` (the `bin/run.sh` entry only offers `overture`) |
| R6 | Staging fixes were stranded on a server branch for 4 days | Every staging change goes to `main` the same day |
| R7 | **Kenyan illustrations** (Nilay, 7 Dec: "make the illustration more kenya places nice realistic it can be entertainment etc") | Redraw the stand-in place art (`artSvg` kinds in both kits) as realistic Nairobi going-out scenes: rooftop bar with the skyline, nyama choma grill, live band at a Westlands club, Karura picnic, matatu-art night, Java-style café, gig crowd. Brand v2 colours (Cobalt, Jacaranda); no real venue names or logos. Opus design, one Sonnet page check on staging |

## A. Finish work that is built but not on main

| # | Item | Where | State on 7 Dec | Next step | Model |
| --- | --- | --- | --- | --- | --- |
| A1 | Mobile reskin, second part | `oracle/plskin` | First part merged 4 Dec. Fix round 1 owed (4 majors) | Fix, one check, merge | Sonnet fix, Opus check |
| A2 | Crew plans break when friends join by link | `oracle/plg3c` | Last review: fix needed | Fix, one check, merge | Opus |
| A3 | Store-review demo data | `oracle/plsdemo` | 1 major; migration `20261207130000` clashes with `pbp32`'s | Fix, renumber, merge (staging only until Nilay says, B2) | Sonnet |
| A4 | City pack tests | `oracle/pex25` | Check minors only | Run `supabase/tests/pex_city_pack_test.sql` on the server, merge | Sonnet |
| A5 | Explore snapshots | `oracle/pdes13` | 42 `ui-native` snapshot failures on main | Snapshot update, merge | Sonnet |
| A6 | Tracking plan migration | `pbp96` (landed) | Its migration is owed; `MIGRATION_PENDING` stays true | Write the migration, then switch the flag | Sonnet |
| A7 | Fix rounds in flight on 4 Dec | `pbp36`, `pex33`, `pex43`, `pex44` | Fix or check parts running when usage stopped | Finish each; merge at "minors only" | Sonnet, Opus check |
| A8 | Review-clean, not on main | `pbp41b` e6a40084, `plg3i` 25c8020b, `pui13` 604a5f63, `pex43` 8dff941f (check 2); `pbp96m` waits for sign-off | Landed 7 Dec (f59a7722, 0e42fca0, 86edd5ca, d9c50c18); pbp41b pgTAP on main still to run on the server | Check, merge | Sonnet |
| A9 | Booking agent parts 2 and 3 | `oracle/p10b29*` | Part 1 on main (state machine, 40 fake venues) | Finish Fable review rounds, merge | Fable |
| A10 | Unchecked fix | `oracle/pex18-build-mac` | Last major fix has no independent check | One Opus check, merge | Opus |
| A11 | Full database run on main | server | Last full green run at `e5260c04` (gate 9) | One pgTAP and API database run on today's main | Sonnet |

## B. Waiting for Nilay

| # | Decision | Recommended |
| --- | --- | --- |
| B1 | Escalated branches: `b44v` venue claims, `pdes12`, `plbplan`, `plg3x`, `plg47`, `plsblock` (and its migration rename) | Read the one-line summary of each in the review pack |
| B2 | Store-review demo data: hide from real users, or staging only? | Staging only |
| B3 | Design audit docs (`oracle/plansy-design-audit-mac`): merge without a code review? | Yes, docs only |
| B4 | Invite card on a public link: organiser's first name, or "A friend invited you to …"? | "A friend invited you to …" |
| B5 | Event sources on staging: switch on the nightly event reader for Ticketsasa, Mookh and Quicket after their terms are read? Luma's terms bar use without written permission | Read the three sites' terms first; Luma stays off until a partner yes |
| B6 | The 47 decisions in `plan/PLANSY-BUILD-PLAN-2026-12-03.md` section 8 (11 already "recommended") | Answer as one pack |
| B7 | Ratings source: paid vendor now, or a free Google key, capped, with the vendor only if the 10 Jan test fails | Free key first (when spending is allowed) |
| B8 | Model key for Tilly and the poster reader (open-model host, $30 a month cap) | When spending is allowed |
| B9 | Meta business verification and the D-U-N-S request (both free) | Start now: the slowest outside clocks |

## C. The rest of the beta scope (plan/13 and plan/14, not yet done or not yet proven)

| # | Item | Note |
| --- | --- | --- |
| C1 | Hold, release, change and swap a booking; the desk console (G8) | Fable; after A9 |
| C2 | Tilly in 1:1 WhatsApp on Meta's test number (WG2 is built, off) | Needs Meta's test number (Nilay) |
| C3 | The new look on the rest of the screens (UI-2b: Me, settings, Seen, Activity, onboarding) | Check on staging which screens still use the old kit |
| C4 | Ratings by source on place pages (RS) | After B7 |
| C5 | Security review (B39) | Fable; before any real users |
| C6 | Speed and low data (B40) | Guest page and first screen |
| C7 | Readiness sweep, every screen and role (B41) | After A and C1 to C3 |
| C8 | Scenario tests, all 45 rows (G10) | Part on main (`plscen`, `plg3e`); finish the rest |
| C9 | Staging: map pins and live vote totals read the main local database | Point the REST and Realtime services at `tonightly_staging`, or accept polling (docs/ops/STAGING.md, known limits) |
| C10 | Staging: a fixed link | The quick-tunnel link changes when its container restarts. A free named tunnel needs a Cloudflare account (Nilay) |
| C11 | Partner emails | Not before pex06's page-reader major is settled (`docs/OPEN-ITEMS.md`) |
| C12 | Server tidy-up | About 100 old test databases and part branches; the merge seat lock from 4 Dec |
