# idecide-app: hand-over

Status: finished

Ran as: the model and effort the brief set (medium). Base: `origin/main` at `43482c62a`. Branch: `claude/idecide-premium-feel-djr921`.

## What changed

- **Ask the group** from a place, an event and New plan: pick a day and a time, make the link.
- **The share sheet opens by itself** with the message written: after the link is made, a suggestion is taken, the time or place changes, "It's on", a call-off and a bring-back. The page says nothing is sent until the person sends it.
- **The organiser's page**: who said yes or no, one tap to take a suggestion, "It's on", typed suggestions with Hide, Remove, Report and the ordinary change of time or place.
- **A plan's link in the app** (`/p/<code>`): Yes, No or Suggest with no account; typed words can be changed and deleted; plain pages for cancelled, over, full and expired links. A place made from the link can be moved to an account.
- **Open a plan link** on Plans, for a pasted link.
- **App links**: the site's two files and the app's setting, both off until the ids exist.
- It is the same group plan in simple mode. No database or API change.

## Files

New, `apps/mobile`: `app.config.ts`, `app/p/[code].tsx`, `app/plan/ask.tsx`; in `src/features/plan/`: `data/guestLink.ts`, `logic/iDecide.ts`, `screens/AskGroup.tsx`, `screens/IDecideHome.tsx`, `screens/LinkPlan.tsx`, `ui/iDecide.tsx`, `ui/OpenLink.tsx`, `ui/WordsCard.tsx`, `ui/wallpapers.ts`, `e2e/i-decide.mjs`, `__tests__/iDecide.test.tsx`, `__tests__/iDecide.logic.test.ts`.

Changed, `apps/mobile/src/features/` (shared with the premium feel groups): `place/PlaceScreen.tsx` and `event/EventScreen.tsx` (one button in the bottom bar), `plan/index.tsx`, `plan/screens/NewPlan.tsx`, `plan/screens/PlanHome.tsx`, `plan/screens/Plans.tsx`, `plan/ui/parts.tsx`, `plan/__tests__/harness.tsx`.

Changed, `apps/mobile/src/shell/`: `Shell.tsx`, `api.ts`, `analytics.ts`, `config.ts`, `links.ts`, `phoneKeys.ts` and two of their tests. Also `apps/mobile/README.md`.

New, `apps/web`: `app/.well-known/apple-app-site-association/route.ts`, `app/.well-known/assetlinks.json/route.ts`, `src/consumer/lib/appLinks.ts`, `src/consumer/test/app-links.test.ts`.

Docs and pictures: `plan/25-i-decide-2026-12-22.md`, `design/idecide-app-2026-12-23/`.

## Tests run

Touched and neighbouring tests only, as the brief asks. Not the full suite.

- `vitest run src/features/plan`: `Test Files 14 passed (14)`, `Tests 195 passed | 2 skipped (197)`. The 2 were skipped before this work.
- `vitest run src/features/place src/features/event src/shell`: `Test Files 31 passed (31)`, `Tests 383 passed (383)`
- web, `app-links.test.ts`: `Test Files 1 passed (1)`, `Tests 2 passed (2)`
- Type check of mobile and web: no errors. Lint of the touched folders: no errors. Web build and phone web export: passed.
- Browser walk on the real API and a private local database: `light ok, 23 pictures`, `dark ok, 23 pictures`
- The two app-link files: 404 with no ids, 200 with made-up ids. `expo config` names the site only when the setting is on.

## Done when

| Line | Result |
| --- | --- |
| An organiser on the phone and three guests (one in the app, two on the web) finish the flow on made-up data | Yes, in a phone-sized browser. **Not run on a real iPhone or Android phone.** The share sheet was a stand-in that recorded the message. |
| A cancelled, full and old link each show a plain page | Yes: pictures 15, 18, 19 (over) and 20 (expired). Full, over and expired were set by hand in the test database. |
| Light and dark pictures are saved | Yes: `design/idecide-app-2026-12-23/`, 23 each. |
| Every sentence on screen is true | Read against the code and the pictures. One wrong line was found and fixed: Plans said "1 person" when two were in, because it counts accounts only. It now leaves the count out for these plans. |

## Known limits

- Try the real share sheet once on each kind of phone, above all after "Call it off", where it opens just after our own sheet closes.
- A tapped link opens the web page until the app links are set up (plan/25 says what is needed). Once on, every plan's link opens the app.
- With app links on, Android would send "Open the web page" back to the app, so that button is hidden there. A guest with no account then has no way from the app to their part of a bill.
- Someone on the plan with their account cannot suggest. Moving a place to an account deletes what was typed; the page says so first.
- The phone offers half hours. A time such as 7:15pm set on the web is kept and shown.
- Typed suggestions: `.review/idecide-phone-r1.md` says staff cannot yet take words out on a server. Settle that before `I_DECIDE_WORDS` goes on.
- To build the packages here, `turbo` failed with "Exec format error", so `pnpm -r run build` was used. Nothing in the repository was changed for it.

## What is left

- Nilay: the site's address, the Apple team id, the Android signing fingerprint, and when to switch it on.
- A try on real phones.

## For STATUS.md

- Done: "I decide" in the phone app (task idecide-app): ask the group, the organiser's page, typed suggestions, a plan's link in the app. Behind `EXPO_PUBLIC_I_DECIDE`, off in release builds. Next: try on real phones; app-link ids from Nilay.

## Founder said

Nothing typed in this session.
