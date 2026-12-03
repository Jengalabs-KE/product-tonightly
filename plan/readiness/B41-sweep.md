# B41 readiness sweep: web half

Task q27 (sprint item 27). Written 2 Dec 2026 by a cloud session (attempt 1, sonnet, high).

## 1. Result in one line

**Not run. The sweep is held.** The web half of the matrix is ready to run, but there is no staging link and no fixture account names yet, so nothing has been checked and no screen is called ready.

Words used here follow `plan/06` section 1: "built", "pushed", "in review", "merged, not yet verified on staging". Nothing below is "verified".

## 2. Why it is held

The brief says the sweep is held until Sun 13 Dec (`plan/14` phase F, row "F, Sun 13 Dec, B41") and until staging serves the merged sprint build. The Mac then gives the staging link and the fixture test accounts by name.

- Today is 2 Dec. Phase F is 11 days away.
- `STATUS.md` says the next step is P2 staging setup (Thu 3 Dec); no staging link is recorded in the repo.
- No staging link and no account names came with the brief.
- Rules: read-only on the product; fixture accounts only; no real person's account; zero spend. Checking localhost or a stand-in would break `plan/06` section 1 ("not localhost"), so it is not done and not reported as a check.

Everything that can be done before the link exists is done: the checklist. Everything else waits.

## 3. What is ready

- `plan/readiness/b41/matrix.md`: all 18 rows of `plan/06` section 6, expanded to screens and roles.

| Count | Value |
| --- | --- |
| Rows in `plan/06` section 6 table | 18 (M01 to M18) |
| Web pairs (screen × role) | 182 |
| Refusal pairs (a role opening a URL it must not open) | 23 |
| Pairs in all | 205 |
| Cells (4 per pair: desktop and phone, light and dark) | 820 |
| Hand flows in a browser | F-1 to F-11 and five extra flows (silent venue, counter-offer, guest after the lock, "can't make it" at each stage, offline mid-vote) |

## 4. Results

### 4.1 Matrix rows

| Row | Area | Cells to check | Run | Pass | Fail |
| --- | --- | --- | --- | --- | --- |
| M01 | First open, sign-in, onboarding | 56 | 0 | 0 | 0 |
| M02 | Tonight home and Ask | 24 | 0 | 0 | 0 |
| M03 | Explore, search, map, feeds, Right Now | 48 | 0 | 0 | 0 |
| M04 | Place, menu, Takes list, event page | 48 | 0 | 0 | 0 |
| M05 | New Plan and invite | 8 | 0 | 0 | 0 |
| M06 | Plan home to swipe (private answers) | 60 | 0 | 0 | 0 |
| M07 | Deciding, It's on, booking, re-plan | 108 | 0 | 0 | 0 |
| M08 | The night | 36 | 0 | 0 | 0 |
| M09 | Take composer | 4 | 0 | 0 | 0 |
| M10 | Party | 24 | 0 | 0 | 0 |
| M11 | Profile, saves, Crews, Activity | 48 | 0 | 0 | 0 |
| M12 | Settings, privacy, data rights | 8 | 0 | 0 | 0 |
| M13 | Submit, report | 16 | 0 | 0 | 0 |
| M14 | Web guest pages | 16 | 0 | 0 | 0 |
| M15 | Venue page | 64 | 0 | 0 | 0 |
| M16 | Admin console | 220 | 0 | 0 | 0 |
| M17 | WhatsApp flows | 0 (Mac owed) | 0 | 0 | 0 |
| M18 | Landing site | 32 | 0 | 0 | 0 |
| | **Total** | **820** | **0** | **0** | **0** |

