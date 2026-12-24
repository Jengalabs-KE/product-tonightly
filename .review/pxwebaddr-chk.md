# pxwebaddr-chk: check of "the web app works from whatever address opens it"

Round: 1
Findings: 5
Blockers: 0
Majors: 1
Minors: 4

Checked: `pxwebaddr-env-vars-s7bo7v` at `4a7a8896c`, merged locally (not pushed) into `origin/main` at `738877d76`. `main` then moved to `845407c87`; the tests of the touched folders, the type check and lint were run again on that merge.
Checker: a session that did not write this code. Report only, nothing fixed. Made-up people and places only.

**Verdict: fix needed, one small thing.** The change does what it set out to do. But it breaks one existing web test, so landing it as it is turns `main` red.

## Findings

1. [major] `apps/web/app/layout.tsx:30` and `apps/web/src/consumer/test/brand-assets.test.ts:258`. **An existing test fails on this branch and passes on `main`.** The test "the metadata blocks carry no old name" looks for the text `export const metadata` in the layout. The branch renamed that block to `METADATA`, so the test finds nothing: `app/layout.tsx: expected 0 to be greater than 40`.
   - The product is fine: the renamed block holds no old name. The hand-over says the full web suite was not run, which is why this was missed.
   - Smallest fix: make the test find the block under its new name in that file, and keep its check of the words. Not tried.

2. [minor] `docs/ops/STAGING.md:322`. It says "follow step 7 again from its first numbered point". The branch removed step 7's numbered points. Say "send the new link" instead.

3. [minor] `docs/ops/STAGING.md:81`. `STAGING_PUBLIC_URL` now stays at its default when the quick link is used. Three places still read it as the public address: `STAGING.md:223` (console), `STAGING.md:435` (the phone test build) and `docs/runbooks/takedown-drill-staging.md:24`. A phone build made that way would hold `127.0.0.1` and reach nothing. Say "the address people open now" in those places.

4. [minor] `apps/web/README.md:27` and `apps/web/app/(guest)/README.md:145`. The first still says to set `NEXT_PUBLIC_SITE_URL` in every deployed build; staging now leaves it out on purpose. The second calls it a server setting; it is read at build time too. Neither says the API setting may be a path.

5. [minor today, settle before production] `apps/web/src/site-origin.ts:10`. **Nothing makes a production build name its address.** Without one, link cards take the host name of the request, whatever it is. On staging that is wanted and harmless (see below). In production it would depend on the proxy in front. The hand-over says production "should" set it. A build or start check for production would make it certain.

## The questions asked

| Question | Answer |
| --- | --- |
| Does the browser call the API on the page's own address? | **Yes.** One build, four addresses, two plain and two https. Every API call went to the page's own address. None was blocked. |
| Sign-in | **Works** on each address: a new account, then a reload. One person then signed in again through three of them. Venue sign-in works on three. |
| Cookies | **Right.** The guest cookie belongs to the address in use, is hidden from scripts, `Secure` and `SameSite=Lax`. A guest is still a guest after a reload. |
| Origin rules | **Not loosened.** The API's list of allowed sites is unchanged and no longer needed on staging, because page and API share an address. The page's own policy (`connect-src`) falls back to "this site only", plus the map tiles. |
| Shared links | **Follow the address in use:** plan link, its WhatsApp text, the "Ask the group" message, the party link, the link card and its picture. |
| Can a visitor put a false address into someone else's link? | **No.** See below. |
| Can a visitor steer a server call? | **No.** Server calls read `API_URL` and `TONIGHTLY_API_URL` only. The request's address is never used for one. A path such as `/_api` is refused for them. |
| Front door | **Right.** `/_api/*` goes to the API, all else to the web app. `Caddyfile` is unchanged. |
| Local development | **Works** with no settings: `next dev`, sign-in, a plan link. |

**False addresses.** I sent made-up host, forwarded-host, protocol and `Forwarded` headers.
- Through the https link: the forwarded headers changed nothing, and a made-up host reached no page.
- On the port inside the server (`127.0.0.1` only): a made-up host shows up in that caller's own answer, and nowhere else. The next visitor got the right address. These pages are not kept for others (`no-store`; `robots.txt` and the sitemap must be checked again each time).
- A host with other characters in it is not used.
- The links people send are made in their own browser from the address bar, not from a header.

## Notes, no action needed to land

- **`STATUS.md` clashes with `main` at `845407c87`.** Keep both entries. Nothing else clashes.
- A sign-in belongs to one address. When the quick link changes, people sign in again, and guests are new guests. That was so before.
- About 30 fixed pages are now made on each visit on staging, as the hand-over says. Their answers stay small and their link cards still sit in the page head for WhatsApp, Telegram and Facebook.
- The branch name breaks the naming rule. Rename it when landing.

## Tests

On the merge with `738877d76`, unless it says otherwise.

- Full web suite, in three parts. One test fails, finding 1:
  ```
  Test Files  1 failed | 74 passed (75)     Tests  1 failed | 722 passed (723)
  Test Files  74 passed (74)                Tests  1166 passed (1166)
  Test Files  74 passed (74)                Tests  1024 passed (1024)
  ```
- The failing file on `main` at `738877d76`: `Tests  47 passed (47)`.
- On the merge with `845407c87`, the changed folders and the venue pages. The same one fails:
  ```
  Test Files  1 failed | 137 passed (138)
        Tests  1 failed | 2012 passed (2013)
  ```
- Web type check and lint, on both merges: clean.
- `infra/staging/test-staging.sh`: exit 0, 223 `ok`, no `FAIL`.
- `infra/staging/test-front-door.sh` with Caddy 2.10.2: exit 0, 17 `ok`, no `FAIL`.
- First-screen check: `67 measured, 0 over 300.0 KB`.
- By hand in Chromium: one production build with the staging settings, the real `Caddyfile` (ports changed), the API in staging mode, a local database. Addresses `http://127.0.0.1:5188`, `http://localhost:5188` and two made-up https names on port 5189.

Not run: the Docker image builds, a real Cloudflare or `sslip.io` link (a local https proxy stood in for them), Safari or Firefox, the Playwright suites and the API database tests (the branch changes no API code).
