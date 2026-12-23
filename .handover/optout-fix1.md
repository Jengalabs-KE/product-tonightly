Status: finished
Model and effort I ran as: opus (Opus 5.6), medium
What I did: merged main at 8b122059c. Made one opt-out rule in Python, SQL and TypeScript that stops what both old rules stopped.
A handle typed as a link that names no account stops only that link. A page opt-out keeps the parameters that name the page.

## Fixes

| # | Fixed how | Where | Tests |
|---|---|---|---|
| 1. Two rules | One spelling (`url_key`) for both sides, with main's list plus `m.`. The discovery list and the Ask have no rule of their own any more. The nightly check compares keys, so a backslash address is found | `services/discovery/src/discovery/optout_link.py:118`, `optout.py:82` and `:105`; migration lines 23 to 270, nightly check 366; `services/agents/src/live/opt-out.ts:42` | `test_key`, `test_covers`, `test_hits`, `test_the_sql_rule_gives_the_same_answers`, `..._on_made_up_links`; `opt-out-shared.test.ts`; `optout_p1_links_test.sql` ("a backslash for the slash", "the link we hold has the backslash") |
| 2. Handle typed as a link | `profile.php`, `/p/`, `/people/`, `/pages/` and similar words name no account. Such a link is compared by the url rule. The discovery list keeps it as a url | `optout_link.py:44`, `:164`, `:196`; `optout.py:41`, `:82`; migration 148 and 242 | `test_a_handle_typed_as_a_link_that_names_no_account`, `test_the_words_that_name_no_account_are_the_shared_ones`, the `handle` rows of the shared list, `optout_p1_links_test.sql` |
| 3. Query dropped | The saved entry keeps its parameters. With one: only pages with that parameter and value. Without: the page with any | `optout_link.py:105` and `:136`; `optout.py:82`; migration 166 and 226; `opt-out.ts:56` | `test_the_saved_discovery_list_gives_the_shared_answers`, `test_an_old_saved_list_blocks_as_before`, "a parameter that names the page" in `opt-out-shared.test.ts` |

On the new shared list, the branch's old rule missed 34 opt-outs that must stop, and stopped 6 links it must not. I counted that after writing the fix, not before: the rule and its tests were written together, so there is one code commit for the three findings, not three.

