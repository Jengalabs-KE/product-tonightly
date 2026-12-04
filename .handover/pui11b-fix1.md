Status: finished
Model and effort I ran as: sonnet, medium
What I did: A poster that cannot be read now shows the empty "Check what we read" form with a true line, so typed details can be sent; with no port the card says sending is not switched on. Turns and cards are drawn in one keyed list, so a card keeps its edits and is read once when Tilly gets a new turn. Offline, a lone pasted link stays in the field; a host with several trailing dots is no longer `web`.
Files changed:
- apps/mobile/src/features/ask/anywhere/shared/PosterCard.tsx (new words, empty form for "unavailable", no-port line)
- apps/mobile/src/features/ask/anywhere/shared/posters.ts (`unavailable` carries the port's draft with empty fields)
- apps/mobile/src/features/ask/anywhere/shared/useLinksAndPosters.tsx (`interleave` replaces `before`; `onPasteLink` returns whether it made a card)
- apps/mobile/src/features/ask/anywhere/shared/links.ts (`hostOf` strips all trailing dots)
- apps/mobile/src/features/ask/anywhere/TillyAnywhere.tsx (one keyed list; field emptied only when a card was made)
- apps/mobile/src/features/ask/anywhere/dev/shots-pui11.mjs (new words)
- tests in apps/mobile/src/features/ask/anywhere/__tests__: links-cards, links-sheet, links, anywhere
Wiring files touched: none
Tests run and result:
- Builds of packages/analytics, fixtures, geo, huddle-engine: pass.
- `pnpm exec vitest run src/features/ask/anywhere`: pass. "Test Files 6 passed (6)", "Tests 238 passed (238)".
- `pnpm run typecheck`: pass (no errors).
- `pnpm exec eslint src/features/ask/anywhere`: pass (no output).
- No database test needed: NOT RUN (none touched).
Self-check against the brief:
- Live-shaped port returning `readFrom: "nothing"` shows an empty form with a true line and the typed details are sent; nothing is sent before the tap: links-cards.test.tsx "a live-shaped port that reads nothing…".
- No port: the card says "I can't read images yet, and sending isn't switched on in this version." and shows no form: links-cards.test.tsx "no port…".
- Edits and rights switch survive new Ask turns: links-sheet.test.tsx "a poster card keeps its edits…". Port calls (submission/poster) count is unchanged after two Asks, so the image is read once. The link card test checks the very same DOM node survives an Ask.
- Offline lone link stays in the field: anywhere.test.tsx "offline: a lone pasted link stays in the field…".
- Trailing dots: links.test.ts adds `https://instagram.com../p/x` and `https://www.tiktok.com.../@lantern/video/1` (social) and `https://./x`, `https://.../x` (refused).
Known limits:
- I did not run the new remount test against the old code to see it fail; the cause (card changing parent) is removed by design.
- In the sheet test the "read once" count uses the fake API's call log filtered by "submission" or "poster", not a spy on `read`/`readPoster` directly (the fixture port is built inside the app). The link test checks node identity instead of the reader call count.
- shots-pui11.mjs was only edited for the new words; I did not run it.
What is left or risky:
- The other minors and lows of `.review/pui11b-r1.md` are left as the brief said.
- `tail` is kept in the hook for a sheet with no turns (the test harness uses it); the app uses `interleave`.
- When a poster is unreadable and the live server made a draft, that draft still has the poster and is deleted after 7 days if the person never sends it. That is true of any unsent draft.

## Founder said
nothing
