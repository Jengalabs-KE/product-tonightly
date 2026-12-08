# Hand-over: ps112 rev2 (review round 2)

Status: finished
Model and effort: Opus 5.5 (claude-opus-5-5), effort high
Branch: claude/ps112-rev2-a1-yekufg, based on oracle/ps112 at f94a844

What I did: reviewed the fix diff 527ba6b6..f94a844f and `.handover/ps112-fix1.md`, probed it with a throwaway
test file of fake hosts (deleted, not committed), ran the targeted tests, wrote `.review/ps112-r2.md`.

Round 1 major: fixed. 404 for 20 places stops after 3 with nothing final and a rerun resends; our server down plus
401 spares writes only `host_error`; 200 with an error body, empty choices or HTML is `host_error`; the spare cap
holds; no key or response body is written or logged; 429/5xx and real `bad_json` unchanged.

Result: 4 findings, 0 blockers, 1 major, 2 minor, 1 low. Tests: pass (166 passed). Verdict: fix needed.
The major is new and comes from the fix: three places a host always refuses (a 4xx for that text only) end up "in a
row" once the places between them are answered (skipped places do not reset the count), and then every night stops
at the third one, so nothing after it is ever sent. Confirmed with a probe over six nights.

Files changed: .review/ps112-r2.md (new), .handover/ps112-rev2.md (new). No code changed.

## Founder said

Nothing.
