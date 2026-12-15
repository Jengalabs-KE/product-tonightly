# Plansy pb6 (Me and Privacy) and pb7 (Takes and Activity): build briefs

- **Date:** Tue 15 Dec 2026
- **Task ID:** D6
- **Files read:** `plansy/prototype-v3/README.md`, `plansy/prototype-v3/screens-account.js`, `plansy/prototype-v3/screens-takes.js`, `plansy/prototype-v3/kit.js`, `plansy/DECISIONS.md`, `plansy/code-file-list.txt`. To check which build is which, also: `plansy/prototype-v3/screens-kit.js` (row 3.7, where the Me screens live), `common/HANDOVER-SOBHAG-TO-JENGA-SEAT-2026-12-15.md` (sections 2 and 3), the Plansy repo rules file (the session-rules file at the repo root), and the D1 result (`D01-plansy-pb3b-explore-brief.md`) for its section layout.

## Summary

1. The reading "pb6 is row 3.6" looks wrong. Row 3.6 is sign-up, sign-in, the taste pick and no-account mode, and the hand-over says pb2 (`oracle/sob-pb2`, 65ba9f9b) already builds exactly that.
2. This file therefore treats **pb6 as Me and Privacy**: the Me screens of row 3.7 plus the Privacy screens the fix rounds added. **pb7 is Takes and Activity** (row 3.8), as TASKS.md guessed. Both readings stay open as Question 1.
3. Most code already exists on both apps (`me/`, `settings/`, `takes/`, `activity/`), so both builds are rebuilds on the pb1 kit, plus a few new parts (reactions, the "Your Take is up" toast, the Privacy turn-off sheets).
4. pb6 starts after pb1 and pb2 land. pb7 also needs pt31 (Take dishes and "Popular here", on `oracle/sob-pt37-land`) and, for Activity's links, pb4 and pt35b.
5. Likely size: pb6 about 2.5 agent-days (low 1.5, high 4); pb7 about 3 agent-days (low 2, high 5). Both sizes are unverified guesses.

---

## Part A. Which build is which

### What the files say

- **Decision 48** (13 Dec 2026): prototype v3 is the reference for "pb1 UI kit and pb2 sign-up first, then pb2b, pb3, pb4, pb6, pb7 and pu1; pb5 last". It does not say what pb6 and pb7 contain.
- **The prototype README** splits screens into rows: 3.1 Today, 3.2 Explore, 3.3 Plan, 3.4 decision rules, 3.5 Tilly and booking, 3.6 account, 3.7 kit and Me, 3.8 Takes.
- **`screens-account.js`** says: "Row 3.6: sign-up, sign-in, no-account mode and the taste pick". Its screens are `welcome`, `signup-phone`, `signup-code`, `signin-code`, `code-error`, `signin-code-error`, `signup-name`, `signin`, `taste`, `taste-needs` (and its ticked and declined states), `health-consent`, `health-consent-join`, `move-done`, `account-ask`, `no-account-me`. There is no signed-in Me screen in it.
- **The hand-over, section 2:** "`oracle/sob-pb2` 65ba9f9b: pb2, v3 sign-up, sign-in, taste pick and no-account mode (web and phone)". That is all of row 3.6.
- **`screens-kit.js`** (row 3.7) holds the signed-in `me` and `me-theme` screens, next to the kit and art boards. The README's fix-round tables put the Privacy screens in row 3.7 too.
- **Known builds by row:** pb1 is the kit (part of 3.7), pb2 is 3.6, pb3 is Today (3.1) and pb3b Explore (3.2), pb4 is the plan flow (3.3), pb5 is Tilly booking on demo venues (3.5, on main as `fac238c2`). Rows still without a build: the Me part of 3.7, and 3.8.

### Reading used in this file

| Build | Covers | Prototype screens |
| --- | --- | --- |
| **pb6: Me and Privacy** | The signed-in Me tab, Appearance and data settings, Privacy and consents | `me`, `me-theme`, `privacy`, `privacy-ask`, `privacy-health-off`, `health-consent-me`, `privacy-needs`, `privacy-needs-ticked`, `privacy-health-on`, `privacy-ask-contacts`, `privacy-contacts-off`, `contacts-consent-me`, `privacy-ask-location`, `privacy-location-off`, `location-consent-me` |
| **pb7: Takes and Activity** | The Activity tab, the Takes feed, leaving a Take, tagging a dish, your own Takes | `activity`, `takes`, `takes-empty`, `take-new`, `take-dish`, `take-posted`, `profile-takes` |

