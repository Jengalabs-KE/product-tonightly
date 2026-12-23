# PXFLAKYWEB: flaky web test "a refused refresh clears kept plans and opened links"

Status: finished
Model and effort: sonnet, medium (as briefed)

## What changed
One test only, in `apps/web/src/consumer/test/pf27fix.test.tsx`. No product code.

The test checked straight after `mount`, which waits only a few timer ticks. The refresh goes through a client
that is loaded on first use. In a busy full run that first load can take longer than the ticks, so the session
was still stored when the test looked. The same three checks now sit inside `vi.waitFor` (limit 4 seconds,
inside the test's own 5).

Proof of the cause: with a temporary 1.5 s delay on that first load, the old test failed
(`expected '{"accessToken":"made-up-access",...' to be null`, `1 failed | 52 skipped (53)`) and the new one
passed (`1 passed | 52 skipped (53)`). The delay is not committed.

## Tests run
Whole web unit suite (`pnpm exec vitest run` in `apps/web`), three times, as the brief asks:

    run 1: Test Files  157 passed (157)   Tests  2475 passed (2475)
    run 2: Test Files  157 passed (157)   Tests  2475 passed (2475)
    run 3: Test Files  157 passed (157)   Tests  2475 passed (2475)

`eslint` on the changed file and `tsc --noEmit` for the web app: both clean.

## Done when
- Starts from origin/main (40d5c1d1a): done.
- The test waits for what it checks (waitFor): done.
- Test only, product unchanged: done.
- Keeps what it checks: done, the same three checks.
- Whole web test suite three times: done, above.
- Hand-over written: this file.

## Known limits
- The fault was reproduced by forcing a slow first load, not seen by chance in a full run here.
- Other tests in the same file also check straight after `mount`. They run after the client has loaded, so I
  left them. Run alone or reordered, "fix 3: a malformed token" could fail the same way.
- The first-screen check (part of `pnpm test`, it builds the app) was not run.
- `pnpm turbo run build` could not start in this container ("Exec format error"), so the packages were built
  with `pnpm --filter '@tonightly/web^...' run build`.
- The branch this session was assigned has the AI vendor's name in it, which the repository's rules do not
  allow in branch names. Rename it when landing.

## What is left
Landing only.
