# @tonightly/fixtures

One made-up Nairobi that every Tonightly test, demo and staging seed uses. Build it in code, or write it out as JSON and SQL with one command.

Everything here is invented: venue names, addresses, people, phone numbers, web addresses, posters and reviews. No real person's data, ever (repo hard rule 2).

## What you get

| Part | How many | Notes |
| --- | --- | --- |
| Venues in the nine launch areas | 300 | Westlands, Kilimani, Karen, CBD, Lavington, Kileleshwa, Gigiri, Parklands, South B/C. Nine categories: Food 75, Drinks 50, Nightlife 35, Hospitality 30, Family 25, Culture 25, Events 20, Business 20, Wellness 20. Every area has Food, Drinks and Nightlife. |
| Getaways | 15 | The tenth category. In Naivasha, Nanyuki, Diani and Maasai Mara, outside the 300. |
| Events | 150 | All 10 categories; 8 recurring series; past, tonight, this week and later; scheduled, sold out, cancelled, postponed, moved and expected; Verified, Found and Unconfirmed labels. |
| People | 30 | Varied diets, faith rules, allergies, intolerances, budgets and start areas. One under 18, two web guests, three venue staff, four Tonightly staff roles, one suspended account. |
| Crews | 6 | Each built to test something (see below). |
| Plans | 12 | Every stage: draft, gathering, voting, locked, booking (two), booked, happened (two), cancelled, expired, and a party. |
| Bookings | 6 | With approvals, state events and WhatsApp messages. Waiting, counter-offer, confirmed with deposit, completed, and a decline followed by a second attempt. |
| Venue WhatsApp replies | 45 | English, Swahili, Sheng and mixed, each with the reading the reply reader must give. |
| Scripted fake venues | 40 | Opted-in venues that answer booking requests on a test clock: quick yes, slow yes, counter-offer, full, deposit first, asks a question, silent, Swahili yes, unclear then yes, STOP. |
| Posters | 8 | SVG in `assets/posters/`, with what a good extraction must read. Includes the risky cases: payment to a personal number, children, a private party, a cancelled stamp, Swahili, "this Saturday" with no date. |
| Web pages | 8 | HTML in `assets/pages/`: four venue sites, a menu with confirmed allergens, two event pages and an opt-out page. |
| Supporting rows | | Sources, outside ids, competing field values for purge tests, vendor ratings and excerpts, menus and dishes, tags, stats, claims, opt-ins, deals, deposit rules, consents, follows, Takes, visits, saves, Square up and payment intents. |

## Use it

```ts
import { buildWorld, personId, planId } from "@tonightly/fixtures";

const world = buildWorld();                      // the default made-up Nairobi
const amani = world.tables.users.find((u) => u.id === personId("amani"));
const demo = world.tables.plans.find((p) => p.id === planId("voting-friday-tonight"));
```

Ids are stable: `personId("amani")`, `planId("voting-friday-tonight")` and `fixtureId("venue:<slug>")` give the same UUID in JSON, SQL and every fake. Each place, event, person, Crew and Plan also has a `fixture_key`.

Change the moment everything is built around with `buildWorld({ anchor })`. The default anchor is Friday 5 February 2027, 12:00 in Nairobi (launch week 1), so "tonight" is that Friday.

`toEngineMember("wanjiru")` and `toEngineCandidate(place, menuItems)` give the shapes `@tonightly/huddle-engine` reads.

## Seed command

```bash
pnpm install   # from the repo root
```

```bash
pnpm seed
```

That writes `out/json/<table>.json` (one file per table, plus `_meta.json` with counts, `_venue_replies.json`, `_fake_venues.json`, `_posters.json`, `_pages.json`) and `out/sql/seed.sql`.

Options:

```bash
pnpm seed -- --anchor now --out ../../tmp/seed
```

- `--anchor now | YYYY-MM-DD | ISO time`: move every date so "tonight" is that day (snapped to midday Nairobi time).
- `--seed <name>`: a different, still valid, world.
- `--truncate`: the SQL starts by emptying every fixture table. Throwaway databases only.
- `--only json | sql`.

To prove the SQL loads (syntax, casts, insert order, foreign keys) into a throwaway Postgres:

```bash
pnpm check:sql -- "postgres://postgres@localhost:5433/postgres"
```

It creates and drops its own `fixtures_check` database and builds a shadow schema from the rows, because the real schema is B08's.

After changing `src/media.ts`, rebuild the committed posters and pages:

```bash
pnpm assets
```

## The fake ranges

