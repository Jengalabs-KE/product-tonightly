# Demo plans and the "View as" page (staging only)

A reviewer on staging can see every plan stage as the organiser, as a friend, or as a guest. Everyone in these plans is made up.

Two parts:

- **The demo plans script** (`apps/api/scripts/demo-plans.mjs`) makes one demo plan per stage, through the real staging API.
- **The "View as" page** (`/view-as`) on the staging site switches the browser between the demo people and opens each plan.

**A person runs the script, never an agent.** It writes to the staging database. Agents never run anything against staging.

## Who is in the demo plans

| Role | First name | Phone (reserved fake range) |
| --- | --- | --- |
| Organiser | Plano (demo) | +254 000 150 001 |
| Friend | Voti (demo) | +254 000 150 002 |
| Friend | Swipo (demo) | +254 000 150 003 |

The names are invented. The numbers are in the fake range `+254 000 15N NNN`, which no real phone uses. No real person's data is used.

**Everyone can see they are made up.** The database marks these accounts as demo people and keeps "(demo)" at the end of their names, so it shows wherever the name does: plans, search, Takes, messages. It takes "(demo)" off anyone else's name. A made-up venue is labelled the same way.

**Testers are kept apart.** An account that signs in with an invite code is marked as a tester for as long as the account exists. A tester can never become a demo person, or the other way round. The script stops, with nothing changed, if a demo number belongs to a tester or to staff.

## What the script makes

One plan per stage, titled by its stage, for example "Demo: voting":

| Stage | How it gets there |
| --- | --- |
| gathering | A new plan with no places yet. |
| voting | A new plan offering three places (Simple mode). |
| locked | Everyone picks the first place; the organiser locks it. |
| booking | Locked, then the organiser records a table they asked for by phone (no answer yet). |
| booked | Locked, then the organiser records a table the place said yes to. |
| happened | Locked, the night moved three hours into the past (SQL), then the organiser taps "We're here". |
| cancelled | The organiser calls the plan off. |
| expired | Locked, the night moved three days into the past (SQL), then marked expired as the 48-hour timer would. |
| draft | **Not made.** The API never creates a draft plan; a new plan starts at gathering, so no one can see a draft. |

**booking and booked are skipped for now.** Today's API does not serve the self-booking routes (`bookings/self` is not yet mounted in `buildApp`). The script checks, says so, and makes the other stages. Once those routes are mounted, the next run makes these two as well.

SQL is used only to move time for "happened" and "expired", and only on the demo plans' own rows.

## Before you run it

1. Staging is up: `bash infra/staging/deploy.sh status`.
2. Tester codes are off (`TESTER_CODES` empty). With them on, the script and the "View as" page cannot sign the demo people in.
3. Seeded sign-in is on: `STAGING_SEED_SIGNIN=on` in `infra/staging/.env.staging` (see `docs/ops/STAGING.md`).
4. Staging has at least **three live places**. The script never adds places. With fewer, it stops and changes nothing.
5. Node 20 or later on the server. The script needs nothing installed.

## Run it

On the server, from the repository folder that staging was deployed from:

```bash
node apps/api/scripts/demo-plans.mjs --api http://127.0.0.1:5188/_api --db tonightly_staging
```

- `--api`: the staging API, through the front door (`/_api`).
- `--db`: the staging database. The script refuses `postgres` and any name without "staging" or "test" in it. It also stops if the plans the API made are not in this database.
- `--container`: optional. The Supabase database container, `supabase_db_tonightly` by default.

It prints one line per stage, with the guest link. It never prints tokens.

**Run it again any time,** for example after each deploy. A demo plan still at its stage is kept, so there are no duplicates. A plan that has moved on (for example, voting closed by its deadline) is left alone, and a fresh one is made for that stage. So is a plan that anyone else, such as a tester, has joined, with an account or as a guest by its link: it is not reused, and not shown on "View as".

## Clear the demo data (the demo reset)

```bash
node apps/api/scripts/demo-reset.mjs --db tonightly_staging            # what it would do
node apps/api/scripts/demo-reset.mjs --db tonightly_staging --apply    # do it
```

It removes the demo people and the plans they made. It works with tester codes on or off. Before and after each removal it compares every row that belongs to anyone else. If one would change, that removal is undone and listed as "kept", with the tables. So a demo plan a tester joined, or a demo person a tester follows, stays, with its label.

- It works from the demo mark, never from names or titles. A tester's plan called "Demo: voting" is safe.
- It compares everyone's rows once for each plan and person, so it can take a few minutes on a large database.
- A guest who joined a demo plan by its link, with a first name and no account, counts as someone else. The plan stays, with everything they saved and the demo people in it.
- We can't tell a tester's guest from a reviewer's. So a plan you joined through "Open as guest" also stays, and leaves "View as". Run the demo plans script for a fresh one. To let the reset clear the old one, remove the guest first, as the organiser.
- With tester codes on, the demo plans can't be made again: the demo people can't sign in.
- Demo collections have their own clean-up: `infra/staging/seed-demo-collections.sh --undo --apply`.

The local seed scripts (console, phone preview, notifications, guest page, fixtures) refuse any database that holds a tester.

## Open the "View as" page

1. Open the staging site (from the Mac: `ssh -N -L 5188:127.0.0.1:5188 jenga-cloud`, then `http://127.0.0.1:5188`).
2. Go to `/view-as`, for example `http://127.0.0.1:5188/view-as`.
3. Use the buttons:
   - **Organiser** or **Friend**: signs this browser out, then in as that demo person.
   - **Open as organiser** or **Open as friend**: the same, then opens that plan.
   - **Open as guest**: signs out, forgets this browser's guest pass for that link, and opens `/p/<link>` as a brand-new guest. If you then join, the plan counts as shared: it leaves this page until the script makes a fresh one. A plan that has ended shows what a real guest sees for an ended plan.
4. A small "Viewing as: <role> · switch" line appears at the top of the site while you are a demo person. Signing out the normal way, or signing in as someone else, removes it.

The page and everything under `/view-as` answer "not found" anywhere but staging (`TONIGHTLY_ENV=staging`). The check runs on the server for each request.

## If something goes wrong

| What you see | What to do |
| --- | --- |
| "the demo plans need at least 3" | Load places on staging first (`docs/ops/STAGING.md`, places). |
| "--db ... is refused" | Use `--db tonightly_staging`. |
| "is not the API's database" | `--db` names a different database from the one the API uses. Check `DATABASE_URL` in `.env.staging`. |
| A sign-in error or "rate limited" | Seeded sign-in is off, or too many sign-ins from one address. Wait an hour, or check `STAGING_SEED_SIGNIN`. |
| `/view-as` says no demo plans | Run the script. |
