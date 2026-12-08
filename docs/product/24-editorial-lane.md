# 24. The editorial lane: hand-picked places for each area, every month

At launch our data is thin, so Today can feel empty. The editorial lane fixes that with a short,
trusted list: **10 to 20 places per area, picked by a person, each month, each with a reason.**
The idea comes from Time Out's DO List (plan/17 T29, plan/19 P2).

The app shows the list as a row on Today once prototype v3 lands (P4.3). Until then the list lives
in admin and in the API (`GET /editorial?areaId=…`).

## Who picks

- A **curator** picks. The **founder** can do everything a curator can.
- No one else can add, edit, remove or publish a pick. Each action writes a row to the activity log
  with who did it, when and why.
- Venues, partners and advertisers cannot buy, ask for or swap a place on the list. **There is no
  paid slot** (plan/17 T32: paid placement never changes what shows).

## What makes a good pick

A pick is a place a curator would send a friend to **this month**. Good signs:

- Something is true now: a new menu, a season, a new opening, a series of nights, a terrace that
  just reopened.
- A person has checked the place in the last **90 days** (the place's "last checked" date).
- It is open, it is live in the app, and it really is in the area.
- The list mixes things: food, drinks, a night out, something calm, a range of prices.

The app refuses a place when:

- its listing is not live, or it is under a takedown request;
- it is closed (for now or for good);
- the venue opted out, said STOP or paused messages;
- it is in another area than the list;
- no person has checked it in the last 90 days;
- it is already on this area's list for this month.

## What makes a good reason

The reason is the one line a person reads under the place. Write it for them.

- **10 to 200 characters**, one line. Spaces at the start and end are dropped.
- Say what is special now, in plain words: "New rooftop menu, best at sunset on a Friday."
- No prices that will change, no promises we cannot keep, no copied review text, no names of
  staff or guests.
- Never "sponsored", "partner" or anything that sounds paid. There is no paid slot.

## How many

- **At least 10 and at most 20** per area per month to publish.
- A list with fewer than 10 is not published. A list cannot hold more than 20.

## The month

- A month is a calendar month in the city's own time zone. For Nairobi that is
  **Africa/Nairobi**: the new month starts at midnight Nairobi time, not midnight UTC.
- A curator can prepare the current month and the next **2** months. A month that has ended cannot be
  changed or published.

## The monthly routine

1. **Week 3:** open Editorial in admin, pick each area and next month. Add 12 to 15 places with
   their reasons, so a few can drop out without falling below 10.
2. **Week 4:** re-read every reason. Check any place whose last check is close to 90 days old.
3. **Before the 1st:** publish next month for each area. The app switches to it at midnight
   Nairobi time on the 1st.
4. **During the month:** when a place closes, gets a takedown or goes bad, **remove it the same
   day**. The rest of the list keeps showing, even if that leaves fewer than 10. Admin warns you when
   a published month is below 10; add a replacement soon.

## What shows in the app

- `GET /editorial?areaId=…` returns the **current month's** published picks for that area, in the
  curator's order, with the place card and the reason.
- A place that is closed, paused, opted out, taken down or no longer live is left out at the
  moment of reading, even before a curator removes it.
- **When a month is not published, the list is empty.** We never fill it with other places and
  never show last month's picks. Today simply hides the row.
- A place whose listing is only **hidden** (a moderation hide, a merge, a takedown not yet decided)
  keeps its picks. It is left out while it is hidden and comes back with the listing. A hidden pick
  still counts towards the 20, and publish refuses it until the curator removes it or the listing is
  live again.
- Only a removed or purged place loses its picks. The others move up to close the gap, and the
  change is written to the audit log.

## Where the rules live

- The rules are written once in `apps/admin/src/editorial/rules.ts` (what admin shows before it
  asks) and enforced again by the database in
  `supabase/migrations/20261209092900_ps29_editorial.sql`. The database is the authority.
- Tests check that this page, the admin rules and the database say the same numbers.