| What | Range | Example |
| --- | --- | --- |
| People | +254 000 1NN NNN | `+254000100001` (Amani) |
| Venues (WhatsApp and phone) | +254 000 2NN NNN | `+254000200007` |
| Tonightly numbers | +254 000 9NN NNN | `+254000900001` (WhatsApp), `+254000900002` (SMS) |
| M-Pesa tills | 00NNNN | `000001` |
| Web and email | `*.example.test`, `@example.test` | `https://saffron-cafe.example.test` |
| Instagram handles | `fx_…` | `fx_saffron_cafe` |

No Kenyan operator uses a national number starting 000, so none of these can reach a real phone. Tests fail if any phone-shaped string outside the range appears in the world, the SQL or the assets. `isFakePhone()` and `isFakeTill()` are exported for the fakes to check before every send.

## The cast

| Key | Phone | Why they exist |
| --- | --- | --- |
| `amani` | +254000100001 | Main organiser for demos; no limits |
| `wanjiru` | +254000100002 | Vegetarian with a peanut allergy |
| `otieno` | +254000100003 | Tight budget, lives far (South B/C), loves the football |
| `achieng` | +254000100004 | Vegan with a sesame allergy |
| `farah` | +254000100005 | Halal and no alcohol |
| `priya` | +254000100006 | Hindu vegetarian, lactose intolerant (intolerance, not allergy) |
| `kamau` | +254000100007 | High budget, shellfish allergy, business dinners |
| `njeri` | +254000100008 | Pescatarian, gluten allergy (coeliac) |
| `baraka` | +254000100009 | Student, very low budget |
| `zawadi` | +254000100010 | Student, tree nut allergy |
| `mwangi` | +254000100011 | Family persona, plans with kids |
| `halima` | +254000100012 | Halal, no pork, egg allergy |
| `kevin` | +254000100013 | Party host; clubs and late nights |
| `imani` | +254000100014 | No alcohol by faith; mixes with drinking groups |
| `lucas` | +254000100015 | Visitor staying in a hotel, English only |
| `sanjay` | +254000100016 | Jain diet (strictest vegetarian rule) |
| `esther` | +254000100017 | Kosher visitor (a rare rule); hidden from search, personalisation off |
| `juma` | +254000100018 | Swahili first, fish allergy, low budget |
| `nyokabi` | +254000100019 | Vegetarian, big taste for new places |
| `tumaini` | +254000100020 | Under 18: must never be offered an 18+ venue |
| `dennis` | +254000100021 | Web guest: joins a Plan from a link, no app |
| `grace` | +254000100022 | Web guest who is vegan |
| `moses` | +254000100023 | Venue owner with a verified claim |
| `aisha` | +254000100024 | Bar manager with a verified claim |
| `peter` | +254000100025 | Venue host whose claim is still pending |
| `rehema` | +254000100026 | Staff: curator (verification queue) |
| `tom` | +254000100027 | Staff: moderator |
| `wairimu` | +254000100028 | Staff: ops (bookings desk, takedowns) |
| `jabari` | +254000100029 | Staff: founder role in the admin console (an invented person) |
| `sifa` | +254000100030 | Suspended account (fake-review pattern) for moderation tests |

| Crew | Members | Why |
| --- | --- | --- |
| `friday-crew` | amani, wanjiru, otieno, achieng, kevin, nyokabi | The main demo group; mixed diets and one peanut allergy. Otieno carries a fairness credit. |
| `campus-squad` | baraka, zawadi, tumaini, juma | Low budgets and one member under 18 |
| `parklands-table` | farah, priya, sanjay, halima | Halal, Hindu vegetarian, Jain and no pork in one group |
| `board-dinner` | kamau, njeri, lucas, esther, imani | High budgets; kosher, coeliac, shellfish, no alcohol; open voting |
| `karen-parents` | mwangi, achieng, imani, halima | Family outings with kids |
| `office-afterwork` | kevin, otieno, nyokabi, juma, wanjiru, farah, priya, baraka | A large group of eight from different areas |

