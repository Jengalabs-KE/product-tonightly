# pvven: venue web open minors (B20)

Status: finished

Model and effort: the ones set in the brief for this session.

## What changed (all seven items were still open on main at c74a453c4)
1. Arrow keys move between the choice cards (claim method, how guests book, remove-or-correct). Tab stops once per group. `_lib/radios.ts`.
2. Up and Down move through the sidebar at 1024 px and wider. On a phone they still scroll. `Shell.tsx`.
3. A reload in the middle of a claim keeps the step and choices, per person and venue, for that tab. Cleared once sent. `_lib/draft.ts`.
4. A 401 is compared with the token the call sent, so a renewal made meanwhile is used, not renewed again. `_lib/session.tsx`.
5. `_tests/session.test.tsx`: 9 tests for the session.
6. The claim progress shows on phones: four step names, without the small print. `venue.css`.
7. "M-Pesa accepted", "LGBTQ friendly", "Step-free", "Gluten-free options", "Alcohol-free", "Well-lit entrance". A label the API wrote itself is kept. `_lib/format.ts`.

No file outside `apps/web/app/(venue)/` changed, apart from this note. No new package: the component tests load jsdom from `packages/ui-web` (`_tests/dom.ts`).

## Tests run (venue only, not the full suite)
`pnpm exec vitest run "app/(venue)"` in apps/web:

     Test Files  11 passed (11)
          Tests  98 passed (98)

`tsc --noEmit` (apps/web) and `eslint "app/(venue)"`: clean. `next build` of apps/web passed.

Failed first: items 1, 2, 3, 4, 6, 7. Item 5 tests behaviour that already worked; as a check, the file was run with the session code broken on purpose and 1 test failed ("keeps the session when the API is down").

Browser check (production build, Chromium, keyboard only after page load, made-up stand-in API, no database):
- phone 390x844, WhatsApp code: reload at start, method, terms, opt-in, waiting and done. Claim sent as code, manager. No page errors.
- laptop 1280x800, website link: reload at start, method, terms, waiting and done. Claim sent as site_link, manager. No page errors.
The WhatsApp message and the team's approval were simulated by the stand-in. `_e2e/f10.mjs` (real API and database) was not run.

## Done when
- A claim is done with the keyboard alone: yes, at both sizes (browser check above).
- And after a reload at each step, at phone and laptop size: yes, for the two routes above.

## Line for STATUS.md
pvven: B20 open minors closed (arrow keys on choice cards, Up/Down in the sidebar, claim choices kept over a reload, 401 retry token, session tests, claim progress on phones, tag names). Venue tests 98 pass.

## Known limits
- Chosen documents cannot survive a reload: the claim returns to the method step to pick them again.
- On the waiting step a reload hides the code; "Get a code" gives a new one (as before). That button was not exercised in the browser check.
- A reload on the sign-in code screen, before the claim starts, asks for the phone number again.
- After "Next", keyboard focus returns to the top of the page; Tab reaches the new step from there.
- Real tag names for tags stored with slug-like labels are mended on the venue page only.

## For the merge
- Commit 6335a947c alone has one failing test (it expected the wrong request path); 3303a67cf corrects it. History was not rewritten.
- The assigned branch name starts with the AI vendor's name, which CLAUDE.md does not allow: rename or fast-forward under another name.
- main is one commit ahead (2b0cc6331) and was not merged in here.

## Left
Nothing from the brief.
