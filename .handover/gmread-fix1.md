# Hand-over: gmread-fix1 (Google Maps reader, fixes after review round 1)

Status: finished
Model and effort I ran as: Opus 5.6 (claude-opus-5-6), medium

What I did: fixed the blocker and the four majors, one commit each, with tests. The source stays paused
and nothing is scheduled. Not pushed: this is a server session, so the kit pushes.

| Finding | Commit | What changed |
| --- | --- | --- |
| 1 blocker | 62c4917a5 | A website on a shared host (`SHARED_HOSTS` of the ingest matcher) is no website: no proof, and no reason to open a page for a name that is only alike |
| 2 major | 39a58c5c7 | "$" or "€" beside a number gives no band |
| 3 major | b859386a7 | Opt-outs are checked against name, our ID, outside IDs, website and Instagram, for our place and for the search result and page found. "@" is dropped |
| 4 major | fc33eeca6 | A takedown that finds no place prints "no place of ours found, use --place" and exits 1 |
| 5 major | the last `gmaps:` commit | Switch, takedowns and opt-outs are read again after the wait before each page, and before each write |

Files changed: in `services/gmaps`: `README.md`, `Dockerfile` (comment only), `tonightly_gmaps/_reuse.py`,
`cli.py`, `job.py`, `load.py`, `match.py`, `parse.py`; tests `conftest.py`, `test_gate.py`, `test_job.py`,
`test_match.py`, `test_parse.py`, `test_during_run.py` (new). And this file.
Wiring files touched: none

## Tests run and result

In `services/gmaps`, through the heavy gate, on the last code commit:

- `uv run --frozen pytest -q`: pass, `257 passed in 1.08s` (168 before this fix)
- `uv run --frozen ruff check --no-cache .`: pass, `All checks passed!`

Each earlier fix commit also passes alone: 180, 225, 240 and 243 passed, ruff clean.
The new tests fail on the old code: seen for findings 1, 3, 4 and 5 in one run before the fixes, and for
finding 2 with the old `parse.py` put back (24 failed: 8 labels in 3 page forms). A few new tests guard
behaviour that was already right, so they passed before too.

## Self-check against the brief

- Two social pages with alike names go to the unsure list, never written: `test_match.py`
  (`test_two_pages_on_one_social_site_are_not_a_shared_website`, `test_a_neighbour_with_its_own_instagram_page_is_never_written`).
- A dollar or euro range or "+" gives no band: `test_parse.py::test_price_label_to_band`, all four inputs.
- Opt-out by page name, page Google ID, "@handle" or the Instagram field stops the write, and asks for no
  page where it is known beforehand: `test_job.py`, one test per case.
- A takedown that finds no place exits non-zero with the message, and the README says `--place` is the
  sure way: `test_gate.py`.
- A pause, takedown or opt-out during a run stops the next page and the next write: `test_during_run.py`,
  for pause, source opt-out, removed source, takedown and venue opt-out.
- Still paused, no schedule: `git diff` from ea616407d touches nothing in `supabase/`, `infra/` or `.github/`.
- `Status: finished`: yes. Pushed: no, left to the kit as the brief says.

## Known limits

- **The new database query was not run.** `PgStore.with_handles` (Instagram, website, outside IDs) was
  written from the migrations and the vendor importer's query. Tests use a fake store.
- A pause in the instant between the last check and the write is caught only by the database's own
  guards, which miss updates to rows already there (finding 5's note). Closing it needs a migration or a lock.
- A page already loading when the source is paused is finished; nothing from it is stored.
- A takedown listed only under a `ChIJ` ID still cannot stop a page that shows only a feature ID. That is
  why the command now fails and asks for `--place`.
- Handle and domain opt-outs match any part of the text, as in the vendor importer: a very short handle can
  stop other venues too.

## Choices beyond the brief

- When only the page found is opted out, not our place, our place is put aside for 90 days. Otherwise the
  opted-out page would be read again every night.
- A failed `takedown --google-id` keeps that ID on the takedown list.

## What is left or risky

- **The vendor importer has finding 1's gap too** (`services/vendor-import/tonightly_vendor/importer.py:199-236`):
  it compares website hosts only, so two Instagram or Facebook pages count as one website. It is off today.
  Not changed, as the brief says. Fix it before it is switched on.
- Findings 6 to 16 (minor and low) are open and not touched.
- Whether Google's "limited view" is a wall is still Nilay's call (see `gmread-p1.md`).

## Founder said

Nothing. Nilay did not type in this session.
