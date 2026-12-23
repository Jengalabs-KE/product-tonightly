# pxasksignin

Status: finished

Ran as: opus, effort medium (as set in the brief; the effort cannot be read from inside the session).
Started from origin/main at 80aeea1cf.

## Fault, checked on main first

The sign-in is kept in the browser, but the Ask page called Tilly from the web server. So no sign-in and
no device number was sent, and every web Ask counted as a visitor's.

## What changed

- `apps/web/app/(consumer)/ask/AskAnswer.tsx` (new): the Ask is now sent from the browser, with the
  sign-in when there is one and always with the device number. An old sign-in is renewed first.
- If a sign-in has ended, the page says so and offers "Sign in again". It never asks again as a visitor by
  itself, because that answer would leave out the person's allergies without telling them.
- `apps/web/app/(consumer)/ask/page.tsx`: keeps the form and the heading; the answer moved to the new file.
- `apps/web/src/consumer/lib/ask.ts`: takes the sign-in and device number; the forwarded address is gone,
  as the API now sees the person's own address. New result: "signed_out".
- `apps/web/src/consumer/plus/Plus.tsx`: at the limit, a member sees Plus, a visitor sees "Create a free
  account", and a signed-in web guest sees neither.
- A visitor who comes back to the page within 5 minutes sees the same answer, so Back does not use an ask.

`apps/api/src/modules/ask`: no change. It already counts per account and reads saved needs (with consent)
once the sign-in is sent.

## Tests run

New `apps/web/test/ask-signed-in.test.tsx`, before the fix:

    Test Files  1 failed (1)
         Tests  8 failed | 2 passed (10)

After, with the files beside it (ask-signed-in, ask-page, ask-tilly, plus, consumer, lib):

    Test Files  6 passed (6)
         Tests  263 passed (263)

Saved limits in answers, `services/agents/test/limits-pt38.test.ts` (not changed):

    Test Files  1 passed (1)
         Tests  14 passed (14)

- Typecheck of `apps/web` and lint of the changed files: no errors.
- First-screen check: "Budget kept." `/ask` with a question 270.0 KB (was 265.1). `/plans/[id]` 299.9 KB, same as main.
- Built page in a real browser with a stand-in API: a visitor sends the device number only; a signed-in
  person sends both; the limit shows no sign-in offer.
- Changed tests: `ask-page` and `ask-tilly` checked the forwarded address and the server call; they now
  check the browser call. `consumer.test.ts` looks for the call in its new file.

Not run: the API's database tests (no Docker here; no API file changed) and the full suite (per the brief).

## Done when

- The limit counts per account when signed in: done on the web side; the sign-in is sent and the API keys
  the count on it. Not tried against a real API and database.
- Saved needs are used: done in the same way, with the same limit on what was tried.
- No "Sign in to get more" to a signed-in person: done, tested for members and web guests.
- A test that failed first: done, see above.

## Known limits

- A signed-in person who leaves the page and comes back asks again, which uses one of their asks. Kept on
  purpose: an old answer could miss an allergy they have just added.
- The answer now needs JavaScript. Without it the page says so. Before, visitors got an answer without it.
- The web address must be in the API's allowed origins. Sign-in already needs this.

## What is left

Nothing for this task. Seen on the way, older than this work and not changed:
- At the limit, the page also shows "Nothing matches all of that."
- On a phone-width card, the source line and its "Open source" link overlap.
