# pfsecip: the wrong-link-code limit counts the real visitor

Status: finished

**Lands after pfsecm (`oracle/pfsecmd`).** Main did not have it, so this branch is `origin/main` with `origin/oracle/pfsecmd` merged in.

Ran as: opus, effort medium.

## What was wrong

The staging front door replaced every forwarded address with that of the machine directly in front of it. Behind the public link that is our own link container, so all visitors looked like one address and shared every per-address limit.

## What changed

- **Front door** (`infra/staging/Caddyfile`): two ports, same site. 8080 (published on the server's 127.0.0.1) believes nobody. 8081 (never published) is used only by our own link containers and takes the visitor's address from them. Both write exactly one address for the API and the web app, so what a caller writes is dropped.
- **Links** (`infra/staging/compose.yaml`): `tunnel` and `fixed-link` now point at 8081.
- **Deploy** (`infra/staging/deploy.sh`): replaces the front door on each deploy. It is a mounted file, so a running front door would have kept the old one.
- **API** (`apps/api/src/lib/http.ts`): a forwarded value that is not an address is ignored.
- **Shared limit** (`apps/api/src/lib/limits.ts`, `link-misses.ts`, `modules/guests/routes.ts`): when the address is one of our own machines, or not known, the wrong-code limit is 6,000 an hour in place of 60. A visitor's own address keeps 60.
- **Docs**: `docs/ops/STAGING.md`, and one line in `docs/OPEN-ITEMS.md`.
- **Merge with main**: three small conflicts in the phone app (`Code.tsx`, `harness.tsx`, `fakeApi.ts`). Both sides kept: an account waiting to be deleted goes to "Keep my account" first, then main's move-in of kept plans and saves.

The guest site's server already passed on the visitor's address with the shared secret, and needed no change. It was being given the wrong address by the front door.

## What the server needs

1. `GUEST_GATEWAY_SECRET` in `infra/staging/.env.staging`: 32+ random characters, typed on the server. Compose gives it to both the API and the web app. Without it guest pages still work, on the shared limit. Not checked here whether it is set.
2. `TRUST_PROXY` is already `"1"` in the compose file. Nothing to set.
3. Deploy with `deploy.sh` **with the profile of the link in use** (`COMPOSE_PROFILES=fixed-link` or `public`), so the link container is replaced and uses 8081. A plain deploy leaves the old link on 8080: it works, but visitors still share one address. The quick tunnel's web address changes when it is replaced.
4. Never publish port 8081.

## Other per-address limits on guest and sign-in routes

All had the same fault, and the front door change fixes each one for visitors on a public link. Their numbers are unchanged.

| Limit | Per address |
| --- | --- |
| Ask for a sign-in code (`otp_start.ip.hour`, `otp.ip.hour`) | 30 an hour |
| The same, per IPv6 site (`otp.ip48.hour`) | 100 an hour |
| Check a code, Google and Apple sign-in (`otp_verify.ip.hour`, `otp_verify.ip.only.hour`) | 60 an hour |
| Reserved numbers (`otp_verify.reserved.ip.hour`) | 10 an hour |
| Session refresh (`token.minute`) | 30 a minute |
| Plan and party previews (`preview.minute`) | 60 a minute |
| Guest routes: read / write / vote | 600 / 120 / 120 a minute |
| Ask Tilly, signed out (`chat.minute`) | 30 a minute |
| Ask Tilly, signed out, per day (`AnonUsage`, ask/store.ts) | 10 a day, or 200 for the address when the browser sends a device id |

The link-out, WhatsApp webhook and staff routes also count by address and gain the same way.

Still shared: public pages the web app's server builds (cached reads, 600 a minute; in OPEN-ITEMS). Guest routes also share the limits above if `GUEST_GATEWAY_SECRET` is not set. Everyone on the SSH tunnel shares one address.

## Tests run

Only the changed files and those beside them, not the full suite.

- API, `security-t9` and `guest-site-ip`, final code, real database: `Test Files 2 passed (2)`, `Tests 58 passed (58)`
- API, `sign-in` and `guest-routes`: both files passed, in a run of four files where one new test in `security-t9` failed on its own set-up (`Tests 1 failed | 102 passed (103)`). Only that test changed since; it is in the 58 above.
- Web, `guest-backend` and `preview-address`: `Test Files 2 passed (2)`, `Tests 15 passed (15)`
- Phone app, onboarding and session (the merge conflicts): `Test Files 7 passed (7)`, `Tests 119 passed (119)`
- `infra/staging/test-front-door.sh` (new; the real Caddyfile in Caddy 2.10.2, the version compose uses): 17 ok, 0 FAIL
- `infra/staging/test-staging.sh`: 117 ok, 0 FAIL
- Typecheck of API and phone app: clean. Lint of the changed API files: clean.

## Done when

- Counts the real visitor address: done, on both kinds of link.
- Forwarded address trusted only from our own front door; a caller cannot choose theirs: done, with forged-header tests in the API and against the real front door.
- Real address not to be had: done, shared limit of 6,000 an hour.
- Other limits checked and listed: done, above.
- One line in OPEN-ITEMS: done. STATUS.md not touched.

## Known limits

- Not tried on the server or through a live link. After the deploy, check that two phones on different networks are counted apart.
- For the quick tunnel we rely on the tunnel provider writing the visitor's address last. That was not tested.
- An IPv6 visitor on the fixed link may reach us as one of our own machines, depending on the server's Docker set-up. They then get the shared limit.
- People on one office or phone network can share an address, so they share its 60 wrong codes an hour.
- `scripts/db-start.sh` stops when its Docker network does not exist yet (seen on a fresh machine). Not touched; I made the network by hand.

## What is left

Land after pfsecm, set the secret if it is missing, and deploy as above.
