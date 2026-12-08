Round: 1
Findings: (draft, review in progress)
Blockers: 0
Majors: 3

Draft. Pushed early as the brief asks; the final version replaces this.

1. [major] services/discovery/src/discovery/adapters/ig_hashtag.py:559 On the real database a discovery purge does not stop the next run. `discovery purge-source --source ig:hashtag` sets only `discovery_sources.opted_out` (store.py:708). `PgBuzzSink.stopped()` reads `writer.controls`, which come from `public.sources.paused/opted_out` (writer.py:266-272), and `ranking.record_buzz` also checks only `public.sources`. So the next daily run calls Meta again and writes the rows the purge trigger just deleted. Fix: make `PgBuzzSink.stopped()` also refuse when `discovery_sources.opted_out` is true (and have `hashtag_buzz_targets` or a wrapper refuse it), and add a test with a Postgres-like sink.
2. [major] supabase/migrations/20261209113000_pdmeta_hashtag_buzz.sql:11 `grant execute on ranking.record_buzz` lets the discovery role write any buzz row: any family and channel, `ticket_signal` (which alone raises the public "selling fast" label on any live event), `mention` rows with made-up fingerprints (enough for "talked about"), any `url` (shown on the public buzz sheet), and rows under any `sources.id`. Before this, only service_role could. Line 10 (`usage on schema ranking`) is a no-op: b26_01:275 already granted it. Fix: a narrow security-definer wrapper (for example `ranking.record_hashtag_buzz(batch)`) that forces family instagram, channel hashtag, voice_key `*`, voices 0, url null, flags false, and accepts only a source linked from a `discovery_sources` row with adapter `ig_hashtag` that is not opted out; grant only that.
3. [major] services/discovery/README.md:203 Takedown of ONE venue or event is not honoured. Nothing deletes old `ranking.buzz_observations` rows (no retention job anywhere in the migrations), so its rows do not "fade out of the 7-day window": they stay for good and flow to the warehouse (`wh_export.buzz_observations`). The state file also keeps its day totals and post ids. The only way to delete within 24 hours is to purge the whole source (which finding 1 undoes on the database). The label itself does go at once (`buzz_labels` and `refresh_buzz` skip `ranking.buzz_optouts`). Fix: a per-item delete for hashtag rows of the ig_hashtag source (a definer function the discovery role may call, run when an item is opted out, taken down or removed from the list) plus dropping `state["items"][key]`; and a retention delete for hashtag rows older than the buzz window (Meta terms 3.d.i.2). Correct the README.

More findings follow in the final report.

Tests: not yet run
Verdict: fix needed
