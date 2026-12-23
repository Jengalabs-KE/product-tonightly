# pt4-fix1: the friends' test cannot reach a real venue, fixes from review round 1

Status: finished. Not checked by a reviewer yet.
Model and effort: as set in the brief (effort medium). No helpers.
Branch: `claude/pt4-fix1-merge-review-qgsvqk`. It holds the pt4 build branch (`a7e420ed0`) with main up to `f58ce8595` merged in. No conflicts.
Migration: none. New setting: none. No server was touched.

## What changed

1. **Major: the web could still show a real venue's number after the switch.** Fixed. `TESTER_CODES` is now passed to the web service in `infra/staging/compose.yaml`. The web does not read it. It is there so that switching it replaces the web container, and the old page copies go with it. `test-staging.sh` asks Docker for the web service's fingerprint with the switch off and on, and fails if they are the same. The runbook has a new step: open a real place after the switch and look for the note.
2. **A refused link still carried the venue's address in a header.** Fixed. The checked answer is set aside before a refusal or an error.
3. **The clean-up of a venue's own words.** Post boxes and full dates stay. Web addresses with no "www", "@names", and numbers with long dashes or slashes go.
4. **`/health` with the database down.** An answer with no ids no longer asks the database, so it says "database: down" again.
5. **Privacy page (`docs/legal/19-tester-privacy-check.md`).** The notice, the table, line 24 and question 11 now say the buttons are hidden. The notice asks testers not to look a real place up and call it. **Nilay should read the new notice words.** The answer to question 11 stays Nilay's.
6. **Web night page.** At a real place or event it shows the test note, not "message or call the venue yourself". For an event it makes one extra read (`getEvent`).
7. **Phone, a place Tilly finds on the web.** With its link taken out there is no "Source" button, a tap does nothing, and the card says "The link is hidden in this test."
8. **A made-up venue with a number outside the reserved range.** With testers on, Tilly no longer offers it or drafts there. The runbook has a read-only count of such venues.
9. **Runbook.** It now says a clean start does not prove `.env.staging` holds no sender keys.

## Tests run

Only the changed files and those beside them, as the rules at the top of the brief ask. The full package suites named in the task line were not run: the merge session does that.

```
API: guard (unit and database), link-outs, route table         Tests  144 passed (144)
API: Tilly bookings, places and system (health)                Tests  23 passed (23)
API: agent when a plan moves, booking hand-offs                Tests  70 passed (70)
Web: night page, plan going back, stale page                   Tests  133 passed (133)
Phone: all of Ask, and the booking sheet                       Tests  405 passed | 2 skipped (407)
infra/staging/test-staging.sh                                  167 ok, 0 FAIL
Type checks: API, web, phone                                   no errors
Lint on the changed files                                      no errors
```

The database tests ran on throwaway databases built from all 145 migrations. The runbook's count was run on one of them: 0 with reserved contacts, 1 with a real-looking number, 1 with a real-looking site.

## Done when

The task's own lines:

- Main merged in: yes.
- The major fixed: yes in the settings, tested by the container's fingerprint. **Not run as a real deploy.**
- The minors, if small: all eight done.
- No setting changed on any server: yes.
- Type checks: yes. All tests of each changed package: no, see above.

## Known limits

- The switch was not tried with real containers. Runbook step 6 is the check, and gives the command to replace the web container by hand.
- A browser tab opened before the switch keeps what it shows until it is reloaded.
- The clean-up reads shapes, not meaning. It can hide harmless words, such as three prices split by slashes ("1500/2000/3000"). It can miss a number written in words or a web address with a rare ending.
- The limits in `.handover/pt4.md` still stand (maps and rides, typed chat, staff pages).

## What is left

- A review of this branch, then the merge session's full tests.
- On the server, after Nilay's yes: the runbook, steps 1 to 7.
- `scripts/db-start.sh` failed on this session's newer Docker, because its "is the network there" check reads a blank line as "wrong network". I made the network by hand and did not change the script.

## Founder said

Nothing.
