Check: 2
Fixed: 2
Still open: 0
Tests: pass for the function probes (73 cases, probed); pgTAP files not run (no PostGIS, pgvector or pgTAP in this box)

Scope: fix2 diff only (`git diff 5230d05f..61b0685a` on `oracle/pbp41b`) and `.handover/pbp41b-fix2.md`.
Reviewer: a fresh session at opus tier, high effort. It did not write this code and did not do rounds 1 or 2.

## Round 2 majors

1. [major, round 2] A URL opt-out typed with `www.` and no scheme, or with a `:443`/`:80` port, never matched: **fixed (probed)**.
   `goodfor_url_key` now strips an optional scheme before `www.` and drops `:80`/`:443` when the port is followed by `/`
   or the end. Probes, with `pattern key = link key`:
   - `www.press.example/best-of-nairobi` against `https://www.press.example/best-of-nairobi` and against
     `https://press.example/best-of-nairobi`: both match.
   - `https://press.example:443/best` against `https://press.example/best`: match. `press.example/best` against
     `https://press.example:443/best`: match. `http://press.example:80/best` against `https://www.press.example/best`: match.
     `www.press.example:443/best`, `https://www.press.example:443` (against `https://press.example/`) and
     `press.example:443?p=1` (against `https://press.example/?p=1`) also match.
   - Near cases: `WWW.PRESS.EXAMPLE/BEST` (upper case) and scheme-less `press.example/best` without `www.` (against
     `https://www.Press.Example/best/`) match. Ports `8443`, `4430` and `8080` stay other pages (no match); a pattern typed
     with `:8443` matches the `:8443` link.
   - pgTAP for this is in `supabase/tests/pbp_good_for_test.sql` part 16 (1); not run here (see Tests).

2. [major, round 2] The key dropped the whole query, so opting out `?p=111` also removed `?p=222` and `id=6`: **fixed (probed)**.
   The key keeps the query, drops empty parameters and `utm_*`, `fbclid`, `gclid`, and sorts the rest. Probes:
   - `https://blog.example/?p=111` against `?p=222`, `?p=1111` and `?pp=111`: no match. Against `?p=111`: match.
   - `https://news.example/article.php?id=5` against `id=6`: no match; against `id=5`: match.
   - Tracking parameters mixed with a real one: `?utm_source=a&p=111&fbclid=x&gclid=y` matches `?p=111`; a pattern
     `?p=111&utm_medium=m` matches `https://www.blog.example/?p=111`; `?UTM_Source=x&GCLID=1&FBCLID=2` and a bare
     `?utm_source` match the page with no query; a pattern that carries only tracking parameters matches the plain page.
   - Order: `?b=2&a=1` matches `?a=1&b=2`. Empty parameters: `?&p=1&&` matches `?p=1`; a lone `?` matches no query.
   - Fragment: after the query (`?p=1#c`) it is dropped, match. Before the query (`/a#c?p=1`) the browser page is `/a`,
     and the key is `/a`: it matches `/a`, not `/a?p=1`. Correct.
   - Closing slash before the query (`/a/?p=1`) and no slash after the host (`blog.example?p=1` against
     `https://blog.example/?p=1`): match.
   - pgTAP for this is in part 16 (2); not run here.

## Stored-link host check (fix2) and the two changed fix1 tests

- The new check `^https?://[A-Za-z0-9.-]+[A-Za-z0-9](:[0-9]+)?([/?#][^\s\\]*)?$` was probed against 23 links. Still
  accepted: Google-style query with `:` in it, percent-encoded and non-ASCII paths, `_` and `|` in paths, a query or
  fragment straight after the host, `:443`, an IPv4 host, a punycode host, a long review-site path. Newly refused (were
  accepted by the fix1 check): trailing-dot host, backslash anywhere after the host, an IDN host, an underscore in the
  host, an IPv6 literal, a one-letter host, an empty port (`x.example:/a`). Upper-case `HTTPS://` and `user@` were
  refused before and still are. None of the refused forms is a normal press or guide link; see finding 5 for the import.
