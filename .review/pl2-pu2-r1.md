Round: 1
Findings: 11
Blockers: 0
Majors: 5

Reviewed: `origin/claude/product-tonightly-fix-h1a29s` at `fbfb59bc` against `origin/main` at `0c828e98`. Independent review; the
reviewer did not write the branch. Report only, nothing fixed. The branch still merges into main with no conflict.
"Migration" below means `supabase/migrations/20261222100000_pu2_01_source_quality.sql`. Every trigger below was run on a local
database with made-up data, or through the real API code, unless it says "read only".

1. [major] Migration:243-261 (events) and :210-228 (places). **Turning a source back on undoes a person's decision to hide.**
   - How to trigger: pause source S. The switch hides its event and its place. A moderator now decides a report with "hide"
     (`admin_report_decide`); it is accepted. The founder turns S back on. Both listings go live again. On main the same steps leave
     both hidden, so this is new.
   - Same result when staff set the place live during the pause and then hide it (`admin_listing_status`).
   - Read only: discovery's own hide (`services/discovery/src/discovery/writer.py:810`) during a pause is lost the same way.
   - Also: staff cannot record a hide during the pause. `admin_listing_status` answers "the listing is already hidden". And while such
     a place is still in the list, `plan_kept_place` (:334) keeps showing it to plan members, which its own comment says it must not.
   - Round 2 of the earlier review had part of this as minor 5. It is still open, now covers events too, and the hand-over does not
     list it.
   - Smallest fix: when a person or a job other than the switch decides on a listing, delete its row from
     `source_switched_off_places` / `source_switched_off_events`. Do it in `admin_report_decide` and `admin_listing_status`, and let
     `admin_listing_status` accept "hidden" for a listing that only the switch hid. Add a test for each.

2. [major] Migration:297-324. **A listing can be put live while its only source is off.** The rule runs when a switch changes or an
   `event_sources` row changes. Nothing guards the listing itself, as B27's `places_b27_keep_vendor_off` does for vendor places.
   - Takedown: a takedown hides a place and an event, their source is then paused, and staff reject the takedown. Both go live. A
     signed-out visitor reads the place (1 row).
   - Split: merge place D into K, pause D's source, undo the merge. D is live and public with no live source. The event does the same.
   - Lost value: a place named by S (paused) and T (live) loses T's name value. It stays live and public on the paused source alone.
     Events have a trigger for this case; places have none.
   - For events, `events_read` and `event_is_live` still refuse. Reads that check only `listing_status` do not: the feeds (shown in
     finding 3) and, read only, the plan from a card, ticket alerts and the saved-place and favourite-place notifications. The hand-over admits this for staff only, not
     for takedowns and splits, and says nothing about places, where no second check exists.
   - Smallest fix: a `before update of listing_status` trigger on `places` and on `events`. When the new value is `live` and
     `place_source_off(id)` or `not event_source_live(id)` is true, keep the old status and add the row to the switched-off list. For
     the lost value, call the same check after a delete on `place_field_values`.

3. [major] Migration:297-318. **Two people switching two sources at once leaves an event in the wrong state.** Each change sees the
   other source as it was before.
   - Both pause: an event has sources A and B. One person pauses A while another pauses B. Both are off, the event stays `live` and
     nothing is recorded. Through the API: the event page is refused (404), but the public Explore feed `events_tonight` still lists
     it to a signed-out visitor. It stays so until the next switch.
   - One pauses, one resumes: B is off. One person turns B on while another pauses A. B is on, yet the event is hidden and stays hidden
     until the next switch.
   - Places came out right in both runs, because the field recompute locks their rows first.
   - Smallest fix: a `before update of paused, opted_out` trigger on `public.sources` that takes one
     `pg_advisory_xact_lock(hashtext('pu2_source_switch'))`, so switches run one after the other.
     Tried on a scratch database: both cases then came out right.

4. [major] Migration:334-358 with `apps/api/src/modules/plans/engine.ts:92` (`pitchGone`), `votes/routes.ts:40`. **Before a plan is
   decided, a switched-off place is shown to members but cannot be voted for or win.** The migration says an active pitch keeps the
   place before any winner, and the hand-over says the plan's own screens show it by design. The engine was not changed and still
   treats it as gone.
   - How to trigger: an open vote with place P (its source S) and place Q. Two members vote In on P. Pause S. The list still shows P
     with its name. A third member's vote on P gets 404 "No such place in this Plan". The organiser locks: Q wins with 1 In and 2
     Pass, over P with 2 In. Nobody is told why.
   - A plan with only P cannot lock: 409 "No place can win yet: everyone passed, or every place was ruled out."
   - A guest with the link sees "No longer listed" for P while members see its name, also once the plan is decided.
   - Smallest fix: pick one rule. Either `pitchGone` and the guest card also accept `private.place_open_to_plan(place, plan)`, so the
     place can still win; or `plan_kept_place` covers only the winning pitch and live bookings, so members see it is no longer listed.
     The second is smaller and matches how main treats a hidden place. Nilay may want to choose.

