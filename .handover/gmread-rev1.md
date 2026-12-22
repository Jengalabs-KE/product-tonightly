# Hand-over: gmread-rev1 (review of gmread, round 1)

Status: finished

Run: gmread-rev1-a1. Model: opus (claude-opus-5-6). Effort: high, as the brief set it.
Branch: `oracle/gmread-rev1-a1` (commits only, no push).
Reviewed: `oracle/gmread`, head 5936f6a21, against edefa82f2.
Report: `.review/gmread-r1.md`

## Founder said

Nothing. Nilay did not type in this session.

## Result

**Verdict: fix needed.** 16 findings: 1 blocker, 4 majors, 10 minors, 1 low. Round 1 was earned.
The source should stay paused.

- **Blocker:** two venues that each have an Instagram or Facebook page as their website count as sharing
  a website. A neighbour with an alike name is then stored as our place.
- **Major:** a price range in dollars or euros is stored as the cheapest band.
- **Major:** an opt-out misses a venue whose name on Google differs from ours, and misses its Google ID,
  its Instagram field and a handle written with "@".
- **Major:** a takedown by a `ChIJ` ID can find nothing, delete nothing and still exit 0.
- **Major:** the kill switch is read once, at the start. A pause during a run does not stop the requests.

## Tests

In `services/gmaps`, through the heavy gate:

    168 passed in 0.94s
    ruff check: All checks passed!

Plus 68 probe cases of my own on made-up pages. They are not in the repository; the report gives the
input of each one that found something.

## Not checked

- No real Google page, no database and no image build. The parts of findings 3, 4, 5 and 9 marked "from
  reading" were not run.
- The paused row on staging was not looked at. This branch changes no migration and no schedule.

## For the fix round

- Finding 1 also sits in the vendor importer (`services/vendor-import/tonightly_vendor/importer.py`),
  which is off today. Decide whether the fix goes in both.
- Finding 15 belongs beside the builder's question 2 to Nilay (robots.txt and the page's own requests).