- The fix1 test links changed from `?utm=x#top` to `?utm_source=x#top`, and from `?x=1` to `?utm_source=x`. Both still
  test what they did: the same page with decorations (case, `www.`, closing slash, tracking query, fragment) is removed,
  and a new link to it is refused (55000). A real parameter is now another page by design, and part 16 adds the check
  that `?p=1&other=2` is accepted. Only the first check's name ("with or without www., query or a closing slash") now
  overstates: it means a tracking query (finding 6, low).

## New findings (from the fix)

3. [minor] supabase/migrations/20261208123000_pbp41b_01_good_for.sql:712-720 Only `utm_*`, `fbclid` and `gclid` are treated
   as tracking, so a page opt-out misses the stored link when either side carries another tracking or share parameter.
   Probes (no match): pattern `blog.example/a` against links with `?mc_cid=1&mc_eid=2` (Mailchimp), `?msclkid=1` (Bing
   ads), `?igshid=abc`, `?ref=tw`, `?amp=1`; `fbclidx` and `utm_x` behave as designed. It works both ways: a complainant
   who pastes a newsletter link (`...?mc_cid=..`) produces a pattern that does not match our canonical stored link. The
   fix1 key matched all of these, so for these forms this is a step back; for `?p=` pages it is the intended trade-off
   that round 2 asked for, and the README tells staff to add the exact address. Nothing tells staff that an opt-out
   removed 0 links (`admin_add_optout` returns the row id; the hook's count is dropped), and the nightly check does not
   look at `good_for_evidence` (round 2 minor 4, open), so a miss is silent. Fix: widen the list (at least `mc_cid`,
   `mc_eid`, `msclkid`, `yclid`, `dclid`, `twclid`, `ttclid`, `igshid`, `igsh`, `_ga`, `_gl`), and show staff how many
   good-for links an opt-out removed so a 0 prompts a second look.
4. [low] same lines. The query is compared as lower-cased raw text. Probes: `?id=ABC` and `?id=abc` are one page (over-
   removal if a site's ids are case-sensitive); `?p=1&p=1`, `?p=%31`, `?a=1;b=2`, `?p` against `?p=` and an HTML-escaped
   `&amp;` from scraped text are each another page (no match). Rare in real links; the fix2 hand-over names
   percent-decoding and `;`.
5. [low] supabase/migrations/20261208123000_pbp41b_01_good_for.sql:192 A refused link host (IDN, `_`, IPv6) raises 23514,
   which fails the whole write-door batch, not one row (reasoned from the write door's batch rule, not probed). The
   place-data import (pbp46) should convert IDN hosts to punycode and drop links it cannot store before it writes.
6. [low] A pattern with a trailing newline or tab keeps it (`admin_add_optout` uses `btrim`, which trims spaces only), and a
   pattern typed as `//blog.example/a` keeps the `//`; neither matches (probed). Odd input. Also wording: the fix1 check
   name at supabase/tests/pbp_good_for_test.sql:795 still says "query" where it now means a tracking query.

Round 2 minors 4 and 5 were left open, as the brief says; not rechecked.

## Tests run

- Database: a bare local Postgres 16 cluster (port 5185, started and stopped by this session). `ranking.goodfor_link_host`,
  `ranking.goodfor_host_in_domain` and `ranking.goodfor_url_key` were loaded verbatim from lines 697-720 of the migration.
  50 key cases (pattern against link) and 23 link-check cases (the fix2 and fix1 check expressions side by side) ran.
  Every case with an expected answer gave it; the cases without one are reported above as findings 3, 4 and 6.
- Not run: `supabase/tests/pbp_good_for_test.sql` and `supabase/tests/012_deletion_test.sql`. This box has no PostGIS,
  pgvector or pgTAP and no stand-in Supabase schemas. The fix2 hand-over reports 443 ok, 0 not ok for the first and 49 ok
  for the second on its stand-in database; that is the builder's run, not mine. The batched server database gate
  should run both.
- The hook and write-door paths (delete, hide the level, refuse with 55000) were not changed by fix2 apart from the key and
  the link check; their behaviour with the new key is reasoned from the code (both call `goodfor_url_key` on each side),
  not probed end to end.
