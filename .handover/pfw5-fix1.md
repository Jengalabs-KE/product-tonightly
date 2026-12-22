# pfw5-fix1: fix round after the pfw5 review

Status: finished

22 Dec 2026. Ran as: the model set in the brief, effort medium. (The model name is left out of committed files; it is given in the session's reply.) No helpers were started.

Start: `claude/pfw5-product-tonightly-u30nzk` with `origin/main` merged (clean). The review is copied to `.review/pfw5-r1.md`.

## How each finding was closed

| # | Finding | How | Test |
| --- | --- | --- | --- |
| 1 major | A last tap was dropped | A repeat is skipped only when it is the newest waiting entry. A later "out" clears earlier In marks, and a later In clears the waiting "out" mark. | Both triggers, unit and browser; open vote too. |
| 2 major | An unsent vote looked saved | One line "Saving your answer…" (`role="status"`) while any vote or answer waits. Changes are sent with `keepalive: true`. Known limit corrected in `pfw5.md`. | Browser: the line shows, then goes. Unit: keepalive on changes, not on reads. |
| 3 major | `ItsOn.saving` breaks the build with "I decide" | The prop is optional, default `null`. | Unit: `ItsOn` without it. Trial merge below. |
| 4 minor | A late read overwrote a newer answer | Both reads, and the 15 s refresh, go through `queue.read`, which drops a result if `queue.version()` moved. The read after a refused vote is also awaited in turn. | Unit: a late read is dropped. |
| 5 minor | Old failure shown; place not named | A replaced choice shows no error (an ended link or token is still acted on). The message names the place. | Browser. |
| 6 minor | "It failed" when not known | After no reply or a 5xx, the card is read before anything is said. If it holds the choice, no error. | Browser (saved, reply lost); unit (`savedOn`). |
| 7 minor | "You're in." while "can't" waits | Not shown if an "out" tapped since is still waiting. | Browser, inside trigger A. |
| 8 minor | Earlier page: invite card moves | `loadHome()` is called as the join starts. | Source check only. |
| 9 minor | "Loading…" inside `aria-busy` | `aria-busy` is on the grey blocks only. | Unit. |

Left: 10 and 11, which wait for "I decide", as the brief says.

## Tests run

No database tests. No GitHub Actions. Made-up data only.

```
apps/web vitest        Test Files  100 passed (100)    Tests  1732 passed (1732)
apps/web typecheck     tsc 0
apps/web lint          eslint 0
apps/web build         build 0
guest browser tests    58 passed (37.2s)
first screen           First screens: 57 measured, 0 over 300.0 KB; biggest /plans/00000000-0000-4000-8000-000000000000/booking at 299.3 KB.
```

The browser tests need `PW_CHROMIUM=/opt/pw-browsers/chromium` in this container.

Trial merge, local only, of this branch with `claude/tonightly-product-build-8q5xiw` (`af65f86e`): conflicts in `STATUS.md` and `guest-v2.css` only. With this side of both kept, typecheck `tsc 0` and `build 0`. Tests were not run on that tree. The merge was aborted.

## Done when, line by line

- Fix 1, with both triggers as tests: done.
- Fix 2, the saving line and keepalive: done.
- Fix 3, builds in either landing order: done for this order (trial above). The other order is the same merged files.
- Fix 4: done.
- Minors 5 to 9, saying which are left: all five done. 10 and 11 left.
- Each fix has a test: yes. The test for 8 only reads the source.
- Web tests, typecheck, build, guest browser tests, first-screen check: all passed, above.
- Hand-over with the known limit corrected: done.

## Known limits

- No real phone, no real screen reader.
- On a stalled line, waiting taps are put back one after another, up to about 30 seconds each and 45 for a first tap. The read-back after a failure (finding 6) is part of that.
- Only the change already sent survives leaving the page. Waiting ones are not sent. The line on screen says they are still saving, but leaving gives no warning.
- If the read-back also fails, the page still says it did not save, though it may have.
- A write that the server finishes late could still land after a newer one (finding 6, last point). Not changed.
- This branch is named as assigned, not `cloud/tonightly-<task>` as the repository rules ask.

## What is left

- A short check round by a second reader.
- Findings 10 and 11, with "I decide".
- Landing with "I decide": keep its styles in `guest-v2.css` and drop its Reduce Motion block, as `pfw5.md` says.
- `STATUS.md` was not touched.
