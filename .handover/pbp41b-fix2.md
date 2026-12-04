Status: finished
Model and effort I ran as: sonnet, medium
What I did: `goodfor_url_key` now takes the scheme as optional before `www.`, drops `:80`/`:443`, drops the fragment, keeps the query (tracking parameters `utm_*`, `fbclid`, `gclid` removed, other parameters sorted).
The link check on `good_for_evidence.link` now allows only `[A-Za-z0-9.-]+[A-Za-z0-9](:port)?` as host, then `/`, `?`, `#` or the end (no trailing dot, `%`, backslash). README states the rules.
38 new pgTAP checks (18 failed before the fix).

Files changed: supabase/migrations/20261208123000_pbp41b_01_good_for.sql; supabase/tests/pbp_good_for_test.sql; supabase/README.md; .handover/pbp41b-fix2.md
Wiring files touched: none

Tests run and result:
Database: Postgres 16.15 in the cloud box, PostGIS 3, pgvector 0.8.7 (unpacked from apt.postgresql.org with `dpkg --force-breaks`, as the Ubuntu package is 0.6.0), pgTAP, stand-in auth, realtime, storage and vault schemas, roles anon, authenticated, service_role (inherit), `alter default privileges revoke execute on functions from public`, `realtime.send` stand-in with `clock_timestamp()`. All 60 branch migrations applied from a scratch copy outside the repo. Not a real Supabase stack.
Baseline (untouched branch): pbp_good_for 405 ok, 001_coverage 1533 ok, 012_deletion 49 ok, b25_001_rights 14 ok, 0 not ok.
Tests first: 38 new checks added; 18 `not ok` before the fix, 0 after.
After the fix (counts of `ok N -` lines):
```
supabase/tests/pbp_good_for_test.sql: 443 ok, 0 not ok
supabase/tests/001_coverage_test.sql: 1533 ok, 0 not ok
supabase/tests/012_deletion_test.sql: 49 ok, 0 not ok
packages/ranking/sql-tests/b25_001_rights_test.sql: 14 ok, 0 not ok
```
(b25_001 run from a scratch copy with `_fixtures.psql` named `_b08_fixtures.psql`.)
Two older fix1 checks were adjusted: their links used `?utm=x` and `?x=1`, which are real parameters now; they use `?utm_source=x` instead.

Self-check against the brief:
- Scheme-less `www.` opt-out removes and refuses the `https://www.` link: pgTAP "fix2: a URL typed with www. and no scheme..." plus the refusal check (55000).
- `:443` and `:80` match the same page without port: pgTAP (links removed, new links refused 55000; `:8443` is another port and stays). A pattern typed with `:443` matches the link without it.
- `?p=1` removed, `?p=2` kept with its chip shown, later `?p=3` accepted, `?p=1` refused: pgTAP. Same for `article.php?id=5` against `id=6`.
- Tracking parameters and fragment ignored, also mixed with a real parameter, both ways (stored link and new link): pgTAP (`utm_source`, `fbclid`, `gclid`, `#z`, parameter order).
- Trailing-dot, percent-encoded and backslash hosts refused (23514) by direct insert and by the write door: pgTAP; plain, port, query-after-host, fragment-after-host and bare host still accepted.
- README states the rules: read against the pgTAP cases above.
- Round 1 fixes stay: the column grant, domain opt-outs reaching links and refusal with 55000 checks of fix1 all pass.

Known limits:
- A page opt-out typed without a query matches only links without a real parameter. A takedown of `blog.example/?p=1` and one of `blog.example/` are different pages. Staff must add each exact address; a page opt-out never covers pages below it.
- Query keys are lower-cased and compared as text (no percent-decoding, no `;` separators).
- Non-ASCII (IDN) hosts are now refused at the door, so punycode must be used; the converting of an IDN pattern to punycode is not done (left out as asked).
- Finding 4 (nightly check misses `good_for_evidence`; an existing pattern under another scope inserts nothing; concurrent write) is left, as is finding 5 (public suffix such as `co.ke`). The README names both as open.

What is left or risky: findings 4 and 5. Run the four files on a real Supabase stack on jenga-cloud (not exercised here).

## Founder said
nothing