Files changed (outside the merge of main):
- `services/discovery/src/discovery/optout.py`, `optout_link.py`, `README.md`; `tests/test_optout_link.py`, `tests/fixtures/optout_links.json`
- `services/agents/src/live/opt-out.ts`; `services/agents/test/opt-out-shared.test.ts` (new)
- `apps/api/src/modules/ask/runtime.ts` (now the same as main's)
- `supabase/migrations/20261223220000_optout_p1_01_link_rule.sql` (renamed and edited), `supabase/tests/optout_p1_links_test.sql`, `supabase/README.md`
- `.handover/optout-fix1.md`, `.handover/optout-p1.md` (only the migration's file name)

Wiring files touched: the migration above. `apps/admin/test/db/harness.ts` needed no change: it finds the file by name.

## Tests run and result

All through the heavy gate, except the SQL re-run of three files and the database builds.

- `pytest tests/test_optout_link.py tests/test_basics.py tests/test_store_freshness_takedown.py` (discovery, with the SQL comparison): `469 passed in 9.32s`
- `pytest tests/test_adapters.py test_seedprobe.py test_social_ig.py test_trends.py test_writer.py` (discovery): `187 passed, 22 skipped in 16.80s` (the skipped ones need a database address)
- `pytest tests/test_optout_links.py`: gmaps `16 passed`, vendor import `17 passed`, own import `23 passed`, venue crawl `14 passed`
- Ingest, `test_optout_links.py test_wikiviews.py test_commons.py`: `255 passed in 1.66s`
- AllEvents, `tests/test_kill_switch.py`: 13 dots, exit 0
- Meetup, `test_gate.py test_hide_blocked.py`: `27 passed, 1 skipped`
- Nairobi listings, `test_gate.py`: `1 failed, 15 passed`. The failure is `test_resting_host_is_not_asked`, on the brief's list of old failures
- `supabase test db`, 12 files on a database built from all 134 migrations: `Files=12, Tests=3074 ... Result: PASS`. The files: optout_p1_links, good-for, TikTok, Wikipedia, things to do, takedown drill, YouTube, retention, search trends, place photos, coverage, purge guard. There is no own-import file in `supabase/tests`
- `apps/api`, `vitest run` on `ask.test`, `level1.test`, `optout-signs`: `Tests 1 failed | 61 passed (62)`. The failure is "with every free host at its limit", on the brief's list of old failures
- `services/agents`, `vitest run test/opt-out.test.ts test/opt-out-shared.test.ts`: `Tests 190 passed (190)`
- `apps/admin`, `vitest run --project db` on actions, review-fixes, rights: `Tests 103 passed (103)`
- `turbo run typecheck lint` for api, agents, admin: `Tasks: 9 successful, 9 total`

Main's tests (`optout-signs.test.ts`, `opt-out.test.ts`, main's cases in `test_basics.py`) pass unchanged. None had to change for finding 3, because `ref` now counts as a tracking parameter.

## Self-check against the brief

- **No conflict, or only from later main commits:** `git merge-tree` against today's `origin/main` (0b845c70b) shows one conflict, in `apps/admin/test/db/harness.ts`. It comes from e75d7fa89 (pxrep), which is after 8b122059c. Both sides add a function and a line at the same spot: keep both.
- **Every spelling, three languages:** the shared list has all the named spellings; Python, SQL and TypeScript pass it. Python and SQL also agree on 5,000 made-up pairs (20,000 in an earlier run).
- **Links that name no account:** in the shared list, `norm_handle` and `optout_p1_links_test.sql`.
- **`?id=1` against `?id=2` and the host root, order, tracking, saved list:** tested in all three languages.
- **A longer name is another account:** the old cases pass.
- **No two migrations share a number:** no repeated prefix here, and 20261223220000 is free on today's main.
- **`.review/optout-r1.md`:** unchanged.

## Choices to check

- **`ref` is a tracking parameter.** Main's tests need `/bar/?ref=1` to stop `/bar`. So an opt-out of `?ref=1` also stops `?ref=2`.
- **On an account link of a social site no parameter counts.** Otherwise `instagram.com/abc/?hl=en`, which main stops, would have got through. This also closes minor 5.
- **`id=*` means any id,** so that opt-out stops the page with any parameter.
- **Any port is dropped,** as on main. The branch kept other ports than 80 and 443.
- **Cases of the branch's own list that I changed:** `/story` now stops `/story?id=7`; keys are in lower case and without a port.
- **Good-for keeps its own meaning:** the exact page only, and another port is another page. Its README and main's tests say so, and an opt-out there deletes rows.

Known limits:
- Good-for: an opt-out without a parameter does not match a link with one. That was so before.
- `discovery takedown --url` still drops the query when it hides listings at once, so `--url https://host/?p=1` hides the whole host. The opt-out it saves is narrow. I left the command alone: the review does not name it.
- A handle opt-out of `facebook.com/profile.php` with no id stops every `profile.php` link, as a url opt-out without a parameter does.
- A discovery list saved earlier may hold the word `profile.php` as a handle. It still blocks every such page, as before, because the id was lost. The list in the repository is empty.
- One place costs about 3.5 ms with 300 ordinary opt-outs. Opt-outs with accents, escapes or very short paths skip the quick look and cost about 0.1 ms each. The nightly check took 2.4 s for 6,000 places and 300 opt-outs.
- No importer was run in its container. The rule uses the standard library only.
- Minors 4, 6, 7 and 8 are not touched.

## What is left or risky

**This is the one place where less is stopped than on main. Nilay can overturn it.** An opt-out typed with a parameter that is not tracking now stops only that page:

| Opt-out | Main also stops | Now |
|---|---|---|
| `facebook.com/profile.php?id=1` | every `profile.php` page | only `id=1` |
| `https://host/page?id=1` | `/page`, `/page?id=2`, `/page/menu` | only `/page` with `id=1` |
| `https://host/?p=1` | the whole host | only `/?p=1` |
| `https://host/?lang=en` | the whole host | only `/?lang=en` |

The last row is the risky one: staff who paste a venue's home page with a language parameter stop only that address. To stop a whole site, use a domain opt-out.

**When this goes live,** opt-outs that did nothing until now start to work at once: listings can be hidden on the next discovery tick.

## Founder said

- 2026-12-23 08:03 EAT, typed in this session and signed "Orchestrator": "Orchestrator: main has taken migration number 20261223170000 (pxrep_02). Use 20261223220000 for the optout migration instead: git mv, and update every mention. This number is reserved for you."
  - What I changed because of it: the migration is `20261223220000_optout_p1_01_link_rule.sql`, not the `20261223170000` the brief names.
