# Check of the opt-out merge

Blockers: 0
Majors: 1
Minors: 2
Tests: pass (3 tests fail, the same 3 as on main; one more failed once by chance, see "Tests")
Verdict: not ready to land until finding 1 is fixed or Nilay accepts it

- Checked: `claude/optout-merge-uiu21d` at `30991a80d`, against `oracle/optout-land` at `b8bd393e7` and main.
- Main merged locally: `1a34c5bd4`, no conflict. All suites below ran on this merge.
- Main then moved to `6a3333550` (pt3a). I merged that too. `STATUS.md` conflicts (two lists of notes, keep both sides); no code conflicts. I ran the tests it could affect again.
- No merge was pushed. No code was changed. No source was switched on or off, by the branch or by me.

This report describes gaps in general words only, because the repository can be read by others.

## Is everything that was blocked still blocked?

I made 120,000 pairs of an opt-out and a link, with made-up sites, and asked the old and the new code the same question.

| Compared with | Python jobs | Ask (TypeScript) | Database (2,100 of the pairs) |
|---|---|---|---|
| `optout-land` | yes, but for finding 2 | yes, but for finding 2 | yes |
| main | **no in discovery and the venue crawl** (finding 1); yes in the importers | **no** (finding 1) | yes |

- **Main's own additions are still there:** the Luma organiser rule, `lu.ma` as `luma.com`, and the social sites.
- **The copies agree.** Python and the database gave the same answer on all 2,100 pairs. Python and TypeScript differed on 233 of about 94,000. All 233 come from a blank or hidden mark in a pasted link, which my test script and the saved list tidy differently. Main's Ask stopped 42 of those; in all 42 the opt-out has a parameter, so they belong to finding 1.
- **Not counted as losses:**
  - Another value of `id` and the like is another page. That is the hand-over's "Please decide" point, and I agree with it.
  - The importers no longer stop a page whose name only begins the same.
  - A handle typed as a link that names no account stops only that link.
  - A few Threads addresses that do not exist there, as the hand-over says.
  - The good-for check no longer matches links with a backslash; the table refuses to store those.

## Findings

1. **[major] An opt-out typed with a parameter the rule does not know covers less than on main.**
   - **Where:** `services/discovery/src/discovery/optout_link.py:177-180`, `services/agents/src/live/opt-out.ts:77-82`. The database has the same rule (`20261223220000_optout_p1_01_link_rule.sql:251-259`), but main's older database check did not stop these either.
   - **What happens:** main's discovery list and Ask ignored every parameter. Now a parameter that is not on the tracking or language list makes the opt-out narrower in two ways:
     - the same page is not stopped when the link carries a different unknown parameter, even though no value differs;
     - pages below the opted-out page are not stopped. For a front page, that is the rest of the site.
   - **Why it matters:** a venue that asks to be left out, with a link copied from an app or a mail, can still be read and shown. Staff get no sign of it.
   - **Not only another `id`:** the hand-over says that is the one thing main blocked and the branch does not. This is wider. `.handover/optout-fix1.md` (lines 73 to 82) did list part of it as Nilay's to overturn, but the newer note does not carry it over.
   - **Not from this merge:** `optout-land` has it too, and more of it. The merge already closed part.
   - **Suggested fix, not tried:** let only the parameters that name one thing (`id`, `fbid` and the others already listed) narrow an opt-out. Any other parameter should not narrow it, on the page or below it. Some tests expect today's answer and would change. If the narrower reading is wanted, Nilay should accept it in those words, and the console should warn staff when an opt-out has such a parameter.

2. **[minor] The old Facebook event address, opted out with no event number.** `optout_link.py:134-139` and its twins. Such an opt-out no longer stops the same address with a number. `optout-land` and main both did. It is rare, and the opt-out does not say which event is meant. The fix for finding 1 would probably close it.

3. **[minor] Older reports list open gaps in the rule.** `.review/optout-lastchk.md` and some older hand-overs come in with this branch. The hand-over says so too. The brief calls the repository public; `CLAUDE.md` calls it private. The orchestrator should decide whether they land.

## Please decide

- **Finding 1:** fix it, or accept that an opt-out with an unknown parameter covers only that page. My advice is to fix it: the rule itself says it may block a little more, never less.
- **Another `id` is another page:** keep it as the branch has it.

## Tests

On throwaway local databases built from all migrations, one per suite. The time was 21:20 to 21:40 in Nairobi.

On the merge with main `1a34c5bd4`:

```
discovery, all, with Postgres:   2514 passed, 1 skipped
ingest, all, with Postgres:      1162 passed
vendor-import, all:              101 passed
own-import, all:                 64 passed, 3 skipped (the 3 passed one by one with a made-up founder)
gmaps, all:                      273 passed
venue-crawl, all:                185 passed
allevents, all:                  37 passed
meetup, all:                     1 failed, 75 passed, 1 skipped
nairobi_listings, all:           1 failed, 68 passed
venue-events, all:               49 passed
agents, all (30 s limit):        Test Files 52 passed (52), Tests 2653 passed (2653)
admin unit:                      Test Files 16 passed (16), Tests 129 passed (129)
admin database:                  Test Files 8 passed (8), Tests 156 passed (156)
SQL, all 71 files:               5740 ok, 0 not ok (opt-out links 78 of 78)
```

API main suite, in six parts (145 files):

```
part 1: Tests 332 passed | 1 expected fail (333)
part 2: Tests 282 passed (282)
part 3: Tests 2 failed | 258 passed | 5 expected fail (265); run again: 260 passed | 5 expected fail (265)
part 4: Tests 1 failed | 353 passed | 4 expected fail (358)
part 5: Tests 280 passed (280)
part 6: Tests 378 passed (378)
```

API modules, each with its own settings:

```
ask:              Tests 119 passed (119)
whatsapp:         Tests 82 passed (82)
whatsapp offline: Tests 29 passed (29), with a database for its SQL test
takes:            Tests 143 passed (143)
seen:             Tests 20 passed (20)
freshness:        Tests 20 passed (20)
editorial:        Tests 6 passed (6)
advisory:         Tests 39 passed (39)
consents:         Tests 31 passed (31)
```

On the merge with main `6a3333550`:

```
SQL, all 72 files:               5763 ok, 0 not ok
ask:                             Tests 119 passed (119)
API guests folder:               Test Files 10 passed (10), Tests 152 passed (152)
ingest, all, with Postgres:      1160 passed
discovery, three opt-out files:  759 passed
API type check:                  pass
```

Type checks and lint pass for API, agents and admin. `ruff` passes for own-import, vendor-import and gmaps. Ingest has one long line (`tests/test_wikiviews_db.py:193`), which is main's.

**Failures, none from this branch:**

- `plans-late-close.test.ts`, "a vote that lands before the worker's lock look does not put it off": alone, it fails 2 times out of 2 on the merge and 2 out of 2 on main. This is the known evening failure.
- meetup `test_purge_source_before_the_first_run_stops_it` and nairobi_listings `test_resting_host_is_not_asked`: both fail on main too.
- `guest-pitch-ask.test.ts` failed once and passed on the next two runs. The test forbids "123" in the answer, and a made-up place got a random name with those digits. The second failure follows from the first. The test is the same on main.

**Not run:** browser tests, a real discovery run, and the importers in their containers. The build of `services/whatsapp` fails on main and on the merge in the same way; this branch does not touch it.

## For landing

- The new migration has a lower number than some already on main. No later one redefines its functions. A database that ran the branch's older version of the file needs it run once more.
- No commit on the branch names a tool or a session.
