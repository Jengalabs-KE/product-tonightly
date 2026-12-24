# The 12 made-up venues for the friends' test

With invite codes on (`TESTER-CODES.md`), only a made-up venue can be booked. This command puts 12 of them on the site, and takes them away again.

**A person runs it, never an agent.**

| Area | Venue | What it answers when Tilly asks for a table |
| --- | --- | --- |
| Westlands | Vumbelo Kitchen (demo) | Yes |
| Westlands | Quorrin Rooftop (demo) | Yes |
| Westlands | Zibanto Grill (demo) | Full then, offers 90 minutes later |
| Kilimani | Pelloway Table (demo) | Yes |
| Kilimani | Marrowick Bar (demo) | Yes |
| Kilimani | Tovelle Cafe (demo) | Fully booked |
| Karen | Jumbrik Choma Yard (demo) | Yes |
| Karen | Orrisway Lounge (demo) | Asks for the name, then yes |
| Karen | Fennoke House (demo) | Yes |
| CBD | Dovetta Terrace (demo) | Yes |
| CBD | Luvanto Eatery (demo) | Unclear, then yes when asked again |
| CBD | Kipwelli Taproom (demo) | Never answers |

The names are invented. None has a number, WhatsApp, site, page or picture, so nothing can be sent to one. The answers are written by the program.

## Name the database

The command has no default. It needs `DATABASE_URL`, and `MADE_UP_VENUES_TARGET`, which is you naming the same database, as `<where>/<database>`:

| The database is | `<where>` | Also needed |
| --- | --- | --- |
| On the computer you run it on | `local` | |
| A hosted Supabase project | the project reference | `TONIGHTLY_ENV=staging` |
| Anywhere else (the test site's containers) | the host name in `DATABASE_URL` | `TONIGHTLY_ENV=staging` (the test site's containers have it) |

If the name doesn't match, or `TONIGHTLY_ENV` is `production`, it stops and changes nothing.

## On the test site

From the repository folder on the server, after deploying a version that has this command. Read `<host>` and `<database>` from the `DATABASE_URL` line of the settings file, and don't paste that line anywhere.

```bash
dc() { docker compose --env-file infra/staging/.env.staging -f infra/staging/compose.yaml --project-directory infra/staging "$@"; }
dc exec -e MADE_UP_VENUES_TARGET='<host>/<database>' api node apps/api/dist/made-up-venues.js load
dc exec -e MADE_UP_VENUES_TARGET='<host>/<database>' api node apps/api/dist/made-up-venues.js remove
```

## On your own computer

```bash
pnpm --filter "@tonightly/api..." build
DATABASE_URL='<your local database URL>' MADE_UP_VENUES_TARGET='local/<database>' node apps/api/dist/made-up-venues.js load
DATABASE_URL='<your local database URL>' MADE_UP_VENUES_TARGET='local/<database>' node apps/api/dist/made-up-venues.js remove
```

A tunnel or port forward to another machine looks like `local`. Don't run it through one.

## What it does

**Load** adds the ones that are missing. Running it again adds nothing. It picks each spot so that no other place in the database is within 30 metres, and checks that again on every run: if a real place has been imported onto a spot, the made-up one moves. It stops, adding none, if another place already carries one of the names.

**Remove** touches only these 12.

- A venue nothing points at is deleted.
- A venue someone's plan, booking, save, Take or report points at is kept, hidden from lists and search, and off the booking list. Loading again brings it back.
- Plans, votes, saves and Takes stay.

What happens to bookings on them:

| The booking | After remove |
| --- | --- |
| Confirmed table | Stays as it is. The booking and the plan's summary still show the name with "(demo)"; the plan's headline no longer names it |
| Request to Tilly not yet confirmed, unanswered or failed ones included | Withdrawn. No scripted answer arrives after |
| Table the organiser asked for themselves, no answer recorded | Withdrawn. The plan goes back to "decided" |
| Open request to our desk | Dropped |
| Declined, cancelled or over | Not touched |
