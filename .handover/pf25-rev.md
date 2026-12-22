# PF25 review hand-over

Status: finished

Model: opus. Effort: high.

Branch: claude/pf25-rev-b1z7mu, the one this session was assigned. It does not follow the branch name rule in CLAUDE.md; please rename it when you merge.

## What changed

Two documents only: `.review/pf25-r1.md` and this file. No code was changed. The local merge was not pushed.

## Result

13 findings: 0 blockers, 5 majors, 8 minors. Verdict: not ready to land.

The majors:
1. A venue's yes during a desk hold is stored, but the desk console never shows it. At the hard stop the table is given up and the organiser reads that the venue did not confirm.
2. "Put back" switches the booking agent on again.
3. The desk can confirm a table while the group is voting again.
4. A held booking that failed to send has no hard stop, so it never ends.
5. After a change of organiser, a `no_reply` booking can be confirmed under the old name with nobody told.

## Tests run

Run on a local merge of main (8bc1b019), pf25 (381da4b6) and pf23 (24d11626), with a local database.

```
API part 1:      Tests  1 failed | 403 passed | 1 expected fail (405)   (includes pf25-booking-handoffs)
API part 2:      Tests  442 passed | 9 expected fail (451)
API part 3:      Tests  536 passed (536)
sign-in, alone:  Tests  29 passed (29)
admin (unit and database): Test Files 17 passed (17), Tests 245 passed (245)
contracts:       Tests  278 passed (278)
agents:          Tests  2163 passed (2163)
notify:          Tests  268 passed (268)
web, plan:       Tests  377 passed (377)
phone, plan:     Tests  146 passed | 2 skipped (148)
main's API on the new database: Tests  40 passed (40)
lint and typecheck: Tasks: 13 successful, 13 total
```

The one failure is a sign-in test. It passed alone on the merge and on main, and pf25 does not touch sign-in. I also ran 26 throw-away probes; they are not committed.

## Done when

| Line | Met |
| --- | --- |
| Read `.handover/pf25.md` and only the diff, on a local merge | Yes |
| Two desks; desk against organiser; desk against the agent's send | Yes, run |
| Take over, put back, confirm on a cancelled, past or confirmed plan | Yes. Cancelled and confirmed were run. "Happened" and "expired" share the cancelled check, by reading. |
| Venue reply or STOP while held | Yes, run (findings 1, 9) |
| 2 hour hard stop | Yes, run (findings 1, 4) |
| Organiser leaves twice, new one leaves, nobody left | Yes, run |
| Removed or blocked member | Suspended was run. Removed and blocked by reading (finding 12). |
| Who can call the functions and read the table | Yes. Grants were queried and the admin database tests cover member and staff reads. |
| Shown confirmed with no venue yes | Yes, none found |
| Old phone app with the new API | By reading (finding 8) |
| API before migration, migration before API | Yes, run (finding 11) |
| `db-apply.sh` order with B21 | Yes, run twice |
| `.review/pf25-r1.md` written | Yes |

## Known limits

- pf23 is not on main yet. If it changes before it lands, the merge should be checked again.
- The desk console was checked by code and database tests, not in a browser. The phone screens were not seen by eye.
- `scripts/db-start.sh` fails on a fresh machine with Docker 29, because it misreads a missing network. I made the network by hand. Not part of pf25.

## What is left

- Fix majors 1 to 5, with a test for each, then a second review round on the fixes only.
- Nilay to decide how an organiser answers the desk's question (finding 7).
- Deploy order: migration, then API, then console.