5. [major] Migration:304-306, :210-228. **A place stays hidden although a source that is on names it.** The migration promises it is
   "shown again when a source that names it is back on". That fails in these cases:
   - Vendor V and site S both name P. Pause V, pause S (P is hidden), turn V back on. P stays hidden, because the trigger returns
     early for a vendor source. This is minor 4 of the earlier round 2; still open and not in the hand-over.
   - P is hidden by the switch, then a live source starts to name it (a normal weekly load of another dataset). P stays hidden until
     some source is switched on. Events handle this case.
   - Staff merge a live place K into P while P is switched off. K is hidden by the merge and P stays hidden, so the venue is gone.
   - An open source and one of our own scrapers (`own`) both name P. Pause the open one, then the own one, turn the open one back on.
     P stays hidden: B27's list has it, and only B27's switch reads that list. Main has this one already.
   - Smallest fix: run the "show again" step for every type of source, call `private.b27_show_again()` next to `pu2_show_again()`,
     and check the one place again after an insert on `place_field_values`.

6. [minor] Migration:243-261. A takedown on a switched-off listing: pause, takedown "hide", turn the source on (rightly held), then
   reject the takedown. The place and the event stay hidden with their source on. They come back only at the next switch-on (places)
   or switch or source-row change (events). Fix: call `pu2_sync_event` and `pu2_show_again` when a takedown is rejected or corrected.

7. [minor] Migration:210-228, :243-248. Pause, merge the hidden listing away, resume, then undo the merge. The split listing stays
   hidden for good, although its source is on: the merge remembered "hidden" and the switched-off row was deleted. A new pause and
   resume does not help. Staff can set it live by hand. Fix: in `admin_merge_undo`, treat a listing the switch hid as `live` and let
   the rule of finding 2 decide.

8. [minor] `apps/api/src/modules/pitches/routes.ts:83` with Migration:185. A plan that chose an event loses it when the event's source
   is paused: the member's pitch list has no name or time for it and the event page gives 404. Places have a "kept" rule, events have
   none, and the hand-over does not say so. Fix: list it as a known limit and ask Nilay, or give events the same rule.

9. [minor] `apps/api/src/modules/linkouts/index.ts:72-83`. `/out/place/<id>/directions` reads as a signed-out visitor, so for a member
   whose plan kept the place it gives 404. Fix: list it as a known limit, or build the link from the place page's own location.

10. [minor] `apps/web/app/(consumer)/cards/event/[eventId]/route.tsx:6`, `cards/place/[placeId]/route.tsx:8`, `sitemap.ts:12` (read
    only; code from main). The API refuses a switched-off listing at once, but web pages are kept for 5 to 10 minutes, share pictures
    for up to an hour and the sitemap for a day. The admin page says "Pause (its data stops showing)" and the hand-over's path table
    leaves out search-engine pages. Fix: say so on the page or in the README.

11. [minor] Migration:16 says "no table is written here". The file now adds two tables and three triggers, and changes the listing
    status of places and events. This is minor 7 of the earlier round 2. Fix: correct the header.

Tests: pass

- `apps/admin` unit: `Test Files 10 passed (10)`, `Tests 123 passed (123)`
- `apps/admin` database (`sourcequality`, `quality`, `rights`): `Test Files 3 passed (3)`, `Tests 107 passed (107)`
- `apps/api` contract (`source-switch-paths`, `places-switched-off-search`, `plans-repick-asks`): `Test Files 3 passed (3)`,
  `Tests 35 passed (35)`
- `apps/api` Ask (`event-source-switch`, `ask`): `Test Files 2 passed (2)`, `Tests 39 passed (39)`
- `supabase test db`, 8 files (001, 005, 010, b27, ps202, ps2011, ps2013 drill, ps209): `Files=8, Tests=2415`, `Result: PASS`
- `apps/admin` typecheck, and eslint on the changed admin files: clean
- No test in the branch covers findings 1 to 5. That is why the suites pass.

What was tried and held:

- Read paths for a paused source's event, in the normal case (one person, no takedown or merge): Tilly's four reads, the Explore feed,
  the public list and event page, a plan from its card, ticket alerts, search, the map, guest cards and link-outs all leave it out.
  Tested, or read in the code, path by path. Search-engine pages read through the same API (finding 10 is only the delay).
- An event with two sources, one paused: stays. Both paused: hidden. One back on: shown.
- A takedown that removes a listing during a pause: it stays removed when the source comes back on.
- A listing a person hid before the pause: it stays hidden.
- A purge of one of two sources: the place follows the source that is left.
- Migration on a database with a source already paused: its only-source event and place are hidden, a two-source event and place stay,
  one with no source stays, one staff hid stays hidden and is not recorded. Turning the source on brings back only the event and place the switch hid.
- Migration stopped part way with no transaction, then run in full, then run again: no error, same result each time. Three triggers,
  no doubles.
- Rights: a signed-out visitor and a signed-in ordinary user get "permission denied" on every new function that changes data, on both
  new tables and on `place_open_to_plan`. A signed-out visitor is refused the per-source views; an ordinary signed-in user gets 0
  rows. The yes/no helpers `event_source_live` and `plan_kept_place` can be called by both roles, because the read policies need them.
  They sit in the `private` schema, which the public API does not expose. The page itself redirects anyone who is not staff and gives
  "not found" to a staff role without the Data quality screen (read only; not opened in a browser).

Not run: the full suites, `b08-suite.sh`, Python service tests, browser tests.

For the landing: in a database built from our migrations, several sources are already paused (`fsq`, `wikidata`, `google_maps_web`, `venue_site`,
`eventbrite:nairobi`). The backfill hides at once every place and event that only they gave. Count them on staging first.

Verdict: fix needed
