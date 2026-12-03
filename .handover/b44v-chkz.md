# Hand-over: b44v, part chkz (targeted check 3), attempt 2

Status: finished
Model: opus (claude-opus-5-5), effort: high
Branch: claude/b44v-chkz-a2-4bofp4 (base 9179a94, oracle/b44v after routes2)

## Result
Report: `.review/b44v-c3.md`. Check 3: Fixed 1, Still open 1, Tests pass.
- Round 3 major 1 (admin seed): fixed. The seed passes twice on a fresh database with all 50 migrations, and the second run adds nothing. The venue_page row has place_id, requested_by and venue_kind (`venue_page | t | t | remove_event`).
- Round 3 major 2 (staff cannot open claim documents): still open. Nothing on the branch closes it, and the merge of main does not either. Nilay still has to choose: build the signed-link action, or hide the documents method for now.
- New, low: the web e2e harness (apps/web/app/(venue)/_e2e/harness.ts:53) still mounts the venue routes a second time (harmless at run time). One stale doc comment in venues/index.ts.

## Tests
Route table 8/8. Venue suite 47/47. Admin seed passed twice. All ran on my own local databases.
I built those databases with a scratch copy of test-db.sh outside the repo. It leaves out one copied realtime policy line that calls `private.*` (the brief's workaround).
Not run: the full API suite, admin unit and db tests, pgTAP, typecheck and lint, and the admin browser tests.

## Founder said

(nothing in this session)