This matches the D1 brief's out-of-scope line ("Me (pb6), Takes (pb7)"). It is still **unverified**: no file in the pack names pb6 or pb7's scope. What would check it: the sprint plan `plans/SPRINT-PLAN-2026-12-08.md`, or the sprint session note where decision 48 was made.

### Rules for both builds (from DECISIONS and the repo rules file)

- Prototype v3 is the look (decision 48). Tabs are Today, Explore, Plans, Activity, Me (decision 41).
- Use pb1 kit parts and tokens only. Kit rules from v2: one filled button per screen, three button styles, one tag per card. The match pill does not count as a tag.
- Notes from pb1 (hand-over section 3): `ListRow selected={…}` for choice rows; a string `tag` on an `ArtCard` becomes a glass tag; `.gb.sm` buttons already get a 44 px tap area.
- Light and dark for every screen. Dark is grey, never black (`me-theme`).
- People are initials on grey. No portraits (v3 choice 4).
- Made-up data only in fixtures. No real names, phone numbers, contacts or locations in git (repo rule 2).
- Nothing paid (decision 40). No new data source (decisions 46, 52).
- No old product name or vendor name in code, comments, screens, commits or branch names (decision 146, repo rule 8).
- No CI runs. Test lean before pushing (repo rule 11).

---

## Part B. pb6: Me and Privacy

### B1. Where pb6 sits

- Comes after pb4 in decision 48's order. Needs pb1 (kit) and pb2 (taste pick, food needs, health-facts consent) on main first, because Me links into pb2's screens and reuses its consent body.
- The phone already has `me/` (with a `reskin` snapshot test) and `settings/` (Account, Privacy, ConsentAsk, Data, Notifications, rights, consents, lowData). The web has `me/page.tsx` and `me/privacy/`. So pb6 rebuilds these on the kit and lines them up with v3. It is not a new feature.
- **Check first:** `me/__tests__/__snapshots__/reskin.test.tsx.snap` suggests pb1 may already have reskinned part of Me. If so, pb6 is smaller. Read pb1's branch before starting.

### B2. Every screen and state

"Web" is `apps/web`, "phone" is `apps/mobile`. Every screen in light and dark.

| # | Screen id | What it shows | Notes for the build |
| --- | --- | --- | --- |
| 1 | `me` | Large title "Me" with a share button. Profile row: initials avatar, first name and initial ("Amani K"), "12 places visited · 4 Takes", chevron to Your Takes. Group 1: Want to go (count), Visited (count), Your Takes (count), Groups (count). Group "Settings": Appearance (value "System"), Low data (switch, "No photos until you tap; art stays"), Taste and food needs, Privacy and consents. Tab bar with Me selected. | Drop the "Design (prototype only)" group (Kit, Nairobi art set): it is not shipped. Show Groups for every signed-in person (the prototype hides it in its "friend" mode only because that mode is a stand-in). Rows v3 does not draw: Question 2. |
| 2 | `me-theme` | Nav "Appearance". Three tiles: System (ticked), Light, Dark, each with a small light or dark sample. Note: "System follows the phone's own light or dark setting. Dark is grey, never black." Group "Data": Low data switch ("Photos load only when you tap them. Art and lists stay. First screen stays under 300 KB."), "Lists kept for offline: Last 24 h". Group "Motion": Reduce motion switch, "Follows the phone". | Tiles are a single choice: use `ListRow selected` style choice or the kit's tile with a tick badge (check pb1). Use the one existing low-data switch (see section B4). "Lists kept for offline" is not drawn past its row: if a setting exists in `settings/Data.tsx` (check), show its choices with `ListRow selected`; if not, show the value with no chevron. |
| 3 | `privacy` | Me > Privacy: three rows, Contacts, Location, Health facts, each with its switch and a delete note. | The README describes this screen but its code is not in the pack (`app.js` or `screens-fix2.js` on main: **check** the drawn words). The app shows the real state of each consent, not the prototype's fixed "all on". |
| 4 | `privacy-ask` | Sheet: turning health facts off. Button "Turn off and delete". | Health-consent text says "Turn it off any time in Me, Privacy. We then delete them." Turning off must delete the stored food needs. |
| 5 | `privacy-health-off` | Result: health facts off, food needs deleted. | |
| 6 | `health-consent-me` | Turning health facts back on goes through the consent screen first. | Reuse pb2's consent body (`healthConsent` in the prototype). Back goes to `privacy`, not to sign-up. |
| 7 | `privacy-needs` | Food needs after the yes, with **no need chosen** at first. | Same rule as sign-up: nothing ticked at first. Reuse pb2's needs body. |
| 8 | `privacy-needs-ticked` | A food need ticked and saved, with the "Saved, with your yes" note. | |
| 9 | `privacy-health-on` | Result: health facts on again. | |
| 10 | `privacy-ask-contacts` | Sheet: turning contacts off, with its delete note. | |
| 11 | `privacy-contacts-off` | Result: contacts off. | |
| 12 | `contacts-consent-me` | Turning contacts back on asks for the yes again. | Same wording as pb4's `contacts-consent` (check). |
| 13 | `privacy-ask-location` | Sheet: turning location off. | |
| 14 | `privacy-location-off` | Result: location off. Distances stop showing everywhere. | |
| 15 | `location-consent-me` | Turning location back on asks for the yes again. | Same wording as pb3's `location-consent` (check). |
| 16 | Loading (not drawn) | Skeleton rows in each group while counts load. | Default, not a design. Use the kit skeleton. |
| 17 | Error (not drawn) | A count that fails shows "–" alone; settings rows still work. | Default, not a design. Never show a made-up count. |

