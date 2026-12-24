# pxwabuild: whole-repository build of services/whatsapp

Status: finished

Model: the one the brief set (model names are kept out of the repository). Effort: medium.

## What changed

One line in `services/whatsapp/tsconfig.build.json`: the build now leaves out `src/people/cli.ts`.

That file is a developer script, run with `tsx`. It imports the scripted-chat scorer in `evals/`, which is
outside the build's `src/` folder, so the build stopped. Nothing in `src/` imports the script. Its path and
run command are the same, and `pnpm typecheck` still checks it. No test, product code or setting changed.

## The failing run, before the change

Code: `origin/main` at 232fbb6. `pnpm build` in `services/whatsapp`:

```
evals/people-run.ts(4,91): error TS6059: File '.../evals/people-cases.ts' is not under 'rootDir' '.../services/whatsapp/src'.
src/people/cli.ts(2,32): error TS6059: File '.../evals/people-run.ts' is not under 'rootDir' '.../services/whatsapp/src'.
[ELIFECYCLE] Command failed with exit code 2.
```

Whole repository (`turbo run build --force --continue`):

```
 Tasks:    13 successful, 14 total
Failed:    @tonightly/whatsapp-gateway#build
```

## Tests run, after the change

No full test suite and no lint (the only file changed is a JSON setting).

```
whole-repository build            Tasks:    14 successful, 14 total
services/whatsapp build           exit 0; dist/index.js loads; no dist/people/cli.js; no files left in evals/
services/whatsapp typecheck       exit 0 (cli.ts is in the checked file list)
vitest run test/people            Test Files  6 passed (6)
                                  Tests  234 passed (234)
tsx src/people/cli.ts             Scripted chats: 68 of 68 reach the expected step; exit 0
```

## Done when

| Line of the brief | State |
|---|---|
| Start from current origin/main | Done: 232fbb6. |
| Fix the real fault that fails the whole-repository build of services/whatsapp | Done. |
| Never skip, delete or weaken a test | Held. |
| Run tests and type checks of what changed; show the failing run first | Done: above. |
| Write this file | Done. |

## Known limits

- `pnpm typecheck` does not use the build settings, so it would not catch a new import from outside `src/`.
  Only a build would.
- In this container `pnpm build` at the root could not start the package manager (`Exec format error`), so
  Turbo was run directly, with a small wrapper for `pnpm` kept outside the repository. This is the machine,
  not the code.
- A failed build on main leaves four compiled files in `services/whatsapp/evals/`, which git does not ignore.
  Delete them on any copy where the old build was tried.
- The assigned branch name does not follow the repository's rule for branch names. Rename it, or land it
  under another name, when merging.

## What is left

Land the change. The other faults in the pxmainreds list are not part of this task.

## Founder said

Nothing typed in this session.
