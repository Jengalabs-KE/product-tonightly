Status: finished
Model and effort I ran as: sonnet, medium
What I did: Split `DecisionForm.tsx` into a plain `DecisionView` (status, action state and action as props) and the `DecisionForm` wrapper that holds `useActionState`.
The page now always renders `<DecisionForm status={c.status}>`; a decided claim shows no form, only "This claim is {status}. It cannot be decided again." plus the decision message if there is one.
Added 5 unit tests (6 cases) for the view and the page.
Files changed: apps/admin/app/(console)/claims/DecisionForm.tsx, apps/admin/app/(console)/claims/[id]/page.tsx, apps/admin/test/claims/claims.test.tsx, .handover/pladm2-fix3.md
Wiring files touched: none
Tests run and result:
- `pnpm --filter @tonightly/admin test`: pass. "Test Files 2 passed (2) / Tests 21 passed (21)"
- `pnpm --filter @tonightly/admin exec vitest run -c test/claims/vitest.config.ts --project unit`: pass. "Test Files 1 passed (1) / Tests 32 passed (32)" (27 before, +5)
- `pnpm --filter @tonightly/admin typecheck`: pass (tsc --noEmit, no output)
- `pnpm --filter @tonightly/admin lint`: pass (eslint ., no output)
- `playwright test -c e2e/claims.config.ts --list`: "Total: 4 tests in 1 file" (not run)
Self-check against the brief:
- Decided claim with ok state shows "Claim rejected." / "Claim approved." with role="status": unit test `it.each` for rejected and verified.
- Decided claim shows no form, no button, no textarea, no `data-testid="claim-decision"`, says it cannot be decided again: same test (with a message) and the empty-state test (without), for rejected and verified; the existing audit-trail page test still passes.
- Empty action state (reload) shows no confirmation: unit test.
- Pending claim still shows the form; a refused decision shows its error with role="alert": unit test.
- Page keeps DecisionForm mounted: unit test walks the page's element tree and finds exactly one `DecisionForm` for a rejected claim with status "rejected", and the rendered page says it cannot be decided again with no form.
- Why the state survives: before, the page swapped `<DecisionForm>` for a `<p>` when the status changed, so React unmounted it and dropped its `useActionState` state. Now `<DecisionForm>` is rendered at the same place for every status. After the revalidation it only gets a new `status` prop, so it stays mounted and keeps its state, and the message stays on screen.
- All commands pass: counts above.
Known limits: The state surviving a real revalidation is shown by reading the tree, not by running a browser. `renderToStaticMarkup` cannot run an action.
What is left or risky: the 4 claims browser tests (e2e/claims.config.ts) were not run here and are to be re-run on the Mac test seat afterwards. They are the only proof in a real browser that the message stays after the refresh.

## Founder said
nothing