**Taps that must work:**

- Journey 27: `me` → "Privacy and consents" → `privacy` → "Health facts" → `privacy-ask` → "Turn off and delete" → `privacy-health-off`.
- `privacy` → Health facts (when off) → `health-consent-me` → Allow → `privacy-needs` → tick a need → `privacy-needs-ticked` → Done → `privacy-health-on`. "Not now" on the consent leaves health facts off and saves nothing.
- `privacy` → Contacts → `privacy-ask-contacts` → turn off → `privacy-contacts-off`; and back on through `contacts-consent-me`.
- `privacy` → Location → `privacy-ask-location` → turn off → `privacy-location-off`; and back on through `location-consent-me`.
- `me` → profile row → Your Takes (pb7's `profile-takes`). Before pb7 lands, open the existing Takes list.
- `me` → Appearance → `me-theme` → a tile → back to `me` with the new value shown.
- `me` → Taste and food needs → pb2's `taste` screen.
- `me` → Groups → pb4's `groups` screen.
- `me` → Want to go and Visited: the prototype links both to Today as a stand-in. Open the existing saved and visited lists if they exist (check `me/` and `seen/`); if not, a plain list of place rows (`listCard`).
- Every screen has a way out.

### B3. Parts to reuse from the pb1 kit

Names on the right are a guess: **check** them against pb1 before building.

| Prototype part (`kit.js`) | Used on | pb1 component (check) |
| --- | --- | --- |
| `largeTitle` with `gb('share')` | `me` | large title header, glass button `.gb.sm` |
| `navBar` | `me-theme`, privacy screens | nav bar |
| `av` (initials, size `lg`) | `me` profile row | avatar |
| `grp`, `li` (with `val`, `sw`, `chev`, `lead`) | every list | inset grouped list, `ListRow` |
| `tile` (icon tile) | row leads | icon tile |
| `sw` | Low data, Reduce motion, privacy switches | switch |
| tile with tick badge | Appearance choice | choice tile, or `ListRow selected` |
| `sheet` | turn-off asks | sheet |
| `callout` | saved and declined notes | callout |
| `btn` (fill, tint, plain) | consent and turn-off buttons | button |

### B4. The data each screen needs

- **`me`:** first name, initials, places-visited count, Takes count, Want to go count, Visited count, Groups count. Settings values: theme choice, low-data state.
- **`me-theme`:** theme choice (System, Light or Dark), low-data state, offline window, reduce-motion state. Theme and reduce motion can live on the phone (and in the browser on web); they need no server. **Check** whether `settings/` already stores them.
- **Low data:** one switch only. The phone has `settings/lowData.ts` and `explore/hub/lowData.ts` with a test `explore/__tests__/lowDataOneSwitch.test.tsx`. Keep that test passing.
- **Privacy:** for each of contacts, location and health facts: on or off, when the yes was given, and what is deleted on turning off. **Check** `settings/consents.ts`, `settings/rights.ts` and web `me/privacy/_parts/rights-api.ts` for what exists. Turning off must delete, as the drawn text promises (Kenya Data Protection Act 2019: consent can be withdrawn).
- **Food needs:** the same store pb2 writes. Other people only ever see counts (health-consent text: "Other people see a count, never who set what").
- The API paths are not in `code-file-list.txt` (it lists `apps/` only). **Check** `services/` before adding anything.

### B5. Likely code folders (all marked "check")

**Phone** (`apps/mobile/src/features/`):

- `me/index.tsx`, `me/Profile.tsx`, `me/ui.tsx`, `me/kit.tsx`, `me/nav.ts`, `me/format.ts`: the Me tab.
- `me/data/load.ts`, `me/data/client.ts`, `me/data/types.ts`, `me/data/routes.ts`: counts and links.
- `me/People.tsx`, `me/data/social.ts`: friends and people (Question 2).
- `settings/Home.tsx`, `settings/index.tsx`: settings list.
- `settings/Privacy.tsx`, `settings/ConsentAsk.tsx`, `settings/consents.ts`, `settings/rights.ts`: Privacy and the turn-off sheets.
- `settings/Data.tsx`, `settings/lowData.ts`: low data and offline lists.
- `settings/Account.tsx`, `settings/Notifications.tsx`: rows v3 does not draw (Question 2).
- `onboarding/screens/Diet.tsx`, `onboarding/permissions.ts`: pb2's food needs and consent parts to reuse.
- Tests: `me/__tests__/reskin.test.tsx` (and its `.snap`), `me/__tests__/screens.test.tsx`, `me/__tests__/rules.test.ts`.

**Web** (`apps/web/app/(consumer)/`):

- `me/page.tsx`: the Me page.
- `me/privacy/page.tsx`, `me/privacy/_parts/PrivacyScreen.tsx`, `me/privacy/_parts/DataRights.tsx`, `me/privacy/_parts/rights-api.ts`, test `me/privacy/_parts/privacy-screen.test.tsx`.
- `layout.tsx`: where a theme choice would be applied on web.

**Kit:** wherever pb1 put its components (not in the file list; check on pb1's branch).

### B6. Acceptance checks

Look and kit

- [ ] Every screen in B2 exists on phone and web, in light and dark.
- [ ] Each matches its prototype shot (`shots/<id>-light.png`, `-dark.png`) by eye: same rows, same order, same words.
- [ ] Only pb1 kit parts and tokens. No new hex colours or pixel sizes in the diff.
- [ ] One filled button per screen at most. Tap targets at least 44 px.
- [ ] No Kit or Art rows on Me.

Behaviour

- [ ] Appearance: System follows the phone's setting and changes live when the phone changes. Light and Dark override it. The choice survives a restart.
- [ ] Dark mode uses grey, never pure black.
- [ ] Reduce motion: off means "follow the phone"; on stops the decision 43 motion and haptics.
- [ ] Low data: one switch. Turning it on in Me changes Explore and Today too. The one-switch test passes.
- [ ] Privacy shows the real state of each consent.
- [ ] Turning health facts off deletes the stored food needs. A test proves the store is empty after.
- [ ] Turning health facts on goes through the consent first, with no need ticked.
- [ ] Turning contacts off stops contact use and deletes what the delete note says (check the note's words). Same for location: after turning it off, no distance shows anywhere.
- [ ] Turning any consent back on asks for the yes again.
- [ ] Counts on Me are real. A failed count shows "–", never a made-up number.
- [ ] No banned names anywhere. Lean tests pass (`pnpm turbo run lint typecheck test --filter='...[origin/main]'`). No CI run.

### B7. Snapshot tests to add

Light and dark for each, on both apps. Phone: extend `me/__tests__/reskin.test.tsx` (check name). Web: follow the existing web snapshot pattern (check).

1. `me`
2. `me-loading`
3. `me-theme`
4. `me-theme-dark-chosen`
5. `privacy` (all on)
6. `privacy-ask`
7. `privacy-health-off`
8. `health-consent-me`
9. `privacy-needs`
10. `privacy-needs-ticked`
11. `privacy-contacts-off`
12. `privacy-location-off`

Unit tests: theme choice saved and read; reduce-motion rule; health off deletes; each consent off and on; one low-data switch.

### B8. Out of scope

- Sign-up, sign-in, the taste pick, food needs at sign-up, no-account Me (`no-account-me`): pb2.
- The kit and art boards: pb1 and the prototype only.
- Groups and contacts consent inside a plan: pb4.
- Takes screens (`profile-takes` and others): pb7.
- Notifications settings content, account deletion and data-rights flows beyond keeping their rows (Question 2).
- Kiswahili and Sheng copy. Paid services of any kind.

### B9. Size

**Likely 2.5 agent-days. Low 1.5, high 4.** Unverified: the files hold no record of how long past screen builds took. A check would be the real time pb2 or pb3 took.

- About 15 screens and states, on two apps, two themes.
- Me and Privacy code exists, so most work is a rebuild plus the delete-on-off rule.
- The high case: pb1 component names differ, the Privacy screens' drawn words differ from the README's short descriptions, or delete-on-off needs new server work in `services/`.

### B10. Notes for the builder

- Branch: `oracle/tonightly-pb6` on the server, or `cloud/tonightly-pb6` in a cloud session (decision 146). Push only that branch. Never force-push.
- Start from main after pb1 and pb2 land. Commit after each finished step and push.
- Preview servers on ports 5180 to 5189 only. Stop only the process you started.
- Review per decision 144. Privacy and deletion count as security work, so use the strongest review tier the repo rules give.
- Update `STATUS.md` when done.

---

## Part C. pb7: Takes and Activity

### C1. Where pb7 sits

- Comes last before pu1 in decision 48's order. Needs pb1 and pb2 on main.
- **Needs pt31** (Take dishes and "Popular here"), which is on `oracle/sob-pt37-land` (939dec37) and not landed. The hand-over says it needs a migration rename and one full test run first. `take-dish` and the "Popular here" count on `take-posted` depend on it.
- **Activity's links** go to pb4 screens (join, vote, groups) and to pt35b's "Still coming?" (`oracle/sob-pt35b`, not landed). Where a target is not on main yet, link to the current route.
- The phone already has `takes/` (Composer, DidYouGo, PlaceTakes, PlanTake, Report, TakeBlock, TakeView, photos and media) and `activity/index.tsx`. The web has `takes/new`, `takes/[takeId]`, `takes/did-you-go` and `_lib/TakesPanel.tsx`. So pb7 is mostly a rebuild on the kit, plus reactions (check whether they exist).
- Decisions that apply: 28 (one Take per place per 30 days; an event at a venue counts separately), 29 (a hidden Take stays hidden; the author can post a new one), 11 and 13 (push caps and quiet hours), 46 (never store scraped reviewers' names or photos; this does not stop our own users' first names on their own Takes).

### C2. Every screen and state

| # | Screen id | What it shows | Notes for the build |
| --- | --- | --- | --- |
| 1 | `activity` | Large title "Activity". Group "Needs you": "Amani invited you: Friday choma night / Join and pitch by 6pm"; "Voting closes at 7pm / Friday choma night · Moto Choma Garden is ahead"; two more voting rows (group of 3, group of 12); "Still coming tonight? / Friday choma night · tonight 8pm"; "How was Moto Choma Garden? / Leave a Take: 20 seconds". Group "Earlier": "Zawadi reacted “Useful” to your Take"; "A table freed up at Mlima Rooftop / Fri 8pm for 6 · you asked to be told"; "Saturday brunch is on / Chai na Chapo · 4 going". Tab Activity. | "Needs you" first, nearest deadline first (default; the drawn order fits it). Each row's icon tile follows its kind (invite, timer, clock, star, bell, check). |
| 2 | `activity-empty` (not drawn) | "Nothing needs you" with a short line. | Default, not a design. Use the kit empty state. |
| 3 | `takes` | Nav "Takes", back, plus button (to `take-new`). Segment: Friends, Near you, Yours. Vibe chips (Live music, Choma, Rooftop, Dates, Cheap). Take cards: initials, first name, "at" place (link), "2 days ago · area", stars, art or photo with "Stand-in art" tag, text, dish with dish icon, `#vibe` tags, three reaction chips with counts: Agree, Want to go, Useful. Tab bar: Me. | Friends first, then Near you (screen description). The prototype sends the vibe chips to Explore; this brief filters the Takes feed in place instead (default; say so in the pull request). Near you naming: Question 3. Reactions: Question 4. |
| 4 | `takes-empty` | Same header and segment. Empty art `empty-takes`, "No Takes from friends yet", "After a night out, a Take takes 20 seconds and helps your crew pick next time.", button "Leave a Take". | "Leave a Take" needs a place. Not drawn: open a short list of places the person visited lately, or search if there are none (default). |
| 5 | `take-new` | Nav "Your Take", close button. Place header: art, "Moto Choma Garden", "Last night · with Uni crew". Stars (4 of 5) with "Really good". "Vibe" chips, several can be on: Loud, Chill, Good for groups, Dates, Fast service, Slow service, Cheap. Rows: "Tag a dish" (value Mbuzi choma), "Add a photo" ("Optional · no faces without their yes"). Text box. Dock: "Post Take". | Only "Really good" (4 stars) is drawn. Proposed words for the rest, unverified: 1 "Not good", 2 "It was OK", 3 "Good", 5 "Loved it". Decision 28: if the person already has a Take for this place in the last 30 days, say so and offer to edit that one. Keep the existing photo consent rule (`photoConsent.test.ts`). |
| 6 | `take-dish` | Nav "Tag a dish", Done. Search "What did you have?". Group "Popular here": dishes with "Tagged in N Takes", one ticked. Row: add your own typed dish. | Needs pt31. Typed dishes must not contain a person's name (moderation: check what `takes/Report.tsx` and pt31 do). |
| 7 | `take-posted` | The place page, scrolled to Takes: your Take first, "Mbuzi choma · 22 Takes" in Popular here. Toast: "Your Take is up. Friends see it in Takes." with Undo. | Undo works for 10 seconds (screen description), then the toast goes. The place page itself is pu1's (D2); pb7 adds only the toast, your Take on top and the count. |
| 8 | `profile-takes` | Nav "Your Takes", back to Me. Segment with Yours on. Your Takes, newest first, with reactions. | The description says "edit or delete any of them", but no control is drawn. Default: a "…" button on each of your own cards with Edit and Delete; Delete asks first. Not drawn: say so in the pull request. |
| 9 | Loading (not drawn) | Skeleton cards. | Kit skeleton. One failed card does not blank the feed. |
| 10 | Error and offline (not drawn) | Offline: the last loaded Takes with "Saved at …". Posting offline: keep the Take on the phone and post when back online, with a clear "Waiting to post" tag. | Defaults, not designs. Never show a made-up Take. |

**Taps that must work:**

- Journey 15: `activity` → "How was Moto Choma Garden?" → `take-new` → "Tag a dish" → `take-dish` → Done → "Post Take" → `take-posted` → "All 25" → `takes`.
- `takes` → plus → `take-new`; segment Yours → `profile-takes`; segment Friends and Near you switch the feed.
- A Take card's place name and art open the place page.
- `takes-empty` → "Leave a Take" → a place → `take-new`.
- `take-posted` → Undo (within 10 s) → back to `take-new` with the text kept.
- Activity rows open: the invite (pb4 `join`), the vote (pb4 `vote-open`), "Still coming?" (pt35b), the Take (`take-new`), the reaction (your Take in `profile-takes`), the freed table (place page, pt28), the decided plan (pb4 `decided`).
- Every screen has a way out.

### C3. Parts to reuse from the pb1 kit

| Prototype part | Used on | pb1 component (check) |
| --- | --- | --- |
| `largeTitle` | `activity` | large title header |
| `navBar` with `gb('plus')` or a plain button | `takes`, `take-new`, `take-dish`, `profile-takes` | nav bar, glass button |
| `seg` | Friends / Near you / Yours | segmented control |
| `chips`, `chip` (sm, line, on) | vibe filters, vibe picker, reactions | chip, chip row |
| `av` | Take cards, reaction row | avatar |
| `card` | Take card | card |
| `tag` (glass) | "Stand-in art" | tag, or ArtCard string `tag` |
| `ic('star')` row | stars on cards and `take-new` | star rating (check; may be new) |
| `grp`, `li` (lead, tick, val, chev) | Activity, `take-dish`, `take-new` rows | inset grouped list, `ListRow selected` for the dish tick |
| `tile` | Activity row leads | icon tile |
| `empty` | `takes-empty`, `activity-empty` | empty state |
| `.toast` with Undo | `take-posted` | toast (check; may be new) |
| field (multi), search field | `take-new` text, `take-dish` search | text field, search field |

If the star rating or toast is not in pb1, add it to the kit package with tokens only, and add a kit snapshot for it.

### C4. The data each screen needs

- **Activity item:** kind (invite, vote closing, still coming, leave a Take, reaction, freed table, plan decided), title, second line, deadline, link target, read or unread. **Check** what `activity/index.tsx` reads today.
- **Take:** id, author first name and initial (for initials), place id and name, area, posted time, stars 1 to 5, text, vibe tags, dish (optional), photo with consent flag (optional), reaction counts and which one the viewer chose, hidden flag (decision 29).
- **Feeds:** Friends (Takes by friends), Near you (Takes in the person's areas, by area until location is allowed), Yours.
- **Dishes:** per place, dish name and "Tagged in N Takes" count (pt31).
- **Reactions:** one per person per Take, of three kinds. **Check** whether `services/` has them. If not, pb7 adds a table and an API: that is a schema change, so it needs the strongest review tier and its own pgTAP tests (decision 47 shows how new table access is approved: new access rules may need Nilay's yes).
- **Rules:** no reviewer's or poster's name from a scraped source ever shows here (decision 46); only our own users' Takes. Counts are real. Distances show only after location is allowed.

### C5. Likely code folders (all marked "check")

**Phone** (`apps/mobile/src/features/`):

- `activity/index.tsx`: the Activity tab.
- `takes/index.tsx`, `takes/TakeView.tsx`, `takes/TakeBlock.tsx`: feed and card.
- `takes/Composer.tsx`, `takes/inputs.tsx`, `takes/model.ts`: `take-new`.
- `takes/photos.ts`, `takes/media.ts`, `takes/files.ts`: photo, with `__tests__/photoConsent.test.ts`.
- `takes/DidYouGo.tsx`, `takes/didYouGoClient.ts`: the "How was it?" prompt behind Activity's Take row.
- `takes/PlaceTakes.tsx`: Takes on the place page (for `take-posted`).
- `takes/Report.tsx`: report a Take (keep it on the card's "…" menu).
- `seen/Feed.tsx`: friends' feed; check whether the Friends tab should reuse it.
- Tests: `takes/__tests__/vibes.test.ts`, `didYouGo.test.tsx`.

**Web** (`apps/web/app/(consumer)/`):

- `takes/new/page.tsx`, `takes/_components/Composer.tsx`, `takes/_lib/compose.ts`, test `takes/_tests/compose.test.tsx`.
- `takes/[takeId]/page.tsx`, `takes/[takeId]/loading.tsx`, `takes/_lib/takes.ts`, test `takes/_tests/takes.test.tsx`.
- `takes/did-you-go/page.tsx`, `takes/_components/DidYouGo.tsx`.
- `_lib/TakesPanel.tsx`, `_lib/takes.ts`, `_lib/Vibes.tsx`.
- No web Activity route shows in the file list (`activities/[activityId]` looks like things to do, not the Activity tab: check). See Question 5.

### C6. Acceptance checks

Look and kit

- [ ] Every screen in C2 exists on phone (and on web where Question 5 says), in light and dark.
- [ ] Each matches its prototype shot by eye.
- [ ] Only pb1 kit parts and tokens. One filled button per screen. One tag per card. Tap targets 44 px or more.
- [ ] Art shows with "Stand-in art" when there is no photo.

Behaviour

- [ ] Activity: "Needs you" items come first, nearest deadline first; each opens its target.
- [ ] A Take can be posted with stars only; text, vibes, dish and photo are optional.
- [ ] Decision 28: a second Take for the same place within 30 days is not posted as new; the person is offered their existing one. An event Take counts separately.
- [ ] Decision 29: a hidden Take does not come back after an edit.
- [ ] Undo on `take-posted` removes the Take within 10 seconds and returns to the form with the text kept.
- [ ] After posting, your Take shows first on the place page and the dish count goes up by one.
- [ ] A photo with a face needs the person's yes (existing rule and test still pass).
- [ ] Reactions: one per person per Take; tapping the chosen one again removes it; counts update.
- [ ] Reaction alerts appear in Activity only. No push for reactions (default; push caps in decision 11 stay as they are).
- [ ] Near you follows Question 3. No scraped reviewer's name or photo ever shows.
- [ ] Offline posting keeps the Take on the phone and posts later, tagged "Waiting to post".
- [ ] No banned names. Lean tests pass. No CI run.

### C7. Snapshot tests to add

Light and dark, phone (new `takes/__tests__/reskin.test.tsx` and `activity/__tests__/reskin.test.tsx`, check names) and web (existing web pattern, check):

1. `activity`
2. `activity-empty`
3. `takes-friends`
4. `takes-near-you`
5. `takes-filtered` (one vibe chip on)
6. `takes-empty`
7. `take-new`
8. `take-new-already-posted` (decision 28 note)
9. `take-dish`
10. `take-posted` (toast showing)
11. `profile-takes`
12. `profile-takes-menu` (Edit, Delete, Report)
13. `takes-loading`
14. `take-waiting-to-post`

Unit tests: 30-day rule, hidden Take rule, Undo window, one reaction per person, dish count update, feed order (friends first).

### C8. Out of scope

- The place page itself (pu1, D2), apart from what `take-posted` adds.
- "Friends lately" on Today (pb3, on main).
- The plan, vote and "Still coming?" screens Activity links to (pb4, pt35b).
- The guest and friend versions of Activity (`guest-activity`, `friend-activity`): pb2 and pb4.
- Tilly's answers and booking (row 3.5).
- Follows, collections progress, streaks, crew leaderboard (v3 "not designed"; streaks are open question 8).
- Swahili and Sheng copy. Paid services. CI changes.

### C9. Size

**Likely 3 agent-days. Low 2, high 5.** Unverified, same reason as pb6.

- About 14 screens and states.
- Takes code exists on both apps, so the base is a rebuild.
- The high case: reactions need a new table and API (schema review), pt31 has not landed, or Activity needs new server items for each kind.

### C10. Notes for the builder

- Branch: `oracle/tonightly-pb7` or `cloud/tonightly-pb7`. Push only that branch. Never force-push.
- Start from main after pb1, pb2 and pt31 land. If pb4 and pt35b have not landed, link Activity rows to the current routes and say so in the pull request.
- If a migration is added, sort its name after main's highest migration (the hand-over shows two branches that clashed on `20261214120000`).
- Review per decision 144; any schema change gets the strongest tier.
- Update `STATUS.md` when done.

---

## Part D. Unverified, and what would check it

| Item | How to check |
| --- | --- |
| pb6 is Me and Privacy, pb7 is Takes and Activity | Sprint plan `plans/SPRINT-PLAN-2026-12-08.md`, or Nilay (Question 1) |
| pb2 covers all of row 3.6 | Read `oracle/sob-pb2` (65ba9f9b) |
| Whether pb1 already reskinned Me | Read pb1's branch and `me/__tests__/reskin.test.tsx` |
| The drawn words on the Privacy screens | Read `design/prototype-v3/app.js` and `screens-fix2.js` on main (not in the pack) |
| What turning contacts and location off deletes today | Read `settings/consents.ts`, `settings/rights.ts`, web `rights-api.ts` |
| Whether reactions exist on the server | Search `services/` and the database migrations |
| Whether a web Activity page exists | Search `apps/web` for the Activity tab |
| Where theme choice is stored today | Read `settings/` and web `layout.tsx` |
| Star labels other than "Really good" | Not in any file; proposed here |
| Both sizes | Compare with the real time pb2 or pb3 took |
| Apple's rule that apps with sign-up must offer account deletion (bears on Question 2) | Read Apple's App Store Review Guidelines, section 5.1.1; I did not read it for this brief |

## Questions for Nilay

1. **Are pb6 and pb7 what this file says?** TASKS.md guessed pb6 is row 3.6 (account and Me). But row 3.6 is sign-up, sign-in, taste pick and no-account mode, and the hand-over says pb2 builds exactly that.
   - **Recommendation:** pb6 = Me and Privacy (the Me screens of row 3.7 and the Privacy screens). pb7 = Takes and Activity (row 3.8).
   - Other option: pb6 = row 3.6, which would repeat pb2. Not recommended.
2. **Keep the Me rows that v3 does not draw?** The apps already have Notifications, account settings (sign out, delete account), data rights and People. v3's Me shows none of them.
   - **Recommendation:** keep them as plain kit rows: Notifications under Settings, and a new "Account" group with Data and your rights, Sign out and Delete account. Dropping them would remove ways to use data rights under the Kenya Data Protection Act, and may break an app store rule (unverified, see Part D).
   - Other option: build only what v3 draws, and design these rows later.
3. **In "Near you", whose name shows on a stranger's Take?** The prototype shows first name and initials, as for friends.
   - **Recommendation:** show "A Plansy member" with a plain avatar in Near you until a profile visibility setting is designed; friends still see first names. It is the safer default for people who never chose to be seen by strangers.
   - Other option: first name and initials for everyone, as drawn.
4. **Does the "Want to go" reaction also save the place?**
   - **Recommendation:** yes. One tap saves the place to Want to go and counts as the reaction. Reaction alerts go to Activity only, with no push.
   - Other option: reactions are counts only, and saving stays a separate button.
5. **Should pb7 build Activity on web too?** The prototype is phone only, and no web Activity tab shows in the file list.
   - **Recommendation:** phone only for Activity in pb7; Takes on web are reskinned because they already exist. Add web Activity later if the consumer web plan pages (hand-over, waiting item 4) go ahead.
   - Other option: build web Activity now (adds about half an agent-day; unverified).
