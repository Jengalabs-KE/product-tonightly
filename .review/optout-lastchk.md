Round: last check
Findings: 9
Blockers: 0
Majors: 0
Minors: 9 (6 left from the check before, 3 new; 4 are the same on main)
Tests: pass (3 tests fail, the same 3 as on main; time-outs and one failure that did not come back are under "Tests")
Verdict: ready to land

- Checked: `claude/optout-last-fixes-gfdzyn` at `0df969894`.
- Main merged: `90af6932a` (the branch already holds it, so nothing to merge). While I worked main moved to `936f6ee3e`. I merged that too, in a scratch copy: no conflict, and no file is changed on both sides.
- Nothing was changed in the code, and the merges were not pushed.

## The one major: closed

The check before named one major: a Facebook or Instagram link for a page without a user name did nothing as an opt-out when it carried a parameter our list did not know.

| Link of the check before, against the plain link | Discovery list | SQL | TypeScript |
|---|---|---|---|
| `profile.php?id=...` with `__cft__[0]` and `__tn__`; as url and as handle | stops | stops | stops |
| the same with `locale`; as url and as handle | stops | stops | stops |
| the same with `rdid` and `share_url`; as url and as handle | stops | stops | stops |
| `/people/<name>/<id>/?rdid=` | stops | stops | stops |
| `instagram.com/p/<post>/?img_index=` and `/reel/<post>/?hl=` | stops | stops | stops |
| another `id`, another person or another post | left alone | left alone | left alone |
| a place taken down this way, offered again with the plain link | refused | not asked there | not asked there |

I also tried 26 links as people paste them (events, groups, shares, watch, photos, TikTok, X, Threads). On the listed social sites the fix now stops the plain link in all but the cases of finding 1.

## The three languages agree

I made 20,000 links and 20,000 pairs, with capitals, escapes, odd hosts, `..`, hidden marks and look-alike parameters.

- Key of each link: Python, SQL and TypeScript the same on 20,000 of 20,000.
- "Does this opt-out cover that link?": the same on 20,000 of 20,000.
- The importers' question (`link_hits` and `optout_link_hits`), Python against SQL: the same on 20,000 of 20,000.

## Did the fix break anything

No major. Against the version before the fix, on the same 20,000 pairs:

- 624 more are stopped, 1 fewer. The one is the odd case in finding 1.
- No link outside the social sites changed.
- The edited migration can be run again: over its old version it gives exactly the functions of a fresh build, rights included. The same holds when main's later steps are already in the database.

## Findings

New, from the last fix or this work:

