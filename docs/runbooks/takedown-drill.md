# Takedown drill

We promise to act on a takedown within 24 hours (`docs/legal/05-takedown-policy.md`). This drill proves it. It files a notice in admin's tables, acts on it the way the console does, and checks that the item is gone from every copy and cannot come back. It is plan/19 row 2.13 (T5).

## You are here because

- It is time for the monthly drill, or a launch gate asks for it.
- You changed how data is loaded, merged, cached or removed (a new source, a new cache, a new table that copies listing text).
- A takedown was missed and you want to know where the copy lived.

## First two minutes

1. Make a copy of the database on your own machine. Never run the drill against live or staging. The script refuses any address that is not this machine, and any database name that does not look like a test copy. It also refuses a URL with a query string other than `sslmode` or `connect_timeout` (so `?host=`, `?hostaddr=` and `?service=` are refused), and it refuses to run while `PGHOST`, `PGHOSTADDR`, `PGSERVICE` or `PGSERVICEFILE` is set. The same checks cover `WAREHOUSE_DATABASE_URL`. Do not run the drill through an SSH tunnel that ends on localhost: the script reads the address, not where it leads. `bash tests/takedown-drill-target.sh` checks these refusals.
2. Pick one:
   - **Local Supabase:** `supabase start`, then `supabase db reset`. The copy is at port 54322.
   - **A restored copy:** restore a backup into a local database whose name has `drill`, `test`, `copy` or `scratch` in it (see [restore.md](restore.md) for the restore commands). The pgTAP extension must be on (`create extension if not exists pgtap;`).
3. For the warehouse step, build the warehouse's own test database: `services/warehouse/bin/test.sh` (it makes `tonightly_b32` with made-up fixture data).

## Run it

```bash
# database only
scripts/takedown-drill.sh postgresql://postgres:postgres@127.0.0.1:54322/postgres

# with the warehouse step
WAREHOUSE_DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:54322/tonightly_b32 \
  scripts/takedown-drill.sh postgresql://postgres:postgres@127.0.0.1:54322/postgres
```

The drill runs inside one transaction and rolls back, so the copy is left as it was. The warehouse step does change `tonightly_b32`; rebuild it before other warehouse tests.

You can also run only the database part: `supabase test db` runs `supabase/tests/ps2013_takedown_drill_test.sql` with the other tests.

## What it checks

The drill uses made-up places, reviews, a Take, events and social counts. Some are shared between sources, so it can show that what nobody asked for stays.

| Notice | How staff act (as in the console) | What must be true after |
| --- | --- | --- |
| A venue asks for its place to be removed | `admin_takedown_targets`, then `admin_takedown_act` hide, then remove | Every copy in the table below is gone, including candidates, open queue items and venue_change discovery items (not `venue_changes.evidence`, see Known gaps). Places that share its sources keep their values. |
| A reviewer asks for one review excerpt to go | The curator names it (`admin_takedown_targets` with `item:excerpt:<id>`), then `admin_takedown_item` with `excerpt` | The text is gone from that place, from every source. The same words on another place stay. A notice naming two excerpts stays open after the first and closes after the second. A notice naming a listing and an excerpt stays open (`hidden`) after remove, and closes when the excerpt is done. |
| Someone asks for one Take to go (for example, it names them) | `admin_takedown_item` with `take` | Text, tags, scores, photos and old versions are gone. The Take cannot be shown again. The same text cannot be posted on that place again. |
| An organiser asks for one event to go | `admin_takedown_targets`, then `admin_takedown_act` remove | The event, its sightings, its discovery record and history, its search document and its social counts are gone. |
| A venue asks for its social counts to go | `admin_takedown_item` with `buzz_place` | Counts, label and trending row are gone. The place itself stays live. |
| A vendor's legal notice covers all its data | `admin_source_purge` (founder only) | No row from the source is left. Other sources' values stay. The request closes itself. |

Then it loads every item again, through every door a loader uses. Nothing comes back.

It also runs the older purge drill, `supabase/tests/005_purge_drill_test.sql`.

## The pass line

- **Everything except the warehouse: under 1 hour** from the first request to the last database check. Today this takes seconds.
- **End to end, with the warehouse run: under 24 hours.** The warehouse applies removals at its next nightly run.
- The script prints `PASS` or `FAIL`, the time from request to last database check, and the warehouse time.
- Checks marked "expected failure" do not fail the drill. They wait for ps209's schema change S11 (see "Known gaps").

## The drill with the real importers (every store)