(Cells per row include that row's refusal pairs: M08 has 7+2, M10 4+2, M15 8+8, M16 44+11.)

### 4.2 Private answers and refused URLs

| Check | Rows | Result |
| --- | --- | --- |
| No private answer shows to another role (Plan home, availability, private needs, vote, party page, profile, saves, Crews, Activity) | M06, M10, M11 | Not run |
| A member opening venue URLs V1–V8 is refused | M15 (8 pairs) | Not run |
| A member opening admin URLs X1–X11 is refused | M16 (11 pairs) | Not run |
| Admin roles that must be refused a screen are refused (data, not just a hidden button) | M16 | Not run |
| A web guest opening the bill split, home safe, host a party and party page is refused | M08, M10 (4 pairs) | Not run |

### 4.3 Hand flows in a browser

| Flow | Result |
| --- | --- |
| F-1 Onboarding | Not run |
| F-2 Home and Ask | Not run |
| F-3 Place page | Not run |
| F-4 Group plan, Simple mode | Not run |
| F-4a The open vote | Not run |
| F-5 Booking (fake venue) | Not run |
| F-6 Concierge chat | Not run |
| F-7 Review | Not run |
| F-8 Host a party | Not run |
| F-9 Profile | Not run |
| F-10 Venue claim | Not run |
| F-11 Admin verification (look only) | Not run |
| F-12 WhatsApp | Mac owed |
| Silent venue; counter-offer; guest joining after the lock; "can't make it" at each stage; offline mid-vote | Not run |

## 5. Findings

None yet. A finding is a numbered failure from a real run, with a severity and an owner. This sweep has had no run, so none is raised and none is invented.

Format for the run (one per failure):

```
B41-<n>  <severity>  <row and pair>  <cell(s)>  <what showed>  Screenshot: <name>  Owner: <workstream>
```

Severity words (decision 144): blocker: a wrong result, data loss, money or security exposure, or a main path that does not work. Major: a real case gives a wrong or unsafe result, or a promised rule can be got round in normal use. Minor: an edge case, a forged input, a confusing message, a doc mismatch. Low: wording and tidiness. A round passes with no blocker and no major.

### Notes from reading the docs (not failures, not counted)

1. `plan/06` row "Web guest pages" says W1–W4; `docs/product/11` also lists W5 ("Get the app" prompt). Minor doc mismatch to settle; W5 is listed as an extra in the matrix.
2. `apps/admin/README.md` says who can do what for most actions, but not who may open X7 Agent log (curator, moderator), X9 Data quality, or X10 Cost dashboard (beyond cost caps being the founder's). The sweep records what each role sees and raises a finding only for a leak or break. Minor doc gap.
3. `plan/06` says a member trying venue URLs "must be refused", but V1 is a claim landing that an owner opens from a link before any account exists. The sweep records which it is. Minor doc question.
4. `plan/06` section 2 lists Maestro flows F-1 to F-9 and section 6 lists hand flows F-1 to F-12. No conflict; noted so the Mac knows F-10 to F-12 are hand-only.

## 6. Mac owed

Listed in full in `plan/readiness/b41/matrix.md` section D:

- iOS and Android test builds, every screen.
- Screen 28 (swipe, app only), screen 7 contacts permission.
- F-12 WhatsApp on a team phone, as a user and as a venue (M17).
- Maestro F-1 to F-9.
- The founder's walk of the core loop on his own phone, and his yes.
- Drills: takedown inside the clock, vendor purge, budget breaker (and restore, WhatsApp number off, model provider off).
- Accessibility manual pass, performance measures, launch checklist.

## 7. To run this sweep (for the Mac, on or after Sun 13 Dec)

1. Give the session the staging link, the build number and the fixture account names for: member, a second member (privacy on and off), organiser, host, venue staff, curator, moderator, ops, founder; and the fake-venue environment for booking.
2. Check that staging serves the merged sprint build (tracker row for each merged branch) and that no pending branch changes a screen being checked (`plan/06` section 1, "test after changes land").
3. Use a checker session that did not build the screens.
4. Work through `matrix.md` section B, then C. Cells use 1280 px desktop and 390 px phone width; light and dark by the theme switch. Screenshots go to a local folder outside git (they show only fixture data, but the rule is: only the report and scripts are committed).
5. Fill sections 4 and 5 of this file from the run. A round passes with no blocker or major.

## 8. Limits of this document

- No staging link, no accounts and no build number were available, so no screen was opened and no screenshot taken.
- The expected-access table for admin screens comes from the admin README, not from a running console.
- Cell counts are for the matrix as read on 2 Dec; they change if `plan/06` section 6 or the screen list changes.
