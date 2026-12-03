# Hand-over: pui02 review, round 1 (part rev1, attempt 1)

Status: finished

Model: fable. Effort: high.

What I did: reviewed `oracle/pui02` at 1dc0f45 against main at 2de7710a, as a fresh session that did not write the code.
The report is `.review/pui02-r1.md`. I changed no code.

Result: Round 1, 6 findings, 0 blockers, 1 major. Tests: pass. Verdict: fix needed.

The one major: every consumer page now sends about 21 KB more JavaScript, which puts it over the repo's own 270 KB page
weight budget (main's shell 260 to 267 KB, this branch 281 to 288 KB). The cause is the import of the v2 kit's `Icon` in
`Nav.tsx`, which brings the whole v2 icon set into the shell. The report lists three ways to fix it. Two of them need a
file outside the build's list (`packages/ui-web`), and the third is a decision for Nilay (raise the budget on purpose).

The rest: two minors (the "/" key is swallowed in a field inside a web component; the top bar shows a "/" key cap for a
key that does nothing yet) and three lows (Events left the top bar but is not a lost path; two ways to ask Tilly side by
side; a few pages mark no tab, as before).

Files changed:
- `.review/pui02-r1.md` (new): the report.
- `.handover/pui02-rev1.md` (new): this file.

Tests run and result (about four minutes of run time in all, inside the 15 minute box):
- `pnpm install --frozen-lockfile --config.strict-dep-builds=false`: pass.
- `node_modules/.bin/turbo run typecheck --filter=@tonightly/web`: pass.
- `pnpm --filter @tonightly/web exec vitest run src/consumer/test/nav.test.ts src/consumer/test/tilly-shortcut.test.ts`:
  pass, 2 files, 68 tests.
- `pnpm --filter @tonightly/web run build`: pass on the branch.
- Real browser checks with scratch scripts (not in the repo): the "/" key in each kind of field, the top bar's fit from
  900 to 1440 wide, target sizes, and page weight on a production build served on port 5180. I stopped only the server
  I started.
- Not run: the full repo suite, lint, the e2e suite (needs a database), any CI.

Known limits:
- Page weight was measured with no API (no database here), so pages showed their "can't reach our listings" state. With
  real data both main and the branch may load more code. The 21 KB difference is this change either way.
- For the base number I put main's `Nav.tsx`, `layout.tsx` and `consumer.css` back in the working tree, rebuilt, then
  restored the branch's files. Nothing of that was committed; the tree was clean before each commit.
- The page weight spec itself (`weight.spec.ts`) was not run; I measured the same way it does.

## Founder said

Nothing. Nilay typed nothing in this session.
