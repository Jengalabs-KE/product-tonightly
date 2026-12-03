# pex43-build hand-over

Status: finished

Model: sonnet. Effort: high. Attempt 1. Branch: `claude/pex43-build-a1-rf6uqd`.

## What I did

The web Ask page no longer searches. It sends the person's words to Tilly's own call, `POST /ask` (the
streamed call in `apps/api/src/modules/ask`, already on this branch and mounted in `app.ts`), reads the
stream, and draws the cards of her final answer. Every card lists its sources. A card with no source is
dropped. Nothing in the web code calls a model: the API decides how an Ask is read, inside its caps.

- `apps/web/src/consumer/lib/ask.ts`: `askTilly()` (the call, with the network passed in so a test can
  replace it), `readNdjson()`, `readAnswer()` (checks an answer off the wire; unknown trust is read as
  "Unconfirmed", never "Verified"), and the answer types that mirror the API's contract.
- `apps/web/app/(consumer)/ask/model.ts` (new): one card as the page draws it. Drops a card with no source,
  links a source or action only if it is a plain web address, and gives a find from the web (not in our
  records) no Plan, Save or detail-page link.
- `apps/web/app/(consumer)/ask/AskCard.tsx` (new): the card, with trust label, price, cautions, why line
  and every source (kit's `ExploreSourceLine`).
- `apps/web/app/(consumer)/ask/page.tsx`: rewritten to call Tilly and handle every answer kind
  (options, no results with closest cards, clarify, off topic, refused, rate limited) and failure.
- `apps/web/test/ask-fixture.ts`, `ask-page.test.ts`, `ask-tilly.test.ts` (new): fixtures and 56 tests.

## Files changed

- `apps/web/app/(consumer)/ask/page.tsx` (changed)
- `apps/web/app/(consumer)/ask/AskCard.tsx`, `model.ts` (new)
- `apps/web/src/consumer/lib/ask.ts` (changed)
- `apps/web/test/ask-fixture.ts`, `ask-page.test.ts`, `ask-tilly.test.ts` (new)
- `.handover/pex43-build.md` (new)

Nothing outside the allowed list.

## Test count lines

- `pnpm --filter @tonightly/web test`: Test Files 26 passed (26), Tests 364 passed (364). 56 of those are new.
- `pnpm --filter @tonightly/web typecheck`: clean.
- `pnpm --filter @tonightly/web lint`: clean.
- Mutation check: removing the "no source, no card" line made 2 tests fail; put back.

The brief's `pnpm turbo run lint typecheck test --filter=@tonightly/web` could not run here: turbo failed to
start its child builds in this container with `Exec format error (os error 8)` (an environment fault,
not the code). I built the packages the web app needs (`fixtures`, `geo`, `payments`, `ui-web`,
`contracts`, `core`, `tokens`) with `pnpm --filter ... build` and ran the three checks of `@tonightly/web`
with pnpm directly. Same checks, no turbo.

## Self-check per "Done when" line

- **The page shows Tilly's cards, each with its source (test).** Met. `ask-page.test.ts`: "draws every card
  of the answer, best first, and each card lists its sources" checks three cards, their order, and that
  each has a `card-sources` block, a "Found on ..." line and an "Open source" link, with the right
  addresses and check times. Also tested: no source means no card, and a message when none is left.
- **The page's own search is gone (test).** Met. "sends the words to Tilly's call and makes no other call"
  (exactly one call, `POST <api>/ask`, body `mode: text`, `channel: web`, no places/events/explore route)
  and "holds none of the old search code" (page source has no `searchPlaces`, `listEvents`, `serverApi`,
  `parseAsk`, `eventWheres`).
- **No network or model call in tests (spy).** Met. `fetch` is replaced with a spy on a fixture in every
  page test; "calls only Tilly's address, whatever the answer holds" feeds an answer full of other
  addresses (a model host, a search host) and checks the spy was called once, at the API's own origin.
  Another test checks the page's files hold no model key name or model host. No model key was used.

## Known limits

- **Browser e2e specs not run, and likely need a look.** `apps/web/src/consumer/e2e/specs/f02-home-and-ask.spec.ts`,
  `weight.spec.ts`, `lowend-layout.spec.ts` open `/ask` against the seeded database. They were written
  for the old page and are off limits for this part. They now need the API's `/ask` running (rules
  only, no model key needed). Re-run on the Mac.
- **Old `parseAsk` kept on purpose.** `src/consumer/test/lib.test.ts` (off limits) still tests it, so
  deleting it would break that test. The page does not use it. A comment in `ask.ts` says to delete both
  together. `ASK_EXAMPLES` is still used by the home page.
- **Signed-out only.** The web has no sign-in on this page, so the API gives the signed-out cap (10 a
  day, our data only, no live web). The page forwards the visitor's `x-forwarded-for` so all web visitors
  do not share the web server's address; the API must run with its proxy trust on for that to count.
  There is no device id on the web, so the API's "10 per IP with no device id" rule applies.
- **No follow-up chips and no clarify buttons.** The API applies follow-ups ("Cheaper") only for a
  signed-in person with a previous run, so the web does not draw them. A clarify answer shows its
  question; the person retypes in the Ask bar.
- **"Wrong or missing?" still opens the old "Reports from the web open soon" sheet.** The API's
  `/ask/:runId/feedback` is members only; wiring it needs sign-in on this page.
- **Intro count can disagree.** If some cards are dropped for having no source, Tilly's intro (for
  example "I found 5 options") can name more than are shown. When all are dropped the page says so.
- **Page tests set `globalThis.React`.** `apps/web/vitest.config.ts` (off limits) turns `.tsx` into the
  classic JSX form; Next uses the automatic one. The test sets `React` so the page tests run in the
  normal `pnpm ... test`. The explore tests avoid this with their own config, which the normal run skips.
- **The stream is read to the end, then drawn.** The page waits for the final answer line; it does not
  paint progress. Fine for a server page; streaming to the browser would need a client component.
- **Real API not exercised.** Only a fixture of the stream was tested. The fixture follows the API's
  `AskStreamEvent` and the finder's `FinderAnswer`, read from the code, not from a running API.

## What is left

- A fresh reviewer's round 1.
- Mac: re-run the three e2e specs above against the real API; check one real Ask end to end.
- Later: sign-in on the web Ask (follow-ups, feedback, 20 Asks a day, live web) and removing `parseAsk`
  with its test.

## Founder said

(nothing typed in this session)
