Round: 2
Findings: 6
Blockers: 0
Majors: 2
1. [major] services/venue-crawl/src/venue_crawl/facts.py:258 A "closed" line about one date or one part of the venue still becomes the weekly answer, and it now replaces good stored times with Closed without asking a person. Input: stored Mon-Sat 10am-10pm; the page now says "Mon-Thu 10am-10pm", "Fri 10-late", "Sat 10am-10pm", "Friday 25 December: closed". Result: written, Friday `[]`, so the app says Closed. The code before this task held it for a person. Smallest fix: take "closed" only when the line holds nothing but days, times and "closed" (allow "we are", "all day" and punctuation); otherwise leave that day unread, and the new rule in load.py then holds it. Add these inputs as tests.
2. [major] scripts/test/coverage-hours-ratings.test.mjs:177 (on main, from pf44) This test passes on main and fails once this branch is merged: it expects 2 readable OpenStreetMap entries and gets 3, because "10:00-23:00" is now read. Smallest fix, at the merge: line 177 `[4, 3, 3]`; line 178 `{ total: 2, by_area: { westlands: 1, kilimani: 1 }, by_kind: { food: 1, drinks: 1 } }`; and correct the comment at scripts/coverage-hours-ratings.osm.py:30 ("the loader does not read it today").
3. [minor] apps/api/src/modules/venue/rules.ts:232 Open from round 1: the venue's hours editor shows an unread day as Closed, and saving stores that as the venue's own answer.
4. [minor] services/venue-crawl/src/venue_crawl/facts.py:205 Open from round 1, and older than this task: "Daily 10am-10pm, Friday closed" gives Friday 10:00-22:00.
5. [low] apps/mobile/src/features/place/PlaceScreen.tsx:240 When only today is unread, the phone says "Opening hours not checked yet" above a week that lists the other days. Smallest fix: "Today's hours not known" when the week can be read.
6. [low] .handover/hrsfix-p1.md Open from round 1: the "unread day is not open" list leaves out services/trust (src/location.ts:81).
Tests: fail
Verdict: fix needed

## Round 1's major: fixed

Read twice through the page reader and the writer with the tests' fake database. "Held" means nothing is written and a
person is asked, with the lost days named.

| Whose | Stored | Next read | Result |
|---|---|---|---|
| Round 1 | Thu-Sun 6pm-2am | Mon-Wed closed; Thu 6pm-2am; "Fri-Sun 6-2" | held: Friday, Saturday, Sunday |
| Round 1 | Mon-Sat 10am-10pm | Mon-Fri; "Sat 10-late"; Sunday closed | held: Saturday |
| Round 1 | Mon-Fri | Tue-Sat | held: Monday |
| Mine | Mon-Thu 5pm-11pm; Sunday closed | Mon-Sat 5pm-11pm; "Sun by request" | held: Sunday |
| Mine | schema.org Mon-Wed 9-5 | Mon-Tue 9-5; Sat and Sun 00:00-00:00 | held: Wednesday |
| Mine, a true change | Mon-Sat 10am-10pm | Mon-Fri 10am-10pm; Sat closed; Sun closed | written, as it should be |

## Finding 1 in detail: why it is now a major

Round 1 called it minor and looked only at a first read. On a later read it does the same harm as round 1's major: good
times are lost and nobody is asked. The new rule does not catch it, because a closed day counts as read.

- Three inputs were held by the old code and are written now: the one above; "Sunday 10-late" with "Sunday kitchen
  closed"; and "Saturday lunch closed, dinner till late".
- Lines that wrongly give a weekly Closed: "Good Friday closed", "Fri 25 Dec closed", "Friday closed for lunch",
  "Friday closed for a private event this week", "Rooftop: Friday closed", "Friday 10-late, terrace closed".
- A first read of "Mon-Thu 10am-10pm / Fri-Sun 10-late / Good Friday closed" shows Friday as Closed, which is what this
  task set out to stop.
- What limits it: the day's own line must also be unread, and the `venue_site` source is paused, so no live data is hit.
  When the day's own line is read, its times win. schema.org closed days with dates are ignored correctly.

## Merge with today's main (f4032ee60)

No text conflicts (`git merge-tree`, tree 7b8ea406f). One test then fails: finding 2. The page
docs/quality/HOURS-AND-RATINGS-2026-12-22.md also says the 164 plain-hours venues are skipped "today"; that goes stale.

## The rest of the change

- **OpenStreetMap:** 21 texts tried. Plain, split and past-midnight times are every day; later rules with days override;
  "Mo off; 10:00-22:00", two plain rules, "Dec 25 off" and hours past 24:00 are refused.
- **Other readers on main:** the plan engine, Ask, the trust check and the publish step accept a `null` day.

## Tests run on the merged tree, through the heavy gate

Venue crawl 119, ingest 26, web `lib.test.ts` 24 and phone `words.test.ts` 23 passed, none skipped. The pf44 counting
test: 5 passed, 1 failed; on main alone 6 passed; on the merged tree with finding 2's new numbers 6 passed. Not run:
lint, typecheck, a screen walk.
