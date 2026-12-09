# Hand-over: pdytb, check 2 (attempt 1)

Status: finished
Model and effort: Opus 5.5 (opus), effort high
Branch: claude/pdytb-chk2-a1-ewcf50
Base: 3969f7c (oracle/pdytb, merge of part fix2)
Report: `.review/pdytb-c2.md`

## Result

- Fixed: 2 of 2. Still open: 0. Tests: pass.
- Major 1 (person's name searched beside a venue name): fixed. All six round 2 titles and 28 new titles checked
  against `why_not` and `build_query`. One way round it is left: a name in a non-Latin script vanishes in
  `normalise` but stays in the query (minor, finding 2).
- Major 2 (event did not follow its venue): fixed for (a) venue_text opt-outs and (b) removed or held places, by
  reading. Each case deletes counts at once through a trigger, and the job's sweep catches the rest. Column and
  function names match the schema.
- New major, not brought by the fix and outside round 2's two cases (finding 1): an event does not follow its
  place's own opt-outs by id (`ranking.youtube_optouts` from `takedown --place`, and `ranking.buzz_optouts`). Since
  an event's query is now its venue's name, those opt-outs can be got round by any event at the place.

## Tests

- Ran: pytest on `tests/test_youtube.py` and `tests/test_youtube_db.py`: 86 passed, 14 skipped (no database).
  `ruff check`: all checks passed.
- Owed to the server gate: the 14 database pytest cases and the pgTAP file. Not run here (no `DATABASE_URL`).

## Files

- `.review/pdytb-c2.md` (new), `.handover/pdytb-chk2.md` (new). No code changed.

## Founder said

(nothing)
