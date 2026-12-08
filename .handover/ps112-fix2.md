Status: finished
Model and effort I ran as: Sonnet, medium
What I did: `CategoryBatch.run` now reads the whole input first, then sends places with no earlier `host_error` first (input order), then the others, fewest `host_error` lines first. The three-in-a-row stop is unchanged and nothing becomes final.
Files changed: services/discovery/src/discovery/category_batch.py (new `host_error_counts`, new send order, module text), services/discovery/README.md, services/discovery/tests/test_category_batch.py (4 new tests), .handover/ps112-fix2.md
Wiring files touched: none
Tests run and result: `cd services/discovery && uv run pytest tests/test_category_batch.py tests/test_night_batch.py tests/test_night_batch_env.py`: pass, last line `170 passed in 1.46s` (before the fix, 3 of the 4 new tests failed).
Self-check against the brief:
- p3/p8/p13 of 30 always 400, 5 a night: other 27 answered within 8 nights, no refused place answered: test_spread_out_refused_places_do_not_hold_back_the_places_after_them. Done.
- Three refused places side by side do not stop later places next night: test_three_refused_places_side_by_side_do_not_stop_later_places_next_night. Done.
- 404 host: each run stops after 3 places over 4 nights, nothing final, a working host then answers all 20: test_a_broken_host_still_stops_each_run_after_three_places_over_several_nights. Done.
- Place with one outage `host_error` among three always-refused places is sent again and answered: test_a_place_hit_once_by_an_outage_is_sent_again_among_always_refused_places. Done (the outage line is written into the output file by the test, not produced by a fake outage run).
- Refused place is not final (`answered_ids` leaves it out): asserted in the spread-out and side-by-side tests. Done.
Known limits:
- A place refused at the back is retried, three at a time, every night for good (one call each); this is by design, and a person sees no `needs_review` final for it.
- Instruction-like places are now written before any place is sent, even on a run that then stops early; `unusable` and `skipped` counts now cover the whole input on such runs.
- Only `host_error` lines count for ordering; `no_answer` does not.
What is left or risky: nothing.

## Founder said
nothing
