# Hand-over: plwplan rev1 (review round 1 of part `pages`)

Status: finished

Model: fable, effort: high (the session reports the same model as set and as serving)

## Result

- Report: `.review/plwplan-r1.md`.
- 12 findings: 0 blockers, 1 major, 4 minors, 7 lows.
- Tests: pass.
- Verdict: fix needed.

## The one major

The "Pitch a spot" sheet has no side gutter. At 390 its fields, buttons, rows and Close button touch the screen edges. At 1440 the Close button sits on the right edge.

Why: the sheet sits inside the pitches card, and takes `--gutter: 0px` from the card (`plan.css:116`).

Fix: one line. Add `--gutter: var(--space-gutter);` to `.p2 .plw-sheet` (`plan.css:206`). Also add the pitch sheet at 390 to the committed screenshots, so it is seen next time.

The severity is my call. The path still works, so a stricter reading would say minor. I said major because the drawing is the work of this task, and this sheet draws wrong every time on a main path.

## The minors

- In dark, tinted buttons on cards have no visible shape. The kit uses one grey for the button, the card and the list row.
- The sheet's Close button is 36 by 36. The rule is 44 by 44.
- "I'm in", "Maybe" and "Can't make it" lost their busy state (spinner and `aria-busy`).
- The 280 tests only read drawn markup. None clicks or presses a key, so the sheet's Tab trap and the tabs' arrow keys have no test.

## What I checked

- Was round 1 earned: yes. One low: the build hand-over sums up its test output and does not paste it.
- Every changed view, line by line against the old one: handlers, submits, disabled and busy states, conditions, words, labels, ids and links.
- The `initial` props: they only seed state. Pages never pass them.
- The end-to-end spec, by reading every line against the new markup. All of it is still there. It was not run.
- Privacy: no view shows more than before.
- The stand-ins in `kit.tsx` against the old kit parts: sheet (focus, Esc, Tab), tabs (keys), chips, fields, switch, notes, states.
- Theme: `data-theme` wins over the device for every colour and depth role.
- Pages outside `/plans`: Me, Privacy and Home get the old parts. No style leaks: every rule sits under the kit's root.
- Merge with `main` (7cf1cff): a trial merge is clean. `main` changed nothing under `apps/web` or `packages/ui-web`.
- Repo rules: allowed files only, made-up data, no secrets, no workflow.

## Tests run and output

`pnpm install --frozen-lockfile --config.strict-dep-builds=false`: pass.

The first plan test run failed for a reason of this container, not of the code: `@tonightly/payments` and other workspace packages were not built ("Failed to resolve entry for package @tonightly/payments"). I built the web app's dependencies with `pnpm --filter "@tonightly/web^..." build` (fixtures, geo, ui-web, payments: all "Done") and ran again.

`timeout 900 pnpm --filter @tonightly/web exec vitest run -c src/consumer/plan/vitest.config.ts`:

```
 RUN  v5.1.2 /home/user/product-tonightly/apps/web/src/consumer/plan

 Test Files  5 passed (5)
      Tests  280 passed (280)
   Duration  2.22s
```

`timeout 900 pnpm --filter @tonightly/web exec vitest run -c "app/(consumer)/night/vitest.config.ts"`:

```
 RUN  v5.1.2 /home/user/product-tonightly/apps/web/app/(consumer)/night

 Test Files  2 passed (2)
      Tests  66 passed (66)
   Duration  1.31s
```

Also run, to look at states the builder did not shoot: `node apps/web/src/consumer/plan/dev/shots-plwplan.mjs --all <scratch folder>` ("72 screenshots"). Nothing from it is committed.

Not run: the full suite, `e2e`, `e2e:db`, lint, typecheck, any CI or `gh workflow` command.

## Files changed

- `.review/plwplan-r1.md` (new)
- `.handover/plwplan-rev1.md` (new)

Nothing else. No fix was made.

## Founder said

Nothing. Nilay did not type in this session.