1. [minor] `services/discovery/src/discovery/optout_link.py:42` and `:124`, with its twins in `opt-out.ts` and the migration. The short list of names is not right for every Facebook page. `v` and `set` can also be extras: `profile.php?id=1000001&v=info` does not stop the plain profile, and `photo/?fbid=5&set=a.6` does not stop `photo/?fbid=5`. Main's discovery list stops both. The other way, some names are missing: an old `event.php?eid=7` no longer covers `event.php?eid=7&v=wall`, and an old `photo.php?pid=5&id=1000001` now also stops `pid=6`. These are old or rare forms. Fix: when `id`, `fbid` or `story_fbid` is there, keep only those; add `eid` and `pid`.
2. [minor] `services/discovery/src/discovery/optout_link.py:49`. `threads.com`, where Threads now lives, is not a listed social site, though `fetch.py:55` knows it. The handle `@abc` does not stop `threads.com/@abc` (same on main), and a link pasted with `?xmt=` does not stop the plain one (main's discovery list does). Fix: add `threads.com` next to `threads.net` in the three languages.
3. [minor] `services/ingest/tests/test_optout_links.py:33` is 128 characters long, so `ruff` fails for ingest. It is from before the last fix. Ingest's lint already fails on main for another line (`test_wikiviews_db.py:193`). Fix: break the line.

Left from the check before. I ran each one again; all are still open, as the hand-over says:

4. [minor] Ad and mail parameters on other sites (`_gl`, `_ga`, `gclsrc`, `dclid`, `_hsenc`, `_hsmi`, `twclid`, `yclid`). Main's discovery list drops them.
5. [minor] `web.facebook.com` and `mbasic.facebook.com` are not read as `www.`. Same on main.
6. [minor] YouTube is not a listed social site, so a channel link given as a handle does not work. Same on main.
7. [minor] The takedown command drops the query (`store.py:626`), so a link with only a query on the front page hides the whole host. Same on main.
8. [low] The handle `@discover` stops `tiktok.com/discover/...`. Same on main.
9. [low] `m.www.` and a hidden mark at the end of a link are not read off in one go. The discovery list does stop `m.www.`, because it reads each entry twice.

The two known limits in the hand-over (`x.com/intent/user`, `groups/7/?multi_permalinks=`) are true. They stop more, never less, and I do not count them.

## Tests

On a throwaway local Supabase database built from all 140 migrations, one copy per suite.

On the merge with main `90af6932a`:

- **SQL, all 69 files:** 5,882 ok, 0 not ok. Opt-out links 70 of 70.
- **Python:** discovery 2,321 passed, 1 skipped; ingest 1162 passed; own import 64 passed, and its 3 database tests passed one by one, each on a fresh copy; vendor import 101 passed; Google Maps 273 passed; venue crawl 185 passed; AllEvents 37 passed.
- **Agents:** 2570 passed, 3 timed out at 5 seconds in `cost-map.test.ts` on this busy machine. That file alone with more time: 54 passed. It times out on main here too.
- **Console:** unit 125 passed, database 154 passed.
- **Ask (API):** 117 passed, 1 failed: `level1.test.ts`, "with every free host at its limit". It fails on main too.
- **Other API modules:** WhatsApp 71 passed, 2 failed (`order-and-crash.test.ts`, `webhook.test.ts`), the same 2 on main; takes 143 passed, seen 20 passed; advisory, consents, editorial and freshness pass.
- **Type checks and lint:** agents, console and API pass. `ruff` passes for own import, vendor import and Google Maps; ingest fails (finding 3).

On the merge with main `936f6ee3e` (it changes only API, web, contracts and notify code, so the Python, SQL and console results above still hold):

- **Type checks:** agents, console and API pass. Agents opt-out tests: 266 passed.
- **API, whole suite:** 1,802 passed, 10 expected failures, 0 failed, without `cost-map.test.ts`. That file runs the agents' `cost-map` test with a 5 second limit and timed out, as on main here; run on its own with more time, the agents' test gives 54 passed.
- **Ask:** 117 passed, 1 failed, the same `level1.test.ts` as on main.

One failure I could not repeat: in the whole API suite on the first merge, `plans-late-close.test.ts` failed once ("locks before it starts"). It passed in the whole suite on the newer merge, and then 3 times out of 3 on each of the two merges and on main. It works with times a few minutes from now, and the machine was busy. I did not prove the cause. This work changes no plan code: in the API it adds one Ask test only.

Not run: anything that needs `services/whatsapp` built: its build fails (two files outside its source folder), and this work does not touch that package; browser tests; a real discovery run.

## For landing

- The orchestrator can land it as it is. Main has moved past the branch's base, so it needs one merge with main; I tried it on `936f6ee3e` and there is no conflict.
- The conflict in `apps/admin/test/db/harness.ts` is already resolved on the branch, as the check before said: both functions are whole, and the opt-out step runs last.
- One new migration, `20261223220000_optout_p1_01_link_rule.sql`. Its number is lower than two steps already on main (`20261224000000`, `20261224000100`). That is fine: staging applies each file it has not seen by name, no later step redefines its functions, and running it after them gives the same functions. No number is used twice.
- The migration was edited in place. A database that already ran the older version, from the branch and not from main, needs this file run once more by hand.
- No commit on the branch names a tool or a session.
