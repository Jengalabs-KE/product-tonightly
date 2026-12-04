Round: 1
Findings: 8
Blockers: 0
Majors: 1

Reviewed: `git diff c22d8920...f4b30a1c` (oracle/pex43 against main), goal "Plansy: Ask on the web calls Tilly".
Checked against the API's real contract: `apps/api/src/modules/ask/{contract,stream,catalog,level1}.ts`,
`services/agents/src/finder/answer.ts`, `services/agents/src/types.ts`, `apps/api/src/lib/http.ts`, `infra/staging/`.

Was round 1 earned (decision 144 (6))? Yes. The build hand-over has a definition of done with a named test per
line, test count lines (Test Files 26 passed, Tests 364 passed; typecheck and lint clean), a mutation check and
a self-check per line. Turbo could not run there; the three checks were run with pnpm directly, which is said.

What is right: the page makes one call, `POST <api>/ask`, with a body the API's `AskBody` accepts
(`text`, `mode: "text"`, `conversationId`, `channel: "web"`). The web's answer types match the finder's
`FinderOption` and `FinderAnswer` field for field. Every answer kind is handled. Unknown trust falls to
"Unconfirmed". Links from the answer are shown only if they are http(s). A live find gets no Plan, Save or page
link. No model call and no model key in the web code. The old search code is gone from the page.

1. [major] apps/web/app/(consumer)/ask/page.tsx:79 The F-2 end-to-end spec for the Ask page will now fail for
   certain, and no part is set to fix it. `apps/web/src/consumer/e2e/specs/f02-home-and-ask.spec.ts` waits for a
   heading named "Tilly's pick" (straight apostrophe); the page now writes "Tilly’s pick" (curly), so the role
   lookup does not match. The same spec also expects "My pick: " (line 27, old page's own words), a link named
   "Directions to ..." (now "Directions", and only when the API sends a directions action), and "Nothing in our
   listings matches all of that yet." (line 52, now Tilly's own message). The hand-over says only that these
   specs "likely need a look". Suggested fix: put the heading back to `Tilly&apos;s pick` (the change of
   apostrophe was not needed), and add a follow-up part that rewrites f02 lines 24-52 to Tilly's answer
   (cards with a source line; the no-results message from the API) and runs f02, weight and lowend-layout
   against the real API before this merges.

2. [minor] apps/web/src/consumer/lib/ask.ts:273 A 429 from `POST /ask` is the API's burst limit (30 a minute,
   `CLASS_LIMITS.chat`), not the daily cap: the daily cap comes back as a `rate_limited` answer inside the
   stream. The page tells a person who sent many Asks in a minute "You have asked a lot today. Try again
   tomorrow". The test "says when the daily cap is used up" (ask-page.test.ts) fixes this wrong reading in
   place. Suggested fix: say "Too many Asks at once. Try again in a minute." and rename the test.

3. [minor] apps/web/app/(consumer)/ask/model.ts:53 Cards from our own listings lose their source link. The API
   gives a place with no website the source address `/places/<id>`, and an event with no ticket page
   `/events/<id>` (apps/api/src/modules/ask/catalog.ts:285 and :364). `safeHttpUrl` refuses a relative path,
   so these cards show "Found on Plansy listing" with no "Open source" link. The test fixture uses only
   https sources, so the tests do not show what the real API sends. Suggested fix: accept a path that starts
   with a single "/" as our own link (or the API's absolute site link), and add a fixture card shaped like
   catalog.ts output.

4. [minor] apps/web/app/(consumer)/ask/page.tsx:62 The visitor's `x-forwarded-for` is passed to the API as it
   came in, and the API (TRUST_PROXY=1) keys the signed-out cap of 10 Asks a day on its last entry. Behind
   staging's Caddy this is safe: Caddy replaces the header. Where the web server is reached without such a
   proxy (local runs, a future host), a visitor writes their own header and picks their own cap key: unlimited
   Asks, or using up someone else's 10. Suggested fix: forward the header only when a server setting says the
   web sits behind a proxy that rewrites it, send only its last entry, and note the rule in the web's deploy
   notes.

5. [minor] apps/web/app/(consumer)/ask/page.tsx:60 The server-side call has no time limit. If the API stalls
   mid-stream, the page render waits for Node's own body timeout (minutes) and the person sees a spinner, not
   the "can't answer right now" notice. Suggested fix: pass `signal: AbortSignal.timeout(15_000)` (askTilly
   already takes `signal` and turns an abort into "failed"), with a test.

6. [low] apps/web/app/(consumer)/ask/page.tsx:102 The "Try fewer words, another area, or explore by kind of
   place." empty state shows under every answer without cards, including refused, off topic, rate limited
   and clarify, where it does not fit. Suggested fix: show it only for `options` and `no_results`.

7. [low] apps/web/app/(consumer)/ask/model.ts:80 `CardView.checked` is built but never drawn, and when `ago()`
   returns null it would read "Checked null". Suggested fix: drop the field, or draw it with a null guard.

8. [low] .handover/pex43-build.md:5 The build ran on Sonnet; the repo's CLAUDE.md rule 4 says Opus for feature
   builds. The work is sound, so this is a note for the orchestrator's launches, not a code change.

Test runs (this session, on oracle/pex43 at f4b30a1c, after `pnpm install --frozen-lockfile` and building the
web app's workspace packages `fixtures`, `geo`, `payments`, `ui-web`):
- `pnpm --filter @tonightly/web exec vitest run test/ask-page.test.ts test/ask-tilly.test.ts`:
  `Test Files  2 passed (2)` / `Tests  56 passed (56)`. `test/ask-fixture.ts` is a helper both files import, so
  it ran as part of them.
- `pnpm --filter @tonightly/web typecheck` (`tsc --noEmit`): clean, no errors.
- `pnpm --filter @tonightly/web lint` (`eslint .`): clean.
- Not run: the browser e2e specs that open `/ask` (f02-home-and-ask, weight, lowend-layout). They need a
  browser, the seeded database and the running API; see finding 1.

Tests: pass
Verdict: fix needed
