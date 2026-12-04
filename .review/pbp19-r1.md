Round: 1
Findings: 6
Blockers: 0
Majors: 0
1. [minor] ops/tools/opscheck.py:528 The personal-data check on the five listed files reads the file line by line. A phone number split across two lines inside a quoted multi-line field (for example `"call 0712` / `345 678"`) is missed. The same text in a SPECS file is caught, because the SPECS check reads whole field values and the phone pattern's `[\s-]?` matches a line break. Suggested fix: read the file with `csv.reader` and run `personal_data_problems` on every field of every row, header included (or run it on the whole file text as well as per line), and add a test with a multi-line quoted field.
2. [minor] ops/tools/opscheck.py:528 A listed path that cannot be read stops `validate` with a Python traceback instead of a problem line: a broken symlink (FileNotFoundError), a folder named like the file, or a file that is not UTF-8 (UnicodeDecodeError). It fails closed (non-zero exit), so nothing slips through, but the message is confusing. The non-UTF-8 crash is the same as for SPECS files today. Suggested fix: catch OSError and UnicodeDecodeError around the read and add `"{rel}: cannot be read as UTF-8 text"` to the problems.
3. [minor] ops/tools/opscheck.py:525 (was there before this change) `root.rglob("*.csv")` matches the suffix case-sensitively, so `goodfor/lexicon.CSV` or any `*.CSV` under `ops/` is neither reported as unknown nor read for personal data. Not caused by this diff, but it is a way round the unknown-CSV rule this row owns. Suggested fix: walk `root.rglob("*")` and test `p.suffix.lower() == ".csv"`, then treat a listed name in the wrong case as unknown.
4. [low] ops/tools/opscheck.py:528 The line scan also reads link columns, which the SPECS check skips. That is stricter, so it is safe, but a future `source-register.csv` whose links hold an `@` or a phone-shaped number could fail with a false positive. Suggested fix: note it in the comment so the row that adds the file knows to move it into SPECS with its `urls` set.
5. [low] ops/tools/opscheck.py:543 The summary line still says `{len(SPECS)} data files checked`; listed files that are present and were read are not counted. Suggested fix: count them, or leave as is.
6. [low] (outside this diff) `oracle/pex04-seeds1-mac` is an older, separate pex04 attempt. Its `opscheck.py` edit does not touch the lines this row changes, so there is no keep-both conflict with pbp19. But `main` already holds the reviewed pex04 version (`EVENT_FEEDS` with `university`, the stricter `_check_event_feeds` with `_bare_url`). Merging `oracle/pex04-seeds1-mac` with "keep both" would define `EVENT_FEEDS` and `_check_event_feeds` twice; Python keeps the later one, which could silently swap in the weaker check, and `event-feeds.csv` would be an add/add conflict. Suggested fix: do not merge `oracle/pex04-seeds1-mac`; retire it.
Tests: pass
Verdict: minors only

## Notes

Round earned (decision 144 (6)): yes. The plan row's "Done when" names a test per edge case and the build has one for each (listed file there or missing, file on neither list, planted phone, real `ops/` passes). The builder pasted `Ran 133 tests` / `OK` and the `validate` line. The ops package has no lint or typecheck setup, and the hand-over says so. The self-check with known limits is there.

Findings 1 to 4 were confirmed with a scratch probe in a temp copy of `ops/` (made-up rows, nothing committed):
- multi-line quoted phone in `goodfor/lexicon.csv`: `validate` exit 0, `OK ... 0 problem(s)` (finding 1)
- a Latin-1 byte, a UTF-16 file, a broken symlink at a listed path: `UnicodeDecodeError` / `FileNotFoundError` traceback (finding 2)
- `goodfor/lexicon.CSV` holding a phone: exit 0, not reported (finding 3)
- `https://example.org/u/abc@def.ghi` in `sources/source-register.csv`: fails as an email (finding 4)
- also checked, and caught as they should be: UTF-8 BOM plus phone, `+254 712 345 678`, `254712345678`, CRLF plus email, phone in the header line, `goodfor/Lexicon.csv` (unknown CSV), `sources/lexicon.csv` (unknown CSV).

Look-for answers:
1. Scope: only the unknown-CSV branch of `cmd_validate` and a new `SELF_CHECKED` tuple; the message text gains "or SELF_CHECKED". No data file added. Nothing extra.
2. Personal-data check: same `PHONE` and `EMAIL` patterns as SPECS files, applied to raw lines. Header line, BOM, CRLF and quoted single-line fields are caught. Multi-line fields are missed (finding 1). Non-UTF-8 crashes, fails closed (finding 2). Link columns are read too, so it is stricter than SPECS (finding 4).
3. Path matching: exact POSIX paths relative to `ops/`. Same name in another folder fails; a different-case name fails; a `.CSV` suffix is never seen at all (finding 3, older than this change). A symlink at a listed path is followed and read; a broken one crashes (finding 2).
4. Tests: they test the change, on a temp copy of `ops/`, with made-up rows (`0712 345 678`, `someone@example.com`). Gaps: no multi-line field, no unreadable file, one phone format only.
5. pex04: `main` (23b835a) holds what `oracle/pex04` holds for `event-feeds.csv` and `opscheck.py`; the only difference is the later pex05 activities code. The clone here is shallow, so the builder's commit id 2064bc0 could not be traced beyond being the graft root. `oracle/pex04-seeds1-mac` does not overlap pbp19's lines, but it is a risk on its own (finding 6).
6. No secrets, client data, real people's details or hard-coded paths in the diff. No `main` change: `main` is still 23b835a, the base of this build.
