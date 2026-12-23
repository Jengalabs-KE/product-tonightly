# pwalk16: walk 16 of 16, public website and hidden pages

Status: finished

Ran as: opus, effort high asked for in the brief. The session cannot confirm its own effort setting.

Walked commit `9f6e3dfc7f785c47a50a99e0ec2a627a6d82a830`. Report only; nothing was fixed. Report: `.review/pwalk16-r1.md`.

Result: 0 blockers, 3 majors, 18 minors. 15 of 15 rows walked. 8 to walk again after pm6, pxterms2, pxanyage and pxdel.

## Needs an answer

**Two majors are privacy faults (M2 on `/privacy`, M3 on `/privacy/app`).** Their details are not in this repository. Please name a private way to pass them on. They are also in the session's final message to the orchestrator.

## Done when

- Every row has a result: yes.
- Each row not walked has its reason: none was left out.
- The counts at the top agree with the table: yes. M1 and m1 are each on more than one page and counted once.
- Every process and database started is stopped: yes. The web, API and website servers, the local database and Docker.

## Known limits

- **Form receiver:** a small local server stood in for the website's host and took every post. The host's own checks and limits were not tested. A second run used the site's dev receiver. The two failures (500 and 404) and the cut-off were made in the browser.
- **Phone app:** the delete and report steps on the phone were read in the code, not walked. The delete steps were walked on the web app.
- **`/view-as`:** the real API ran with staging as a local name and secrets made for the run, not the journey's API, which only accepts "local". Three of the eight demo plans were opened, each as three people.
- **By SQL or script:** the staff setting row, the demo plans (`apps/api/scripts/demo-plans.mjs`, local test database only), and moving time forward for M3.
- **`/trending` and `/sources`** were walked on a second build made with `TONIGHTLY_U1=fixtures` (see minor 3).
- Tablet sizes and screen readers were not tried.

## Set-up notes

- The brief's corrections were right: `dockerd` by hand, then the network, then `pnpm db:start`.
- `pnpm preview` for the website has nothing behind the forms, and listens on every address. A local server on 5184 was used instead.
- The website's own Playwright wants a browser that is not on this machine. The machine's own Playwright works.

## What is left

Nothing in this session. Walk Table B again once its four tasks have landed.
