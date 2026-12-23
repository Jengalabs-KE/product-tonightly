Round: 1
Findings: 7
Blockers: 0
Majors: 1
1. [major] services/discovery/src/discovery/optout_link.py:37 (`_TRACKING`), services/agents/src/live/opt-out.ts:25, supabase/migrations/20261223220000_optout_p1_01_link_rule.sql:207 The list of tracking parameters is too short, and since this fix a parameter that is not on it makes the opt-out narrow. A link pasted from the Facebook app, an ad or a ticket site then does not stop the page it was pasted for. Failing inputs, all stopped by the discovery list on main and by nothing now (discovery list, importers' rule and SQL): url or handle `https://www.facebook.com/profile.php?id=1000001&mibextid=ZbWKwL` against `.../profile.php?id=1000001`; `...?id=1000001&_rdc=1&_rdr`; `https://venue.example/?gad_source=1&gbraid=0AAA` against `https://venue.example/` and `/menu`; `?srsltid=`, `?mc_cid=`; `https://tickets.example/e/night-1?aff=oddtdtcreator` against the same page without `aff` or with another `aff`. The last one also hits staff takedowns by item: `Store.takedown` stores the ticket link as it is, and `item_blocked` then lets the same page through under another `aff` (I did not test whether duplicate matching would still keep it hidden). The job's own rule is "tracking parameters never count". Smallest fix: add at least `mibextid`, `_rdc`, `_rdr`, `aff`, `gad_*`, `gbraid`, `wbraid`, `srsltid`, `msclkid`, `ttclid`, `mc_cid`, `mc_eid`, `si` in all three languages, with one row each in the shared list. `?lang=en` stays Nilay's choice, as the hand-over says.
2. [minor] services/discovery/src/discovery/optout_link.py:39 (`_MOBILE`) Only `m.` is read as a copy of the same host. `https://web.facebook.com/testrooftop` does not stop `https://www.facebook.com/testrooftop` as a url opt-out (as a handle it does). `mbasic.`, `touch.` and `en-gb.` are the same case. Main misses it too. Fix: on the listed social sites, compare any subdomain as the site.
3. [minor] services/discovery/src/discovery/optout_link.py:44 (`NO_ACCOUNT`) YouTube is not a listed site, so a handle opt-out `https://www.youtube.com/channel/UC123/` is read as the name `channel`. It misses `https://www.youtube.com/channel/UC123` (no last slash) and stops `instagram.com/channel`. The miss is on main too. Fix: add `youtube.com` with `channel c user watch shorts playlist`, in the three languages.
4. [minor] services/discovery/src/discovery/store.py:625 (`takedown`) and `_forget_pages` The command still drops the query: `--url https://guide.example/?p=1` hides every listing with a link on that host at once, and `--url facebook.com/profile.php?id=1` hides `id=2`. Same on main, and the hand-over says so. Fix: use `link_covered` there.
5. [low] services/discovery/src/discovery/optout.py:112 (`social_part`) A handle opt-out `@discover` also stops every `tiktok.com/discover/...` page in the discovery list. Same on main. Fix: skip path words there, except for names read from an old saved file.
6. [low] services/discovery/src/discovery/optout_link.py:84 (`_host`) `m.www.venue.example` is not read as `venue.example`, and a path that ends in an invisible mark before a `?` (`/bar<U+200B>?utm_source=a`) does not stop `/bar`. An opt-out typed with three slashes (`https:///m.venue.example/`) is dropped by the quick first look in collections, editorial and TikTok counts. Fix: strip `www.` and `m.` until nothing changes; strip the invisible marks at the end of a path.
7. [low] .handover/optout-fix1.md "There is no own-import file in `supabase/tests`" is not true: `ps209_own_import_test.sql` is there, and the brief asked for it. I ran it: it passes.
Tests: fail
Verdict: fix needed

`Tests: fail` is one old failure only: Ask `level1.test.ts` "with every free host at its limit", on the brief's list of known failures. I did not run it again on main. No test failed because of this change.

## The job's points

| Point | Result | My input |
|---|---|---|
| One rule in three languages | Done | 11,443 made-up links gave the same key in Python, SQL and TypeScript; 12,000 pairs the same answer |
| Nothing main stops gets through | Not done: finding 1 | The same 12,000 pairs on main's code and the branch's. Every loss was an opt-out with a parameter, or a link that starts with an invisible mark, or `/bar<U+200B>` (finding 6) |
| Main's spellings plus `m.`, and a backslash in the nightly check | Done | Shared list in three languages; the nightly check against the plain rule: 913 matches, 0 missed, 0 extra |
| A link that names no account stops only itself | Done for the named sites | `profile.php`, `/p/`, `/people/`, `/pages/`, `instagram.com/p/` |
| `?id=1` against `?id=2` and the host root; order; saved list | Done | Own pairs and the shared list |
| Tracking parameters make no difference | Not done: finding 1 | See finding 1 |
| New tests fail on the old code | Yes | The new list on the code before the fix: 34 `covers` rows, 10 `hits` rows and 35 discovery rows wrong |
| No repeated migration number; old report unchanged | Done | Checked on the merged tree |

## Merge with today's `origin/main` (ce05c6e89)

One conflict: `apps/admin/test/db/harness.ts`, from e75d7fa89 (pxrep). "Keep both", as the hand-over says, breaks the file when done line by line, because git shares the closing lines of the two functions. Do this:
1. Keep `pxrepMigrations()` whole. After its `.filter` line it needs its own `.sort()`, its `.map(...)` line and `}`. Then put `optoutP1Migrations()` after it.
2. In `open()`, keep the `pxrepMigrations()` loop, then the `if (... optout_url_key ...)` block.

With that, the merged tree works: all 140 migrations apply and none of main's newer ones redefines a function of this one. The number sorts before main's last two; staging applies each file once by name, so that is fine.

## Tests I ran

- **SQL:** 10 opt-out files pass on a database built from the merged migrations. Main's own coverage and takedown follow-up tests: 1,943 pass.
- **Python:** discovery rule and basics with the SQL comparison; writer, trends and takedown (some skipped, they need a database address); ingest 255; vendor import 17; own import 23; Google Maps 16; venue crawl; AllEvents; Meetup. All pass.
- **TypeScript:** opt-out 190 pass; Ask 61 pass, 1 old failure; admin database tests 105 pass; typecheck and lint of api, agents and admin pass.
- **Containers:** the rule loads in the ingest image with the folders mounted as each `run.sh` mounts them. No job was run.
- **Not run:** the Nairobi listings tests, and a real discovery tick.

## What existing users see

Opt-outs that did nothing until now start to work when this lands, so some listings can be hidden on the next tick. That is intended, and the hand-over says so.