`bash infra/jobs/takedown-drill.sh` builds a throwaway database and runs `infra/jobs/drill/`. `test_takedown_everywhere.py` seeds a venue, an event and three photos into every store, sends one request, runs every importer again (also under new outside IDs), then reads every text column of the database. Anything left that is not on its `KEPT` list fails. A new table or cache needs no change there to be searched; seed a row in it so that it is tested. For staging, see [takedown-drill-staging.md](takedown-drill-staging.md).

## Every copy, and how long it may take

| Where a copy lives | What clears it | Within |
| --- | --- | --- |
| The `places` row's columns and `place_field_values` | Removal (`admin_remove_listing`) or purge (`purge_source`), then the winning values are worked out again | At once |
| Old versions: `places_history`, `events_history`, `deals_history`, `takes_history` | Removal, purge, `take_takedown` | At once |
| Raw facts and outside IDs: `place_sources`, `place_external_ids` | Removal deletes raw facts; purge deletes both. A removed place keeps its outside IDs on purpose, so a later load finds it and leaves it alone | At once |
| Ratings, review excerpts, photo links | Removal, purge, `vendor_excerpt_takedown` (one excerpt, every source, blocked by hash) | At once |
| Deals at the place | Removal (gap G4, fixed) and purge. A deal staff typed in stays, marked `removed` | At once |
| Menus and their old versions, tags, kind words | Removal (pf18) | At once |
| Good-for evidence, video, article and Reddit counts, editor picks | Removal (the older rules, and pf18 stops a later loader refilling evidence, video, Reddit and event article links) | At once |
| An event's sessions, a series made only from it, open review notes about its sightings | Removal (pf18) | At once |
| One photo: a venue upload, a linked photo or a photo on a Take | `admin_takedown_item` with `photo` (pf18). The same link cannot be added again | At once; the file within 15 minutes |
| The place page's copy of a Take photo | Removal of the place (pf18). The author keeps their Take | At once; the file within 15 minutes |
| Text of public submissions about the listing | Removal (pf18). The sealed contact and consent record stay | At once |
| Discovery's cached pages and extractions of the listing's sources | Removal (pf18). The next read of the page leaves out what is taken down | At once |
| The same venue or event found again under a new ID | A clear match (for a place: the same full name within 50 m): the discovery writer refuses it and empties its copy (pf18). An unsure one (a partly alike name, another start, no map point, or an open listing it could be instead) is not published: a curator sees it with the note "may be a removed listing" | The same run |
| A find that looks like a place that is hidden, but not by a takedown (staff switched it off, or it was merged into another) | Not published: a curator sees it with the note "may be a place that is hidden: check before publishing". The note does not say who hid it or why: open the place to see | The same run |
| A find that already waits with a curator when its listing is removed | The same name (and time or place): the question is closed as rejected and its candidate deleted by the removal. The find's own copy is emptied by the next run, which also closes the ones spelled another way or adds the warning | At once; the rest on the next run |
| A question from a person's submission, Tilly's finder or an importer about a listing with the same name (and night, for an event) | It stays open with the note "may be a removed listing: check before publishing", asked before or after. The note is also added when the listing joins a request later, or was hidden before the request came (pxdrill). The curator decides (pf18). A place submission that was already matched to the place is closed with it, as before | At once |
| A start that is not written year first ("05/03/2027") in a person's message or a pasted page | It is never read as a date. The question has no start and carries the note "start as written: 05/03/2027. Check the day and the month". The console refuses such a start too and asks for the year first (pxdrill) | At once |
| An event that is already listed at a removed venue, or one hidden by an open request | The event stays as it is, with the venue's name (Nilay, 22 Dec 2026: "Keep it on events"). Its link to the place stays, so search, feeds, ticket alerts and video counts still leave it out (until the nightly job takes the link off: see "Known gaps"). Staff see the tag "venue taken down" on it, and can list only those under Events (pxdrill). If the request is rejected, the tag goes | At once |
| The tag (`event_venue_tags`) | Holds the two IDs and no text. It goes when the event is hidden or removed, also by a purge | At once |
| A new event found at a removed venue | Not published: a curator sees it with the note "the venue may be a removed listing" | The same run |
| Other people's view of a Take about a removed place or event | Hidden everywhere by the API; the author keeps it | At once |
| Leftovers of listings removed before pf18 | The migration clears them once (`private.pf18_clear_removed()`, safe to run again) | At the deploy |
| Saves kept on a phone or browser without an account | Dropped when Me is next opened (pf18) | Next open |
| Plans kept on a phone or browser without an account: the name and the pick of a place, event or thing to do | Both are taken off the plan when Me or Plans is next opened with a connection (pxdrill). The plan and the title the person typed stay | Next open |
| `candidates`, `verification_queue`, `page_cache` | Purge; removal of the place or event also deletes the candidates matched to it and closes their open queue items (gap G9, fixed) | At once |
| `venue_changes` (its `evidence`) | Purge only. **Not cleared by a removal**: the table is append-only and a door is Nilay's open question (see "Known gaps") | Purge: at once. Removal: not cleared |
| Discovery items of kind `venue_change` | Purge; removal of the place (gap G9, fixed) | At once |
| Events, `event_sources` | Removal and purge | At once |
| The discovery store: `discovery_items`, `discovery_item_sources`, `discovery_history` | Purge; removal (gap G3, fixed). A proof row goes to `discovery_takedowns` | At once |
| Things to do | Removal of the venue, purge | At once |
| "Good for" evidence | Removal, purge, a Take no longer live | At once |
| Search documents (`ranking.place_docs`, `ranking.event_docs`) and their vectors | Removal (gap G1, fixed); purge refreshes them | At once |
| Embeddings on `places` and `events` | Removal and purge | At once |
| Tilly's cache of answers (`answer_cache`) | Removal and purge | At once |
| Feeds | Read live documents and listings; nothing is stored per item | At once |
| Social counts (`ranking.buzz_observations`) | Removal (gap G2, fixed), `buzz_item_takedown` (gap G6, fixed), purge | At once |
| Buzz labels (`ranking.buzz`) and trending rows (`ranking.trending_lists`, `ranking.trending_entries`) | Removal and `buzz_item_takedown`: at once. **Purge or pause of a whole source: not yet** (ps209's S11); until then the next hourly run | At once after S11; within 1 hour today |
| Takes (text, photos) | `take_takedown` (gap G5, fixed) | At once |
| Other people's Takes about a removed or held place or event | Hidden by the API and by the database's own read rules (`private.take_listed`). The author and moderators still read them | At once |
| The warehouse lake | Tombstones written by removal and purge; the nightly run applies them to every file, then marks them done | Next nightly run (under 24 hours) |
| Warehouse marts (`public.mart_*`) | Rebuilt from the cleaned lake at the same run | Next nightly run |
| API and web response caches | Place pins (`apps/web/app/api/places/route.ts`), Take photos and share cards send `max-age=300` (5 minutes) | 5 minutes (limit: 1 hour) |
| Web pages built in advance | Listing pages rebuild after 10 minutes, share cards after 1 hour, the sitemap after 6 hours. The first visit after that may still get the old copy | Under 24 hours |
| Tilly's finder cache (`services/agents`) | Ages out | 12 hours |
| Phones' offline copy (a night or plan already opened) | The app refreshes it when it is next opened (plan/20 section 6.5) | Next open. The automatic drills do not check phones |
| Database backups | They hold removed rows until they age out (see below) | The backup retention |
| Records: `takedown_requests`, `purge_runs`, the audit log, block tables | Kept 7 years to show we acted. They hold keys, counts and hashes, never the removed content | Not cleared, by design |

## Backups and restore

- **Retention.** Staging keeps the newest 7 nightly dumps (`infra/monitoring/nightly-backup.sh`, `KEEP_BACKUPS=7`) and every pre-deploy dump (never pruned). Production backup retention: not recorded.
- **A backup still holds what we removed after it was taken.** So a restore brings removed data back.
- **Before you restore**, save the list of takedowns closed since the backup's time, from the database you are about to replace (the restored one will not know about them):

```sql
-- requests closed after the backup time, and the purges they ran
select id, scope, targets, state, hidden_at from public.takedown_requests
 where state in ('removed', 'corrected') and hidden_at >= '<backup time>';
select source_id, takedown_request_id, finished_at from public.purge_runs where started_at >= '<backup time>';
select action, target_table, target_id, created_at from public.audit_log
 where (action like 'admin.takedown.%' or action in ('purge_source', 'take_takedown', 'buzz_item_takedown', 'admin.source.purge'))
   and created_at >= '<backup time>';
```

- **After the restore, re-run every one of them** before the database takes traffic: `admin_source_purge` for each purged source, `admin_takedown_act` remove for each removed listing, `admin_takedown_item` for each excerpt, Take or social-count takedown (name the item on the request first). Then run this drill on a copy of the restored database.

## Check it worked

The script's last line is `PASS`. Write the date, who ran it, the two times it printed and the result in "Walked once" below, and add one line to `STATUS.md`.

## Tell people

- A `FAIL`: tell Nilay the same day, with the failed lines. A missed copy is a broken promise in the takedown policy.
- A `PASS`: one line in `STATUS.md` is enough.

## Known gaps

- **Purge and pause do not clear buzz labels and trending rows yet.** ps209 builds schema change S11. The drill marks these three checks as expected failures. When S11 is merged, the checks pass and pgTAP reports them as "unexpectedly passing": then delete the `select todo(...)` line in `supabase/tests/ps2013_takedown_drill_test.sql`.
- **Nilay's own data (`own` sources) is not in the drill yet.** After ps209 is merged, add an `own` source to the drill: one place, one excerpt, one event and one trend count, taken down with `private.own_item_takedown`, then check that `own_import_blocks` stops a re-import and that the inbox folder is empty.
- **One notice can name several items.** Name each item on the request first, as a text target `item:<kind>:<id>` (kind is `excerpt`, `take`, `photo`, `buzz_place` or `buzz_event`), using `admin_takedown_targets`. Then call `admin_takedown_item` once per item. Each item acted on is recorded as `done:<kind>:<id>`. A notice can also name a listing: pressing **remove** (`admin_takedown_act`) takes the listing down, but while a named `item:` is left the request stays open as `hidden` (with `hidden_at` set), and the answer says `items_left`. Remove on a request with no item left closes it as `removed`, as before. The request stays open, with its 24-hour alert, until none is left, and then it closes. An item the request does not name is refused. `p_close` is for staff only: `true` closes the request anyway, `false` never closes it.
- **Open question for Nilay: `venue_changes.evidence`.** A removal clears the place's matched candidates, closes its open queue items and empties its `venue_change` discovery items. It does not clear `venue_changes.evidence`: that table is append-only by rule, and a narrow door for its evidence is Nilay's decision. The change would be: in `private.venue_changes_guard`, let an `update` that sets `evidence` to `'{}'` pass while the place's `listing_status` is `removed` (and set the `tonightly.removing_listing` flag in `ps2013_on_listing_removed`). Until then the evidence stays for staff only, and a whole-source purge is what deletes it.
- **A tunnel on localhost passes the script's check.** The check only reads the address. If port 54322 or a name with `test` on localhost is really an SSH tunnel to another machine, the script cannot tell. Do not open a tunnel on those ports while you run the drill.
- **Phones** are checked by hand: see [takedown-drill-staging.md](takedown-drill-staging.md).
- **The console has no button for an item** (excerpt, Take, photo, social counts). A person runs `private.admin_takedown_item` on the server.
- **A removed photo sent again as a new file** (the same picture, uploaded again) is not recognised. Only the same link is blocked.
- **An event at a removed venue** is its own listing and keeps the venue's name. The console lists the upcoming ones on the request: tick them to take them down too. People do not see the tag yet: only staff do. An event with no place link and no map point gets no tag when an open place has the same name. When the nightly job runs, it takes the link to the closed place off an event it made, and that event is then found in search again (as before pxdrill). The tag stays on it.
- **A kept plan about an event** keeps the event's title as it was saved. If the title named the venue, it stays until the person removes the plan or the event itself is taken down.
- **A kept plan about a place that is only hidden for a while** (an open request that is later rejected) loses the place for good, like a kept save.
- **A page read by a model** (`discovery_extractions`) may be read again after its text changes, and that reading can name a removed event again. It is staff only, and it is never listed.
- **A photo link that ends in an image type** is blocked whatever its query, so a site that serves different pictures from one such path loses all of them.
- pf18: the warning on other questions needs the same name (case, accents, spaces and punctuation do not matter). Another spelling has no warning. An event at a removed venue sent by a person has none either.
- pf18: the warning stays on a question when the listing is shown again after a rejected request. It is a prompt to check, not a block.
- pf18: discovery keeps the list of event links it read on a listing page. A link can spell the title of a removed event. Staff only. The list is written again at each read.
- pf18: a new event at a removed venue goes to a curator only when the venue's name is spelled nearly the same. "Zebra Terrace Lounge, Westlands Rd" is published at once and shows that name. The tag needs the same name too.
- pf18: the one-time pass in migration `20261222180000` compares every cached page with every removed name. 40 removed listings and 8,000 pages took 4 seconds; 3,000 removed took over 2 minutes. Count the removed listings before the deploy: `select (select count(*) from places where listing_status = 'removed') + (select count(*) from events where listing_status = 'removed')`.

## Walked once

Not yet walked. Fill in the date, who, how long and the result.
