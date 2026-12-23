# pxanyage-chk2: check of fix 1 for the age rule

Status: finished
Ran as: opus, effort high

## Result

Blockers 0, majors 2, minors 6. Tests: pass for this change; the four failures are the same on plain main.
The four majors from the last check are closed. Nobody is asked an age and a missing answer blocks nothing.
Two places still show or offer 18+ places to someone who said they are under 18:

1. The "a table freed up" message, for an alert set before the switch was turned on. Main sends it too.
2. The phone's Today and Explore keep the 18+ places already on screen until a pull down or a restart.

The full report is in `.review/pxanyage-chk2.md`.

Checked `origin/claude/pxanyage-fix1-zxiatz` at `0a134af7b4481a0ebb63decdf3b439e40063bee2` with `origin/main` at `dfcf13d558949c4a5bbc53c42624fea6856f4dc2`. The branch already holds that main. The merge was not pushed.

## What changed

Only `.review/pxanyage-chk2.md` and this file. No product code.

## Tests run

```
API, all files, in 3 parts  635 passed, 1 expected fail (636) | 1 failed, 645 passed, 9 expected fail (655) | 694 passed (694)
API modules                 advisory 39 of 39, consents 31 of 31, editorial 6 of 6, freshness 20 of 20,
                            whatsapp offline 20 passed and 9 skipped (29), whatsapp 82 of 82, ask 124 of 124,
                            takes 143 of 143, seen 20 of 20
contracts                   Tests  365 passed (365)
huddle engine               Tests  273 passed (273)
fixtures                    Tests  37 passed (37)
ranking                     Tests  353 passed (353)
ranking, database           Tests  137 passed (137)
notify                      Tests  278 passed (278)
notify, database            Tests  116 passed (116)
WhatsApp service            Tests  870 passed (870)
agents                      Tests  2384 passed (2384)
web, in 2 parts             1307 passed (1307) | 1250 passed (1250)
phone, in 2 parts           1 failed, 962 passed (963) | 1185 passed, 2 skipped (1187)
site                        tests 26, pass 26, fail 0
store listing               Tests  73 passed (73)
SQL                         supabase/tests 5718 checks, 0 failed; ranking 299, 2 failed; notify 27, 0 failed
web first screens           63 measured, 0 over 300.0 KB; biggest /me at 299.8 KB
web first screens, main     63 measured, 0 over 300.0 KB; biggest /me at 299.9 KB
```

Type checks pass on all 12 packages checked. Lint passes on the changed files.

## Done when

- The four majors are closed: **yes**.
- Someone who said they are under 18 is never shown or offered 18+ places anywhere: **not fully**, majors 1 and 2 in the report.
- Nobody is asked an age: **yes**.
- A missing answer blocks nothing: **yes**.
- Nothing else broke: **yes**. Every failure was run on plain main and fails there too.
- Tests of each changed package, all API modules with their own settings, type checks, web first-screen check: **run**.
- A page over its limit on plain main named apart: **none is over**.
- The sha of main: **above**.
- Report only, with counts and the tests line at the top: **done**.

## Known limits

- Web pages were checked with a stand-in API and phone screens in the test tool, not by hand on a device.
- The ranking database tests need a trigger from main switched off in a throwaway database.

## What is left

- A small fix for majors 1 and 2, and minor 1 with it (place search on a plan link). Then a short re-check of those places and landing.

## Founder said

Nothing was typed in this session.
