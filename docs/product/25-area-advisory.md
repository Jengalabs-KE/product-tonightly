# 25. Area advisories

Plan/17 T30, plan/19 P2 and P3 3.10. A "Must" for the sprint. Built in ps30.

## Why

Some days an area is not safe or not open to get to. The June 2025 CBD closures in Nairobi are the case in mind: on a protest day, roads close and people are told to stay away. Without a rule, Tilly could still suggest a dinner in the CBD that evening.

An area advisory lets staff say "on these days, warn people about this area" or "on these days, leave this area out". Nobody is then sent into it unaware.

## What a person sees

- **Hide.** On those days, the area's places and events are left out of every suggestion: search, the feeds, the events list, Tilly's answers, Tilly's picks for a plan and "Let Tilly pick".
- **Warn.** On those days, the area's places and events stay, and each one carries the staff message.
- **Asking by name for a hidden area.** Tilly says why it has nothing there, quotes the staff message, and offers up to three other areas of the same city that are not hidden. Example: "I'm leaving CBD out that day. Protest march expected: roads in the CBD are closed all day. Try Westlands, Kilimani or Upper Hill instead."
- **The message** is written by staff, 10 to 200 characters, and shown exactly as written. No model ever writes or rewrites it.

## What never changes

An advisory never removes or changes anything that already exists:

- a plan, a pitch, a vote, a booking, a ticket or a bill split;
- a place or an event (its listing stays live);
- a place's or an event's own page, which still opens.

It only changes what is suggested from now on. A plan already set in a hidden area keeps its place; the Today screen (below) is where the warning will show for it.

## Who may raise or lift one

- **Ops and the founder** only. Curators, moderators and members cannot.
- They do it on the admin console, screen "Area advisories" (`/advisories`): it lists what is on today and what is coming, has a form to raise one, and a "Lift" button with a required reason on each.
- Every raise and every lift writes one audit row (`admin.advisory.raise`, `admin.advisory.lift`) naming the staff member and their role, in the same transaction as the change.
- No app role can write the table directly. The console calls two database functions through the service key, and the database checks the role again.

## Warn or hide: which to choose

- Choose **hide** when going there is unsafe or blocked: protests with road closures, a security operation, a flood.
- Choose **warn** when people can still go but should know: a march nearby, heavy traffic, a big event closing some roads.
- If an area has both on the same day, **hide wins**.

## Dates

- The day that counts is **the day of the outing**, in **Nairobi time (Africa/Nairobi)**:
  - for a plan, its agreed time, else its suggested time;
  - for an ask, the time the ask is about; else now. A window of several days ("this weekend", "next week", "this month") is checked on **every Nairobi day it covers**: hidden on all of them, the item is left out; hidden or warned on only some, it stays with the message. A night that runs to 05:00 counts as the evening's day;
  - for search and feeds, the `at` the app sends; else now;
  - for an event, the event's own start time, wherever it is listed.
- **Which area?** A place's own area; a place with no area but a location takes the area whose outline covers it (the lowest priority number wins). An event takes its place's area; an event with no place takes the area covering its venue point. One database rule (`private.place_area`, `private.event_area`) is shared by the API and the notify jobs.
- An advisory is **on from 00:00 on its first day to the end of its last day**, Nairobi time, both days included.
- It covers **one to 14 days**. A last day before the first day is refused. Days that are already over are refused.
- **Lifting** ends it at once, even in the middle of its days. The row stays for the record, with who lifted it, when and why. An advisory that is lifted or over cannot be lifted again.
- There is no "edit". To change the days, the level or the words, lift it and raise a new one.

## Where it applies (the suggestion paths)