| Plan | Status | Why |
| --- | --- | --- |
| `draft-friday-dinner` | draft | The organiser has not sent invites yet |
| `gathering-campus-munchies` | gathering | Answers coming in; one member under 18 |
| `voting-friday-tonight` | voting | The main demo Plan, with a web guest, a peanut allergy and an event Pitch |
| `locked-parklands-dinner` | locked | The winner meets halal, Hindu vegetarian, Jain and no-pork rules; the extension was used |
| `booking-office-drinks` | booking | Request sent 20 minutes ago; the venue has not answered |
| `booking-board-counter` | booking | The venue offered 8:45; the organiser has not tapped yet |
| `booked-karen-brunch` | booked | Confirmed after a deposit paid in the sandbox |
| `happened-friday-last-week` | happened | Square up, Takes and visits afterwards |
| `cancelled-campus-movie` | cancelled | Cancelled by the organiser |
| `expired-office-quiz` | expired | The deadline passed with no Pitches |
| `happened-board-replan` | happened | The first venue was full; the second said yes |
| `party-kevin-birthday` | party (gathering) | Private address, RSVPs from members and web guests, one RSVP not accepted |

## Layout

```
src/
  reference.ts   city, nine launch areas, four getaway areas, 10 categories, tags
  venues.ts      300 venues + 15 getaways and their supporting rows; sources
  events.ts      150 events, series and sources
  people.ts      30 people, profiles, sensitive rows, consents, staff, follows, 6 Crews
  plans.ts       12 Plans and everything under them: votes, results, bookings, Square up
  social.ts      claims, Takes, visits, saves
  whatsapp.ts    venue replies and the 40 scripted fake venues
  media.ts       posters, web pages and event submissions
  engine.ts      adapters to the Huddle engine shapes
  sql.ts         SQL writer (insert order, renames, dropped helper fields)
  world.ts       buildWorld()
  cli/           seed, assets, check-sql
assets/          committed posters and pages (rebuilt by pnpm assets)
test/            34 tests
```

## Status

29 Nov 2026, branch `cloud/tonightly-fixtures` (workstream B33, first part).

**Done.** Everything in the table above. `pnpm test` passes (34 tests: counts, coverage of every category, area, stage and reply class; referential integrity; one Love per member; Square up sums; approvals before every send; no real numbers, web addresses or well-known venue names; committed assets match the code; SQL shape). `pnpm check:sql` loads the seed into Postgres 16 cleanly, with foreign keys.

**Assumptions** (change them here if the founder or a later workstream decides otherwise):

1. **Fake phone range.** Kenya has no official fictional range, so we use +254 000…, which no operator is given. Tills are `00NNNN`.
2. **Column names.** B08 has not written migrations yet, so SQL columns follow `plan/02-data-model.md` as written. Where a word was vague we picked: `capacity_for_groups`, `tag_group` (`group` is a reserved word), `opted_in_at`, `table_name`, `deposit_asked_minor`. Columns that hold "a user or Tilly" (`pitches.pitched_by`, `plan_messages.author`) are split into `<col>_user_id` and `<col>_kind`. Renames live in one map in `src/sql.ts`.
3. **Phone in clear.** `users.phone` is encrypted in the real schema. The seed writes the fake number to `phone_plain_fixture`; the loader B08 writes should encrypt it. The salted hash uses a fixture salt.
4. **Getaways sit outside the 300.** The task says 300 venues across the nine areas and all 10 categories; Getaways are trips out of town, so they live in four destination areas on top (315 places in all).
5. **Area shapes are squares** around rough public centre points until B11 brings real polygons.
6. **Hours** are JSON by weekday: `{"mon": [["12:00","00:00"]], …, "special": []}`; an end before the start runs past midnight.
7. **Vote values** are stored as `love`, `in`, `maybe`, `pass` (decision 11 is still open; the schema works either way).
8. **Unknown allergen data** can still win a Plan, flagged (the open product question in `TRACKER.md`). Diet and age rules are never broken by a winner.
9. **Booking replies** are written for a request of 6 at 19:30. Swahili times follow the Swahili clock (saa moja jioni is 19:00).
10. **Posters carry fixed dates** in February 2027; they do not move with the anchor.
11. **Paths, not a workspace.** There is no workspace root yet (B01). `tests/` reaches this package by a path alias; after B07 it becomes `"@tonightly/fixtures": "workspace:*"`.
12. **Scripted fake venues are data here.** `plan/04` gives `tests/fake-venues/` to B29; this package supplies the 40 scripts and `tests/fakes/whatsapp.ts` plays them. B29 can wrap them in its gateway simulator.

**Next** (needs other work first):

- Point the seed at the real schema when B08 lands; drop the shadow schema in `check-sql` or keep it as a smoke test.
- Add a `seed:staging` script once B34 sets the staging database (the founder's demo runs on it).
- Add place photos (`place_photos`) once the brand has an illustration style for fixtures.
- Grow the eval sets (Tilly's suites, `plan/03`, section 6) from these fixtures when B28 sets the eval runner.
