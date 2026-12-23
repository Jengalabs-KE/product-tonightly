# Review: optout, round 1

Reviewed: `oracle/optout` at e53e7c2cd against 80aeea1cf, and against `main` at bb73ac4fc.

Round: 1
Findings: 8
Blockers: 0
Majors: 3
1. [major] services/discovery/src/discovery/optout.py:119, apps/api/src/modules/ask/runtime.ts:113 `main` now has a second, different opt-out rule in these same two functions (5741e256d, pvai), and the branch does not merge: both files conflict. Keeping either side makes opt-outs weaker. On the same 11 opt-outs in the discovery list, the branch misses 8 that `main` stops (`\` for `/`, accents and spaces against `%C3%A9` and `%20`, `//`, a closing `*`, `*.host`, an accented host against `xn--`). `main` misses the 3 with `m.` that the branch stops. The SQL and the importers have the branch's 8 gaps too. Suggested fix: merge `main`, then make one rule that does both, in Python, SQL and Ask, with `main`'s spellings added to the shared example list.
2. [major] services/discovery/src/discovery/optout_link.py:68 (`_handle`), supabase/migrations/20261223130000_optout_p1_01_link_rule.sql:58 (`optout_key_handle`) A handle opt-out typed as a link takes the first part of the path as the account name, whatever it is. `facebook.com/profile.php?id=1000001` becomes the name `profile.php` and stops every venue with any `facebook.com/profile.php?id=...` link. The same happens with Facebook `/p/`, `/people/` and `/pages/`, and Instagram `/p/`. Before, only the same link was stopped. Confirmed in the vendor import, collections, editorial, TikTok counts and the nightly check; own import and the Google Maps reader call the same function. The importers then remove values and can hide the place. The shared local database has 33 places with a `profile.php` link. Suggested fix: treat these path words as "no account name" and compare such a link by the url rule; add the cases to the shared list. The discovery list's own `norm_handle` already did this before the branch; fix it too.
3. [major] services/discovery/src/discovery/optout.py:105 and :124 The discovery list drops the query, so the rule's promise to keep `?id=` does not hold there. A url opt-out of `facebook.com/profile.php?id=1` stops every `profile.php` page, and one of `https://host/?p=1` stops the whole host. The next tick then hides those listings. The spec says a page opt-out does not stop the whole host. This was so before the branch, and `main`'s new rule does it on purpose ("may block a little more, never less"). The hand-over names the `/page?id=1` case, but not the whole-host case, and gives no reason. Suggested fix: keep the query in the stored entry while merging finding 1, or get a decision that the spec's promise does not apply here.
4. [minor] services/ingest/tonightly_ingest/wikiviews.py:382, services/ingest/tonightly_ingest/commons_match.py:339, supabase/migrations/20261223130000_optout_p1_01_link_rule.sql:298 A domain opt-out that is really a page link (`https://en.wikipedia.org/wiki/first_bar`, scope domain) now stops the whole Wikipedia job and refuses every English article; a Commons file page does the same to the Commons job. Before, it did nothing. The importers read the same opt-out as that one page only (`link_hits`), so one opt-out has two meanings. Suggested fix: one meaning everywhere, or refuse a path in a domain opt-out when it is typed.
5. [minor] services/discovery/src/discovery/optout_link.py:22 (`_TRACKING`) Other parameters that links often carry still make an opt-out miss, such as `instagram.com/firstbar/?hl=en`. It misses in the importers, collections, editorial, TikTok counts and the nightly check. It is outside the spec's list and was missed before. Suggested fix: on an Instagram profile link, ignore the whole query.
6. [minor] .handover/optout-p1.md:21 The list of places is not complete. Missing: services/discovery/src/discovery/trends/job.py:79 (`_listed`, its own reading of an opted-out Instagram link), services/scrapers/meetup/src/scrape_meetup/job.py:183 (`_under_url`), and `TILLY_READER_OPT_OUT` in services/agents/src/live/config.ts:65. Suggested fix: add them with "uses the rule" or the reason why not.
7. [minor] .handover/optout-p1.md:97 The test results are summed up, not pasted: no commands and no counts. I did not make this a major because every result I could repeat matched. Suggested fix: paste the commands and the last lines.
8. [low] services/discovery/src/discovery/optout_link.py:32 (`url_key`) A host typed with `www.` twice is no longer stopped in good-for and things to do. Suggested fix: none needed, or strip it in a loop.
Tests: fail
Verdict: fix needed

`Tests: fail` is because of two tests that fail the same way on the old code. No test failed because of this change.

## Was round 1 earned?

- **Definition of done with tests per edge case:** yes.
- **Builder's test output pasted:** no, only a summary (finding 7).
- **Self-check and known limits:** the limits are there. There is no point-by-point check against the brief; the table and the gaps cover most of it.

## Tests I ran

| Tests | Result |
|---|---|
| `optout_p1_links_test.sql` | 38 pass |
| Eight older SQL files: good-for, TikTok, Wikipedia, things to do, takedown drill, own import, YouTube, retention | 1,273 pass |
| Discovery: `test_optout_link` (with the SQL comparison), `test_basics`, `test_store_freshness_takedown` | pass |
| Ingest: opt-out links, Commons, Wikipedia views, `run.sh` | 263 pass |
| Vendor import: opt-out links, Commons opt-out | 19 pass |
| Own import: opt-out links, import | 38 pass |
| Google Maps: opt-out links, job, during run | 93 pass |
| AllEvents stop switch; Meetup gate and hide; venue crawl opt-out links, cli, load, gate | pass |
| Nairobi listings gate | 1 fails: `test_resting_host_is_not_asked`. Same on the old code |
| Ask: `ask.test.ts`, `level1.test.ts` | 47 pass, 1 fails: "with every free host at its limit". Same on the old code |

**The builder's three failures:** two confirmed as old. The third (`test_not_installed[impit]`) I did not check.

**Not run:**
- Discovery `test_trends.py` needs a library I did not have. My script to find and install it was refused by the permission check, so I left it.
- Typecheck and lint, the admin tests, the other SQL files that mention opt-outs, and the skipped own-import database tests.
- No importer job was run in its container.

## What I checked and found sound

- **SQL and Python agree.** 10,000 made-up pairs gave the same key and the same answer every time.
- **Not weaker than before,** apart from the narrower page and account case the spec asks for, finding 8, and malformed links (a space inside the host, an IPv6 host). I compared the discovery list, the importers' "contains" test, good-for and things to do.
- **The quick first look** in collections and the nightly check never dropped a real match in those pairs.
- **Good-for "page only"** is kept. A lone `@` is not a link, and the console refuses patterns under 3 characters.
- **Venue crawl** still ignores capitals.
- **Migration:** adds or replaces functions only and rewrites no row. Replaced functions keep their rights and `search_path`. It is built on the latest version of each function. `main` has no migration with this number or a later one, and all 133 apply in order.
- **Jobs:** ingest, vendor import and own import start through `bin/run.sh`, which mounts the folder. The Google Maps job mounts the whole repository. The scrapers and the venue crawl install the discovery package. I found no other way these jobs start.
- **`main` since the branch:** apart from finding 1, nothing new reads `source_optouts`.

## The gaps the hand-over leaves open

- **Discovery and Ask drop the query:** breaks the spec (finding 3 for discovery). Ask only skips reading a page, so nothing is hidden there.
- **The others break no promise:** things to do refuses domains only, Ask and the venue crawl do not read handles, discovery's own handles stay in discovery, and good-for means the page only.
