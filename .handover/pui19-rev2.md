# Hand-over: pui19, review round 2

Status: finished
Model and effort: opus (claude-opus-5-5), high
Branch: claude/pui19-rev2-a1-bv9c6r
Reviewed: oracle/pui19 at 9cb24eeba1035f982805f9742b57207152a1956b (fix diff since 582fa223)
Report: `.review/pui19-r2.md`

## Result

- Verdict: minors only. Findings: 3. Blockers: 0. Majors: 0. Tests: pass.
- Round 1 major 1 (no tests in "Done when"): fixed. Tests now render `AskScreen` and `PlaceScreen` and tap Book.
- Round 1 major 2 (no Book on Tilly's answer, actions ignored): fixed. Book shows on Tilly's pick card for a place with a booking action. There is one `BookingSheetHost`, in `AskScreen`.
- The 3 minors:
  - 1: the place-page test checks no reasons.
  - 2: the Ask-screen test does not check that the venue and reason match the card, or that nothing was sent.
  - 3: Book is on the pick card only, not on rows or in chat mode.
- Personal reasons: no real entry can put one on a plan's sheet today. Only It's on passes a plan, and its reasons are the Huddle's group sentences. `visibleReasons` is an opt-in filter that no caller uses yet.

## Tests run

All passed, on a clean worktree at `9cb24ee`, after `pnpm install --frozen-lockfile --config.strict-dep-builds=false` and `pnpm build` in the five packages.
- Targeted vitest (Ask screen and sheet test files): `Test Files 2 passed (2)`, `Tests 54 passed | 2 skipped (56)`.
- `pnpm lint` and `pnpm typecheck` in `apps/mobile`: exit 0.
- Not run: the browser walks (round 1 finding 12, left on purpose). No database was needed.

## Next

No blocker or major is left, and tests pass, so review can end here. The 3 minors can go to a later row or be accepted.

## Founder said

(nothing during this session)
