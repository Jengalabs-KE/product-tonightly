# pf22-rev: independent review of PF22

Status: finished

- Model: opus. Effort: high.
- Result: 0 blockers, 4 majors, 13 minors. Not ready to land. Report: `.review/pf22-r1.md`.

## What changed

Two files added: this one and the report. No product code was changed. The local merge was not pushed.

## The four majors

1. Two people who reported the same thing cannot both delete their accounts while the reports are open.
2. A safety concern is dropped if the person's earlier report was decided in the last 24 hours, and the screen says we have it.
3. The staff Moderation page does not put safety first and stops at 200 rows without saying so.
4. After the merge, `/plans/[planId]/booking` is 300.2 KB (limit 300.0), so the web test command fails. Main alone is 299.3 KB.

## Tests run (on the local merge)

```
packages/contracts    Test Files  20 passed (20)      Tests  286 passed (286)
apps/api (3 parts)    Test Files  121 passed (121)    Tests  1383 passed | 10 expected fail (1393)
apps/web              Test Files  97 passed (97)      Tests  1708 passed (1708)
apps/web page weight  First screens: 57 measured, 1 over 300.0 KB
apps/admin unit       Test Files  9 passed (9)        Tests  93 passed (93)
apps/admin db         Test Files  8 passed (8)        Tests  148 passed (148)
admin claims          unit 33 passed (33)             db 9 passed (9)
admin collections     unit 38 passed (38)
apps/mobile           Test Files  1 failed | 104 passed (105)   Tests  1 failed | 1713 passed | 2 skipped (1716)
  seen.test.tsx alone                                 Tests  19 passed (19)
f03-report-claim      8 passed
```

The phone failure is in a file this row does not touch. It failed on a busy machine and passed when run alone.

## Done when

| Line | State |
|---|---|
| Reviewed on a local merge, not pushed | Yes. One import conflict in `data-rules.ts`; I kept both lines. |
| Floods and races on both routes | Yes, run. |
| Signed out, guest, suspended, blocked | Yes, run. "Blocked" was tested as suspended and as waiting for deletion. |
| Hidden, merged, switched-off listings | Hidden, removed and not-yet-listed were run. A merged place is hidden, so it was not run separately. |
| Can a claim give access without staff | No way found. |
| Who can read reports, notes, claimants | Yes, run for five kinds of account. |
| Script or tracking address shown to staff | Yes, from the code; the console was not opened in a browser. |
| Account deletion and data export | Yes, run. Major 1 came from this. |
| Odd ticket links | Yes, run with the web's and the phone's address code. |
| API not yet deployed | Yes, from the code. |
| Every sentence on screen true | Checked. Findings 2, 10, 11, 12, 16 and 17. |
| Changed tests and those beside them | Yes, with a local database. |
| `.review/pf22-r1.md` written | Yes. |

## Known limits

- Findings marked "read" in the report were not run. The effect on the discovery service (finding 16) is one of them.
- Not run: `services/notify`, the admin collections database tests, the other browser specs, the phone app on a device.
- `scripts/db-start.sh` failed to create its Docker network here, as the build hand-over says. I made the network by hand.

## What is left

- Fix findings 1 to 4, then a second review round. Finding 1 needs a migration.
- Resolve the import conflict when landing.
