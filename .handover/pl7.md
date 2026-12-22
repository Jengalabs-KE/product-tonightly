# pl7: premium feel scores for every screen

Status: finished

Started and finished 22 Dec 2026. Task: row PF32, the part that needs no real phone. Ran as: opus, effort high, as the brief set. No helpers were started.

## What changed

- New: `docs/design/PREMIUM-FEEL-SCORES-2026-12-22.md`. It has the scores, the work list and the groups.
- New: two small pictures in `docs/design/premium-feel-2026-12-22/` (8 KB and 47 KB). Each one backs a finding.
- `STATUS.md`: one entry.
- `main` was merged in, so the branch can land by fast-forward if `main` has not moved. The merge brought in the Takes follow-ups (`0c828e98`), so I read those files again and updated their scores and line numbers. The kits did not change.
- No code was changed.

## Tests run

No code changed, so these only show the state of what was scored. All unit tests, no database tests. The two app suites were run again after the merge.

```
apps/mobile          Test Files  104 passed (104)   Tests  1698 passed | 2 skipped (1700)
apps/web             Test Files  94 passed (94)     Tests  1698 passed (1698)
packages/ui-native   Test Files  16 passed (16)     Tests  1273 passed (1273)
packages/ui-web      Test Files  15 passed (15)     Tests  1297 passed (1297)
packages/tokens      Test Files  3 passed (3)       Tests  18 passed (18)
```

A script checked the document against the code:

```
routes in code 93 without a row []
items 90, weak or fail marks without an item 0, files in the wrong group 0, missing files 0, line numbers past the end of a file 0
```

The web app was built and run on made-up data and looked at in a browser at phone width, light and dark, on a slow line. The phone app was exported for the browser and looked at in light only.

## Done when

- **Every screen has a score: yes.** All 93 page routes in the web and phone apps have a row. So do their main states, sheets and overlays. 78 web rows, 98 phone rows. Not scored: the kit gallery, `apps/admin` and `apps/site`. The document says why.
- **Every score below the bar has a work item: yes.** Checked by script, mark by mark.
- **The groups do not overlap: yes.** 15 groups. Every file in the list belongs to one group. Checked by script. The two kits have named exceptions, for token and motion files.
- **Points only a phone can settle are marked "phone", never pass: yes.**

## Known limits

- Venue bookings and menu, and the phone's "Who's in" and booked plan, did not load here. They are scored from code. The phone ones showed "Something went wrong" in the browser build. The cause was not found; it may be this test set-up.
- The web collection page and friend invite were seen only in their "not available" state.
- The way back was measured on six public web pages, not on signed-in ones.
- The web Takes feed and Take form were measured before `0c828e98` and only re-read after it.
- The party invite, the thing-to-do page and signed-in venue pages were seen in light only.
- Sizes are S, M and L by judgement, not measured.
- For M4 (view transitions) check the Next 16 docs for the current flag before starting.

## What is left

- The phone half of PF32: a real mid-range Android and an iPhone, release builds. The document lists what to test.
- Nilay or the orchestrator: is `apps/site` in scope for this work?
- Worth fixing now, outside the ten points: the area and day choices on web Today are white on near-white in light mode (`apps/web/src/consumer/consumer.css:87`).

## Notes for the orchestrator

- This branch's name breaks the repo's naming rule (decision 146). The brief said to push only to the assigned branch, so I did. Rename it when landing.
- `scripts/db-start.sh` failed here until its Docker network was made by hand.
- While starting the local test database, my terminal printed that stack's public demo keys and one made-up test session. Both were local only. Nothing real, nothing committed.
- My servers and test databases were local and are stopped.

## Founder said

Nothing. Nilay did not type in this session.
