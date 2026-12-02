Status: finished
Model and effort I ran as: opus, medium

What I did: Wired the guest party page `/party/<code>` (B19) to B31's real routes (`partyPreview` on the server, `getMyParty` and `rsvpParty` for the guest, every call bound to the link's own party) and removed its local mock endpoint. Added hosting a party on the web (`/party/new`, `createParty` as a signed-in member, then the link to share) and in the app (Host a party, the party, your parties: `createParty`, `getMyParty`, `listMyParties`), each with loading, empty or "can't find", and error states.

Files changed:
- apps/web/app/(guest)/party/[code]/page.tsx (real preview route; expired and outage pages)
- apps/web/app/(guest)/party/[code]/opengraph-image.tsx (real preview route)
- apps/web/app/(guest)/party/[code]/rsvp/route.ts (deleted: the local mock endpoint)
- apps/web/app/(guest)/party/new/page.tsx (new: host a party on the web)
- apps/web/app/(guest)/party/_components/GuestParty.tsx, NewParty.tsx (new)
- apps/web/app/(guest)/party/_lib/server.ts, guest.ts, create.ts (new)
- apps/web/app/(guest)/party/_tests/party-routes.test.ts, pages.test.ts (new)
- apps/mobile/src/features/party/** (new: index.tsx, README.md, logic/party.ts, screens/NewParty.tsx, Party.tsx, Parties.tsx, __tests__/logic.test.ts, screens.test.tsx, fakePartyApi.ts)
- .handover/plparty-build.md

Tests run and result (cloud session, after `pnpm install --frozen-lockfile` and building the workspace packages the apps import):
- `pnpm --filter @tonightly/web typecheck`: pass (`tsc --noEmit`, no errors)
- `pnpm --filter @tonightly/web test`: pass
  ```
   Test Files  15 passed (15)
        Tests  156 passed (156)
  ```
- `pnpm --filter @tonightly/web lint`: pass (exit 0, no findings)
- `pnpm --filter @tonightly/mobile typecheck`: pass (`tsc --noEmit && tsc -p tsconfig.node.json`, no errors)
- `pnpm --filter @tonightly/mobile test`: pass
  ```
   Test Files  24 passed (24)
        Tests  406 passed (406)
  ```
- `pnpm --filter @tonightly/mobile lint`: pass (exit 0, no findings)
- Base failures: none seen. Note: `pnpm turbo run ...` could not start child processes in this container ("Exec format error"), so the packages' `^build` step was run with `pnpm --filter '@tonightly/mobile^...' --filter '@tonightly/web^...' run build` first. API database tests (apps/api/test/parties) were not run: no Docker here, and this part did not change the API.

Self-check against the brief:
- A party can be created and opened by its link (test): yes.
  - App: `screens.test.tsx` "creates a party on the real route and opens it, with the share link ready": fills the form, sends `POST /parties`, goes to `/party/<planId>?new=1`, opens it on `GET /parties/<planId>` and shows `/party/<linkCode>`. The WhatsApp text has the link and not the address.
  - Web, create: `party-routes.test.ts` "creates on the real route as a member and gets the link to share, without the address in the invite".
  - Web, open by link: `pages.test.ts` "a live link opens the guest page with that party's preview (no address)" renders `/party/<code>` from `GET /parties/link/<code>`. `party-routes.test.ts` "reads the real route for that code, and never asks for the address" covers the loader.
- A guest sees only that party (test): yes.
  - `party-routes.test.ts` "asks for that party's ID with that link's code, and nothing else": the only call is `GET /parties/<planId>?linkCode=<code>`.
  - "refuses an answer about any other party, so the page can never show it": `view` and `rsvp` both throw on another planId.
  - "sends the RSVP with the link code to that party".
  - "the address shows only in the accepted stage; called off, declined and waiting show none".
  - App: "someone else's party, with no link code and no answer, is not shown" and "lists only your parties and opens one".
  - The server side of this rule is B31's own tests (`apps/api/test/parties/parties.test.ts`, `privacy.test.ts`), unchanged.
- Your tests cover each line above: yes, named above. Screen states have tests too:
  - App: party loading, error offline, Try again; bad id; list loading, empty, error, retry; create blocked with a plain message; API refusal keeps the form.
  - Web: called off, full or closed, expired, outage, `/party/new` behind sign-in.
- The hand-over says `Status: finished` and is pushed: yes, this file, on `claude/plparty-build-a1-o35i46`.

Known limits:
- The app screens are not reachable yet. Expo Router needs route files under `apps/mobile/app/`, which this part may not touch. The three one-line files are written out in `apps/mobile/src/features/party/README.md`. The Plan tab also needs a "Host a party" entry, and deep links in `src/shell/links.ts` need a `party/<id>` pattern.
- Dead code outside this part's files, now unused by any page: `apps/web/app/(guest)/_components/party/PartyApp.tsx`, `_lib/party-client.ts`, `_lib/party-mock.ts`, `_lib/party-mock-gate.ts`, `_e2e/party.mjs`, `_tests/party.test.ts`, and the `GUEST_PARTY_MOCK` lines in `(guest)/README.md`. Remove them when merging. Keep `_lib/party.ts`: `apps/api/test/parties/f8-flow.test.ts` imports its types, and the new page reuses its `rsvpProblem`.
- The web create page is `/party/new` inside the guest route group, because `(consumer)/` is outside this part's files. It brings its own member session and the consumer styles, but not the consumer top bar or tabs. Moving it to `(consumer)/parties/new` later is a file move.
- Host tools are not in this part: guest list, accept or decline, messages, edit, call off. The routes exist (B31). The app party screen shows counts and the link. On the web, a host who opens their own link sees "You're the host" with counts.
- The web screens are tested by server rendering and pure logic. The web package has no browser test setup (no jsdom), so the signed-in steps of the web page (RSVP form, waiting, accepted) are tested through `stageOf` and the call layer, not by clicking.
- The web page metadata and calendar file now say "Plansy" instead of "Tonightly". The Plan link page still says Tonightly.

What is left or risky:
- Add the three mobile route files and the Plan tab entry (above).
- Delete the old mock files.
- Run a browser check against a live local API on the server, where Docker is.

## Founder said
nothing
