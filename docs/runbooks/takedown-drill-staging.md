# Takedown drill on staging (run sheet)

One request must remove a place, an event and a photo from web, phone and the API within 24 hours. This walks that once on staging with made-up items. About 30 minutes of work, plus one look next day. A person runs it, on the server.

## You are here because

A launch gate or the monthly drill asks for it (plan/24 row PF18), and the staging deploy includes `20261222180000_pf18_01_takedown_drill.sql`.

## First two minutes

```bash
cd <the checkout staging runs from>
db() { docker exec -i supabase_db_tonightly psql -U postgres -d tonightly_staging -v ON_ERROR_STOP=1 "$@"; }
db -Atc "select count(*) from pg_proc where proname = 'photo_takedown'"                 # 1, else deploy first
db -Atc "select count(*) from staff_roles where role = 'founder'"                        # 1 or more
bash infra/jobs/takedown-drill.sh   # the automatic drill, on a throwaway database. It must pass.
```

The automatic drill is the proof for every store and for the next import (staging's real imports never contain the made-up venue). The steps below prove what people see.

## Do it

1. **Seed.** `db -At < scripts/takedown-drill-staging/seed.sql`. It prints three IDs. The names end "(demo)", so a tester who meets them sees they are made up. Keep them for every later step: `V="-v terrace=<id> -v cafe=<id> -v night=<id>"`. The files refuse a database whose name does not say staging, test or drill.
2. **Look, and keep copies.** `SITE` is the address people open now.
   - Web: open `$SITE/places/<Drill Terrace id>`, `$SITE/events/<Drill Night id>` and `$SITE/places/<Drill Cafe id>`.
   - Phone or browser, signed out: save Drill Terrace and Drill Night.
   - Phone, signed in with a made-up number: add a Take to Drill Cafe with a photo of an object (no people), and allow it on the place page.
3. **Take down.** Write the time. `db -At $V < scripts/takedown-drill-staging/takedown.sql`. The last row must say `removed`. If it stops, nothing was changed.
   - It is one request naming the venue, the event and both photos.
   - In the console (Takedowns) you can tick places and events, then Hide and Remove. It has no button for a photo: that step is `private.admin_takedown_item(founder, request, 'photo', id)`, after naming `item:photo:<id>` on the request.
4. **Check after 10 minutes.** Load each web page **twice**: the first load may be the last saved copy.

| Where | Good looks like |
| --- | --- |
| `$SITE/places/<Terrace id>`, `$SITE/events/<Night id>` | Not found |
| `$SITE/_api/places/<Terrace id>`, `$SITE/_api/events/<Night id>` | 404 |
| Search for "Drill" on web and phone | Drill Cafe only |
| `$SITE/places/<Cafe id>` | Still there, no photos |
| Phone or browser: open **Me**, signed out | The two saves are gone |
| The Take's own link and its author's list of Takes, if you added a Take to Drill Terrace: signed out | Not found, and not in the list. The author still sees it |
| `db -At $V < scripts/takedown-drill-staging/check.sql` | Terrace and Night `removed`; 0 cafe photos; 0 Take photos; each file `deleted` or `not_found` with a time (the job runs every 15 minutes); 0 overdue |

5. **Next day.** `$SITE/sitemap.xml` names neither removed page, and the pages are still not found. Run check.sql again.
6. **Clean up.** `db -At $V < scripts/takedown-drill-staging/cleanup.sql` removes Drill Cafe, so no made-up venue stays live. It must say `Drill Cafe (demo)|removed`.

## Check it worked

Every row above is true within 24 hours of step 3 (in practice, within an hour). Write it in "Walked once" and add one line to `STATUS.md`.

## Tell people

Any row not true: tell Nilay the same day, with the row and the address. It is a broken promise in `docs/legal/05-takedown-policy.md`.

## What this does not remove, on purpose

- The removed rows themselves (name, point, outside IDs), so an import cannot add them again.
- A person's own Take about a removed place or event. Only they see it: nobody else can open it, read its comments or find it on their list of Takes.
- The venue's name on events that are listed there already. They are other people's listings (Nilay, 22 Dec 2026: "Keep it on events"). Staff see the tag "venue taken down" on them. The console shows the upcoming ones on the request, so staff can tick them too. A new event found there later goes to a curator first.
- The takedown request, the audit log and the block lists. Database backups until they age out.
- Phones keep a night or plan already opened until it is next refreshed.

## Walked once

Not yet walked. Fill in the date, who, how long and the result.
