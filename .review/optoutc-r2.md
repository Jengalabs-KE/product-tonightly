Round: 2
Findings: 7
Blockers: 0
Majors: 1
1. [major] services/discovery/src/discovery/optout_link.py:38 (`_TRACKING`) and :130, services/agents/src/live/opt-out.ts:26 and :51, supabase/migrations/20261223220000_optout_p1_01_link_rule.sql:199 and :208 A Facebook link for a page without a user name still does nothing when it carries a parameter that is not on the longer list. Failing inputs, as url and as handle, against `https://www.facebook.com/profile.php?id=1000001`: the same link with `&__cft__[0]=AZW&__tn__=-UC` (added when a name is clicked or its link copied on facebook.com; Firefox strips these two for that reason), with `&locale=en_GB`, or with `&rdid=AbC&share_url=x` (from share links; I know these two from use, I found no page that lists them). Also `/people/Test-Rooftop/1000001/?rdid=AbC`, `instagram.com/p/Ab1/?img_index=1` and `instagram.com/reel/Ab1/?hl=en`, each against itself without the parameter. The discovery list on main stops all of these; the branch stops none, in Python or SQL (TypeScript uses the same rule). A place taken down this way is accepted again by `item_blocked` when it is offered with the plain link. Smallest fix: do not make the list longer, turn it round for the listed social sites. On a link there that names no account, keep only the parameters that name the thing (`id fbid story_fbid gid set v q u`) and drop every other one. I tried this in Python: the three profile inputs above are stopped, and `id=2000002` is still left alone. Do it in the three languages, with rows in the shared list.
2. [minor] same lines as finding 1. On other sites some ad and mail parameters are still missing: `?_gl=`, `?_ga=`, `?gclsrc=`, `?dclid=`, `?_hsenc=`, `?_hsmi=`, `?twclid=`, `?yclid=`. `https://venue.example/?_gl=1*abc` does not stop `https://venue.example/menu`; main's discovery list does. These are rarer than the ones now on the list. Fix: add them in the same change.
3. [minor] services/discovery/src/discovery/optout_link.py:41 (`_MOBILE`) Round 1's finding 2, still open: `https://web.facebook.com/testrooftop` does not stop `https://www.facebook.com/testrooftop`. New input: `https://mbasic.facebook.com/profile.php?id=1000001` does not stop the `www.` copy. Main misses the first one too. Fix: compare any subdomain of a listed social site as the site.
4. [minor] services/discovery/src/discovery/optout_link.py:46 (`NO_ACCOUNT`) Round 1's finding 3, still open: the handle `https://www.youtube.com/channel/UC123/` misses `https://www.youtube.com/channel/UC123` and stops `instagram.com/channel`. Fix: add `youtube.com` with `channel c user watch shorts playlist`.
5. [minor] services/discovery/src/discovery/store.py:591 (`takedown`) and :676 Round 1's finding 4, still open by reading (this code was not changed; I did not run it again): the command drops the query, so `--url https://guide.example/?p=1` hides every listing with a link on that host. Same on main. Fix: use `link_covered` there.
6. [low] services/discovery/src/discovery/optout.py:112 Round 1's finding 5, still open: the handle `@discover` stops `tiktok.com/discover/test`. Same on main. Fix: skip path words there.
7. [low] services/discovery/src/discovery/optout_link.py:84 (`_host`) Round 1's finding 6, still open in the rule itself, Python and SQL: `https://m.www.venue.example/` does not cover `https://venue.example/`, and `/bar<U+200B>?utm_source=a` does not cover `/bar`. The discovery list does stop both, because it puts each entry through the rule twice. Fix: strip until nothing changes.
Tests: pass
Verdict: fix needed

Finding 1 is the same failure as round 1's major, with other parameters. The fix did what round 1 listed ("at least" these names). That list was too short: my own reading is that no list of names will be complete for Facebook, so the fix should name what counts.

## Round 1's major, repeated

| Input of round 1 (opt-out, then the link held) | Discovery list | SQL |
|---|---|---|
| `profile.php?id=1000001&mibextid=ZbWKwL`, plain link; url and handle | fixed | fixed |
| `profile.php?id=1000001&_rdc=1&_rdr`, plain link; url and handle | fixed | fixed |
| `venue.example/?gad_source=1&gbraid=0AAA`, `/` and `/menu` | fixed | fixed |
| `venue.example/?srsltid=x` and `?mc_cid=x`, `/menu` | fixed | fixed |
| `tickets.example/e/night-1?aff=oddtdtcreator`, no `aff` and another `aff` | fixed | fixed |
| Item takedown with `aff`, offered again under another `aff` | fixed (new test) | not asked there |
| Own 1: `m.facebook.com/profile.php?MIBEXTID=a&id=1000001&_rdr#`, link with `fbclid` | stopped | stopped |
| Own 2: `/e/night-1/?aff=a&aff=b&utm_source=c`, `www.` link with `?AFF=z` | stopped | stopped |
| Own 3: the Facebook links of finding 1 | **not stopped** | **not stopped** |

TypeScript passes the same shared rows. Kept apart, as they should be: `id=1000001` and `id=2000002`, `night-1` and `night-2` with one `aff`, `?p=1` and `?p=2`.

## Did the fix break anything

No. On 9,000 made-up links with the new names in capitals, escapes and odd shapes, Python, SQL and TypeScript gave the same key, and the same answer on 9,000 pairs. Adding a listed parameter never changed a key. Look-alikes (`site`, `affiliate`, `gads`) still count. `si` and `aff` now never count on any site: the safe side, and the hand-over says so.

## Merge with today's `origin/main` (ff1ab6e55)

One conflict, the same as in round 1: `apps/admin/test/db/harness.ts`. To resolve it:
1. Keep both functions whole. `pxrepMigrations()` needs its own `.sort()`, `.map((f) => readFileSync(join(MIGRATIONS, f), "utf8"));` and `}` after its `.filter` line; then comes `optoutP1Migrations()`.
2. In `open()`, keep the `pxrepMigrations()` loop, then the `if (... optout_url_key ...)` block.

I did exactly this in a scratch copy: all 140 migrations apply, no number is used twice, no migration on main with a later number redefines these functions, and the tests below pass on it.

## Tests I ran, on the merged copy

- **SQL:** opt-out 60, good-for 468, Wikipedia 23, own import 135, discovery takedown 8, takedown drill 175. All pass.
- **Python:** discovery rule, basics and takedown with the database; opt-out links in ingest 33, vendor import 17, own import 23, Google Maps 16 and venue crawl 14; AllEvents kill switch 13. All pass.
- **TypeScript:** agents opt-out 228, Ask `ask` and `optout-signs` 48, console database tests 154. All pass. Typecheck and lint of agents and admin pass.
- **Not run:** Ask `level1.test.ts` (round 1's old failure), the other scrapers, a real discovery tick, any full suite.
