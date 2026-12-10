# Hand-over: plg3s2b chk2 (targeted check after round 2), attempt 1

Status: finished
Model: opus, effort: high
Branch: claude/plg3s2b-chk2-a1-6oirux (base oracle/plg3s2b at 7e8b49d)
Report: `.review/plg3s2b-c2.md`

## Result

- Check 2. Fixed 0. Still open 2 (1 minor, 1 low). Tests: pass (the ones that could run).
- No blocker, no major.
- The conflict resolution in `lockLoop` (part resolvm) is right. `const changed` is declared once, before `slot`.
  The K16 `closeAt` comes just before the `update public.plans` that writes `repick_close_at`. Nothing from either merge
  parent is lost. No conflict markers are left. Round 2's lapse fix in `repick.ts` is unchanged.
- The two findings come from the merge, not the resolved hunk. Main's new cancel and "Re-open the vote" code in
  `close.ts` stops every timer of the plan, including the `repick_ask_lapse` timers, but leaves open re-pick asks `open`.
  After a re-open (minor) or a cancel (low), an ask never lapses and the asker is never told.

## Tests

- `plans-repick-pure.test.ts`: 15 of 15 pass. Typecheck and lint in apps/api: clean.
- Database tests not run, because there is no database here: `plans.test.ts`, `plans-lifecycle.test.ts`,
  `plans-slots.test.ts`, `plans-timers.test.ts`, `plans-repick-asks.test.ts` and `shapes-bc.test.ts`.
  Run them on jenga-cloud before the merge.

## Next

- Decide whether findings 1 and 2 need fixing before the merge. Both are small: close open asks in `reopenLoop` and
  `closePlan`, the same way the swap does in `repickLoop`.
- Run the six database tests on the server.

## Founder said

(nothing: Nilay typed nothing in this session)