| Path | Code | What happens |
|---|---|---|
| Search, `GET /search` | `places/discovery.ts` | Hidden areas' rows left out; warned rows get the flag `advisory:warn` and `display.advisory`; the response lists `advisories` on at `at`. A take, visit or deal counts through its place; a list (collection) card is kept. |
| Feeds, `GET /feeds/:feed` | `places/discovery.ts` | The same as search. |
| Events list, `GET /events` | `places/routes.ts` | Each event on its own day; warned events carry `advisory`; the response lists `advisories` on during the range. |
| Tilly's Ask | `ask/catalog.ts`, `finder/router.ts` | Search and `find_things` leave hidden areas out over the ask's days; a warned place or event (with or without a venue) gets the message as a notice, which the finder shows as a caution. A named hidden area: no cards, the reason and other areas **as the first sentence of Tilly's message** (also with no closest things, and for a Plan), then the closest things elsewhere, each carrying "CBD: <message>". The older path (an Ask with no time, "next week", a venue) asks the same question through a hook and says the same. A hidden area is not searched on the web or Instagram. |
| Tilly's saved answers | `finder/router.ts` | The finder's answer cache is keyed on the advisory set (every advisory not lifted or over, and the Nairobi day), so an answer made before a raise or a lift is not served. Each saved option is also checked again whoever found it (a rules-read, model-read or cached Ask): hidden ones go, a warned one gets its message back. A saved answer left with no options is built again. If the advisory read fails, the saved answers are not used. |
| Weekend ideas, "new this week", saved-place alerts (push) | `services/notify` | A thing in an area hidden on that day is left out; other ideas still go. Weekend ideas are checked for Saturday noon; "new this week" for a place today and tomorrow. Saved-place alerts (`src/producers/saved-place.ts`, run by the `notify.alerts` job): an "event at your favourite place" push is checked at the event's own start; an offer push for the place today and tomorrow. |
| Tilly's picks for a plan | `ask/suggest.ts` | At the plan's time: hidden areas' places left out (if the plan's area is hidden, the search widens to the city); a warned pick carries the message in its flags and on the saved pitch. |
| Let Tilly pick | `plans/tilly-pick.ts` | At the proposed time: if the chosen area is hidden, "nothing", with the reason and other areas. Otherwise hidden places are left out and a warned pick's "why" ends with the message. On confirm, the place is checked again: if its area became hidden since, the person gets a fresh pick. |
| Public list, `GET /advisories?cityId=…&at=…` | `advisory/routes.ts` | The advisories on at that moment (now by default): area, level, days, message. Never who raised it. |

Not suggestion paths, and left as they are: a place's page (`GET /places/:id`), an event's page, the plain name lookup (`GET /places`), Trending now (staff publish each item by hand), plans and pitches already made.

The logic lives in `apps/api/src/modules/advisory/` (`rules.ts` has no database; `apply.ts` applies it; `store.ts` reads). Shared files change by a few lines each.

## A record the person named

When a person names a venue, or Tilly reads a card again by its id, nothing is dropped: the person chose it. If its area has any advisory from today to 7 days ahead, the message is added as a notice. This errs on the side of telling.

## New and lifted advisories count at once

- The API caches no advisory. Every suggestion request reads the table fresh: one small, indexed query (rows not lifted and not over), and one more for the areas only when there is an advisory to apply.
- Stored answers: Let Tilly pick checks again on confirm. Tilly's picks are saved as pitches only after the check in the same run.
- See "Known limits" for the finder's own in-memory answer cache.

## Paging after "hide"

Search and feeds page on the ranking's order. Hidden rows are taken out of the page they fell on, so **a page can come back shorter than asked**, even empty, while `hasMore` stays as the ranking said. The next page is asked for with the same offset (`offset + limit`) or page number as before, so nothing is skipped and nothing is shown twice. The app should keep paging while `hasMore` is true, not stop at a short page.

## If the advisory read fails

Suggestions still answer, unchanged, as if there were no advisory. The failure is logged (`advisory.read_failed`, with the path). A broken read never empties a feed. `GET /advisories` itself returns an error in that case, so the app does not show "no advisories" when it does not know.

## The Today screen

The Today screen's redesign, banner included, waits for prototype v3 (P4.3). No app or web screen was built here. The API already carries what the banner needs: `advisories` on search, feed and event-list responses, the per-card `advisory`, and `GET /advisories`.

## The eval

One protest-day Ask is in Tilly's eval (`services/agents/eval/suites/advisory-set.ts`, run by `pnpm --filter @tonightly/agents eval:suites`): "something to do in town on Tuesday evening" on a made-up day the CBD is hidden. It is read by rules alone (no model) and must end with no CBD option, the reason on each closest option, and zero model calls.

## Known limits

- The Today banner waits for P4.3 (above).
- A person who names a venue still gets it dropped when its whole area is hidden over the asked days on the older Ask path (`places.search({ nameContains })`); `findByName` and `get` always keep it. Left for a later round.
- Quick re-pick, Trending now, collections and the area browser are not checked yet.
- The finder's cache holds up to 12 hours; the version in its key makes a raise or a lift count at once.
- Picks for a plan never carry a personal reason, so the "closest elsewhere" reason line is not shown there.
- One advisory names one area. A closure across several areas needs one advisory per area.

## Decisions written down (from the brief)

1. The date that counts is the date of the outing (the plan's or the ask's date and time, else now), in Africa/Nairobi.
2. "Hide": the area's places and events are left out of suggestions. If a person names that area, Tilly says why it has nothing there and offers other areas. "Warn": results stay, each with the caution.
3. An advisory never removes a pitch, vote, booking or plan that already exists, and a place's own page still opens.
4. The message is staff-written (10 to 200 characters), shown as written, and never produced by a model.
