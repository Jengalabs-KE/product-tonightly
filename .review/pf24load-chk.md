# pf24load-chk: the 12 made-up venues, checked

Round: 1
Findings: 7
Blockers: 0
Majors: 1
Minors: 6
Tests: pass

Checked: the pf24load branch (`pf24load-venue-test-c8ke5x`) at `570bebbc1`, merged with `origin/main` at `1c6f4ed8b`. Reviewer: a fresh session that did not write the code. Made-up data only, on a local throw-away database. The test site was not touched.

**The loader is safe to land. Fix M1 before friends test:** the web home page, the first page a friend sees, cuts the made-up label off 5 of the 12 venues.

## The questions asked

| Question | Answer |
| --- | --- |
| Loads 12, and a second run adds nothing? | **Yes.** "Added 12 of 12", then "Added 0 of 12". The second run changed no row in any of 310 tables. |
| Takes away exactly its own 12? | **Yes.** With 3,013 other places and an older "(demo)" venue there, all came through unchanged. |
| Also after bookings? | **Yes, by hiding.** A venue that a plan, booking or save points at is hidden, not deleted. Open requests are withdrawn. A confirmed table stays. See m1. |
| Refuses any database not local or named? | **Yes.** See "The target" below, and m2. |
| Nothing about the test site in the repository? | **Yes, for this work.** No address, project name, key or account is added. |
| Made-up label on every venue, everywhere? | **No.** Messages and place pages: yes. Web home page and small phones: cut off. See M1. |
| None on a real venue's spot? | **Yes, against the places in the database.** With another place on all 12 starting spots, each moved at least 30 metres away. A real venue missing from the database can't be seen. |
| No real name, phone or picture? | **Yes.** No contact or photo on any. Web searches covering all 12 invented names found no such business. |
| No message, WhatsApp or mail goes out? | **Yes.** While booking and removing, the program connected to nothing but the local database. No SMS, and no message row held any text. |
| What would a database step do to real data? | **There is none.** This work adds no migration. See "Real data". |

## Major

**M1. The made-up label is cut off on the web home page and on small phones.**

- Web home page, at 320, 390 and 1280 px wide: Jumbrik Choma Yard, Kipwelli Taproom, Quorrin Rooftop, Vumbelo Kitchen and Orrisway Lounge lose all or part of "(demo)". The first reads "Jumbrik Choma Yard (…". These cards have no "Made-up venue" badge, so nothing else says it.
- Phone app, "For you" list on Today, at 320 px: Kipwelli, Dovetta, Vumbelo, Quorrin and Orrisway lose it. At 390 px all fit.
- Why: the name is cut to fit, and the label is at its end. The cards are older than this work. The test comment "short enough that no screen or message cuts the label off" is wrong.
- Fix: show the "Made-up venue" badge in `apps/web/src/consumer/components/TodayRows.tsx:58`, as `cards.tsx:29` already does on Explore, and in the phone's `ItemRow` (`apps/mobile/src/features/explore/components/ItemCard.tsx:297`).

## Minors

- **m1. After take-away, a plan loses the venue's name where it matters most.** The guide says the plan still shows it with "(demo)". The plan's list of options no longer carries the name. From the code, the web headline becomes "The winner" and the phone says "No longer listed". The name stays in the summary line and the booking. Fix the guide, or the page.
- **m2. A misspelt "production" is not caught on a local database.** `TONIGHTLY_ENV=Production`, `PRODUCTION` or `prod` loads. A database elsewhere is still refused, because it needs exactly `staging`. Fix: refuse any value that isn't one of the four known ones, as `config.ts:152` does.
- **m3. The web's "Karen" filter shows none of the three Karen venues.** They stand 3.1 to 3.9 km from the centre the web uses for Karen, and the filter reaches 3 km. Search, the home page and direct links find them. Fix: start them nearer that centre.
- **m4. A report about a made-up venue doesn't keep it.** Remove deletes the venue and leaves the report pointing at nothing. Only links the database enforces are looked at.
- **m5. The builder's hand-over names a vendor's model tier** (`.handover/pf24load.md`, line 4), against rule 8. Reword it when landing.
- **m6. The branch names break decision 146**, the builder's and this one's. Both were assigned. Land under a clean name.

## The target

Run with the built command. Nothing was written in any refused case.

| Database | Named as | `TONIGHTLY_ENV` | Result |
| --- | --- | --- | --- |
| This computer | not named, wrong name, or `Local/...` | not set | Refused |
| This computer | right | `production` | Refused |
| This computer | right | not set | Loads |
| Another address | `local/...` | not set, or `staging` | Refused |
| Another address | right | not set, `test`, `production` | Refused |
| Another address | wrong database | `staging` | Refused |
| Another address | right | `staging` | Loads |

"Another address" was the database container's own network address. No hosted database was tried. A tunnel looks local, and a live database would be accepted if a person names it and sets `staging`. The guide warns about the tunnel only.

## Real data

No database step comes with this work. The command itself, on a database with other places in it:

- **Load** adds 12 rows each to `places`, `demo_venues` and the search index. No existing row changes.
- **Remove** puts every table back as it was, except `places_history`, the change log, which keeps 12 rows about the deleted venues.
- **After bookings**, remove also changes testers' own rows: open requests at the 12 become withdrawn, and their plans go back to "decided". Nobody is told.

The two new migrations in the merge (`20261224070300`, `20261224070400`) come from `main`, not from this work. They were not reviewed here.

## Merge

- First merge, with `main` at `350d3fca9`: no clash.
- `main` then moved to `1c6f4ed8b`. Second merge: **one clash, `STATUS.md`**. Both sides added a section at the top. Both are kept.

## Tests

On the merge with `1c6f4ed8b`:

```
API, group 1 (new file, venue guard, takedowns, saves)     Test Files  5 passed (5)   Tests  106 passed (106)
API, group 2 (Tilly booking, hand-offs, wiring, consent)   Test Files  4 passed (4)   Tests  66 passed (66)
API, group 3 (own bookings, plan moved, trust, routes)     Test Files  6 passed (6)   Tests  97 passed (97)
Web label and booking tests                                Test Files  5 passed (5)   Tests  49 passed (49)
Phone label and booking tests                              Test Files  3 passed (3)   Tests  62 passed | 2 skipped (64)
Database tests, 6 files                                    419 ok, 0 not ok
Type check, apps/api: exit 0. Lint, changed files: exit 0.
```

- `002_people_places` and `g4_self_booking` first showed 7 failures, on a database full of leftovers from the API tests. On a clean one both pass in full.
- The full suites were not run. Web and phone type checks were not run: this work changes no web or phone file.
- The booking walk that watched for outside connections, and the refusal table, ran before the second merge. The loader's files are the same after it, and its own after-bookings test passes there.
- Phone screens were checked in the app's web build, not on a phone.
- `scripts/db-start.sh` fails with the Docker version here (29) when its network doesn't exist yet. It is old and not from this work. I made the network by hand.
