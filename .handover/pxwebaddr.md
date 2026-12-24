# pxwebaddr

Status: finished

Ran as: the model and effort the brief named (effort medium). Branch: `claude/pxwebaddr-env-vars-s7bo7v`, the one this session was given, started from `origin/main` at 738877d76. Its prefix breaks the branch naming rule in CLAUDE.md; rename it when landing.

## What changed
- **Staging build** (`infra/staging/web.Dockerfile`, `compose.yaml`): no site address is built in. The browser calls `/_api` on the address the page was opened from. The build arguments `PUBLIC_API_URL` and `PUBLIC_SITE_URL` are gone.
- **Share links** (plan invite, "I decide" message, party link): they use the address the page was opened from.
- **Link cards, canonical links, structured data, sitemap, robots**: they use the address of the request (`apps/web/src/site-origin.ts`). Only a plain host name is accepted from the request.
- **A fixed address still wins:** a build with `NEXT_PUBLIC_SITE_URL` set behaves as before.
- **Server-side calls** keep `API_URL` / `TONIGHTLY_API_URL`. A path such as `/_api` is never used for them.
- **Local development** is unchanged (API on 5185, no `/_api` needed).
- Docs: `docs/ops/STAGING.md` (a new link no longer needs a web rebuild), `staging.env.example`, `test-staging.sh`, `STATUS.md`.

## Tests run
- Web vitest: the new `test/address-in-use.test.ts`, the guest, venue, plan, place and event folders and the tests beside the changed files:
  ```
  Test Files  114 passed (114)
        Tests  1618 passed (1618)
  ```
- `bash infra/staging/test-staging.sh`: exit 0, 223 `ok` lines (no image build).
- Web `typecheck` and `lint`: clean.
- Not run: the full web suite, the first-screen check, the Playwright suites, API database tests.

## Done when
- **Browser reaches the API through the address the page was opened from:** yes. All `/_api` calls went to the page's own address.
- **Consumer, guest and venue pages:** all three read the same build settings, now `/_api`. Consumer sign-in and the guest link page were checked in the running build; venue pages by their unit tests only.
- **Server-side calls keep their own setting:** yes.
- **Local development keeps working:** defaults unchanged, covered by tests. `next dev` was not started.
- **No site address in the repository:** none added; the staging build no longer takes one.
- **Shared links follow the address in use:** yes, seen for the plan link and its picture.
- **Build once, open by two addresses, sign in by both:** done. One production build with the staging settings, the real `Caddyfile` (ports changed for this machine) in Caddy, the API and a local database. Addresses `http://127.0.0.1:5188` and `http://localhost:5188`:
  ```
  http://127.0.0.1:5188 signed in; API calls went to http://127.0.0.1:5188 blocked: 0
  http://127.0.0.1:5188 share link: http://127.0.0.1:5188/p/<code>
  http://localhost:5188 signed in; API calls went to http://localhost:5188 blocked: 0
  http://localhost:5188 share link: http://localhost:5188/p/<code>
  ```
  The Docker images themselves were not built. An `https` address was checked only in unit tests.

## Known limits
- Without a fixed address, pages that used to be prerendered (terms, privacy, sign-in, me, takes and others, about 30) are now rendered on each request, because their link cards need the address. Fine for staging. A production site with its own domain should set `NEXT_PUBLIC_SITE_URL` at build.
- The staging build assumes the front door: `next start` on that image without it has no `/_api`.
- `STAGING_PUBLIC_URL` is now used only by `deploy.sh`'s fixed-link check.
- `scripts/db-start.sh` failed here when the Docker network did not exist yet (Docker 29); I created the network by hand. Not changed.

## The phone app (not built)
Its API address is fixed at build time (`EXPO_PUBLIC_API_URL`), and so is the web address it puts in shared links (`EXPO_PUBLIC_WEB_URL`). A phone app has no "address it was opened from". To survive a link change it would need one of:
1. One lasting name that the builds use and that is re-pointed when the server moves (simplest, no app code; the name may cost money, Nilay's call).
2. A tester screen to type or scan the server address, saved on the phone and used for both the API and shared links. Test builds only.
3. A small settings file at one lasting address that the app reads at start. This still needs that one lasting address.

## What is left
Landing by the merge session. On staging, the next web rebuild picks this up.
