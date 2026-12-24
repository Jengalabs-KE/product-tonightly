# pxwebaddr-fix1

Status: finished

Ran as: the model and effort the brief named (effort medium). Branch: `claude/pxwebaddr-fix1-c63hdd`, the one this session was given. Its prefix breaks the branch naming rule in CLAUDE.md; rename it when landing. Started from `origin/claude/pxwebaddr-env-vars-s7bo7v` with `origin/main` (845407c87) merged in. The one clash was `STATUS.md`; both entries are kept.

## What changed
- **Major 1:** `apps/web/src/consumer/test/brand-assets.test.ts` now finds the root layout's words in `const METADATA`. It still checks them for old names, and now fails clearly if the block is not found. The product code is unchanged.
- **Minor 2:** `docs/ops/STAGING.md` no longer points to step 7's removed numbered points; it says to send the new link.
- **Minor 3:** `STAGING.md` (console, phone test build) and `docs/runbooks/takedown-drill-staging.md` say "the address people open now". The `STAGING_PUBLIC_URL` table row now says only the fixed link's check reads it.
- **Minor 4:** `apps/web/README.md` and `apps/web/app/(guest)/README.md` say the API setting may be a path, `NEXT_PUBLIC_SITE_URL` is read at build and by the server, production sets it, and staging leaves it out.

## Minor 5: listed, not built
Nothing makes a production build name its own address (`apps/web/src/site-origin.ts`). Without `NEXT_PUBLIC_SITE_URL`, link cards use the request's host name. Settle before production, for example with a build or start check.

## Tests run
- Whole web unit suite (`vitest run` in `apps/web`), once on built packages:
  ```
  Test Files  224 passed (224)
        Tests  2925 passed (2925)
  ```
  Two earlier starts did not count: the workspace packages were not built yet after a fresh install, so 148 files could not load. `pnpm turbo` could not start here ("Exec format error"), so the packages were built with `pnpm --filter '@tonightly/web^...' run build`.
- `bash infra/staging/test-staging.sh` (it reads `STAGING.md`): exit 0, 223 `ok`, no `FAIL`.
- `eslint` on the changed test file: clean.
- Not run: type check, the first-screen check, Playwright suites, database tests, image builds.

## Done when
- **Major closed:** yes, the suite above passes.
- **Minors 2, 3, 4 closed:** yes.
- **Minor 5 listed, not built:** yes.
- **Whole web unit suite run once:** yes (see the note on the two starts).
- **No site address in the repository:** none added.

## Known limits
The limits in `.handover/pxwebaddr.md` still stand.

## What is left
Landing by the merge session.
