# Review: plmn08, round 1 (draft, tests not yet run)

Reviewed: `git diff origin/main...origin/oracle/plmn08` (base 56b566e0, tip bc49717). Builder hand-over:
`.handover/plmn08-fix1.md`. Reviewer: fresh session, opus, effort high.

## Was round 1 earned?

Yes. The fix brief has a "Done when". The hand-over gives test counts for the new tests (3/3, 2/2) and the existing
`optimistic.test.tsx` (20/20), a typecheck note, a self-check against "Done when", and known limits. The test output is
summarised as count lines, not pasted in full; that is enough for this round.

## The six fix findings

1. Undo with a newer write on the same key: fixed (`optimistic.ts:157-174`). Checked by hand in every order below.
2. Try again clears the failure toast: fixed (`optimistic.ts:109-113`); see finding 1 for a stale-tap gap. Part 4b (the
   toast `key`) left and named: no phone screen renders `toastProps` yet.
3. Undo-window call that fails after the screen has gone shows nothing: left and named (needs a shell toast host and
   an app-close flush, files outside the list). Still true on `main`.
4. TintedButton and System rule 3: fixed in source (fill, label, press feedback); see finding 4 on the timing.
5. Store listing "Shared location: Yes" (`docs/store/listing.md:276`, `:314`): left and named (file off the list).
   Still true: `useNightMarks.ts:2-3` and the route send no location.
6. Night README Home safe bullet: fixed; matches `homeSafeTell.ts`, `HomeSafe.tsx`, `Night.tsx:317` and
   `nightHomeSafe` in `apps/api/src/modules/night/routes.ts:73-84`. One small gap, finding 5.

## Undo with a newer write, every order (start 0, undo write U = 1, newer write P = 2)

- Undo, then P succeeds: screen 2, server 2. Right.
- Undo, then P fails: screen 0, server 0. Right.
- P succeeds, then Undo: screen 2, server 2. Right.
- P fails, then Undo: screen 0, server 0. Right (the screen keeps 2 until U settles; that wait was already on `main`).
- Three writes U, P1, P2, Undo U: P1 ok + P2 fails gives 2; P1 fails + P2 ok gives 3; both fail gives 0. Right.
- Older write before U (P0, U, P1), Undo U: each outcome ends at the server's value. Right.
- Undo the newer of two undo writes, or undo both in either order: right (the wrapped `revert` is read at call time).
- Two keys: chains are separate. Right.
- No Undo: U's window closes after P was sent. Wrong; see finding 2 (already on `main`).

Findings: pending
