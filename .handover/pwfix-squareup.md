# pwfix-squareup

Status: finished

Ran as: model model, effort medium. Kind: build-plus.
Started from `oracle/stack-1224a` (9f6e3dfc7f). `origin/main` (dfcf13d) was already in it, so nothing had to be merged.

## What changed

**M1, web. "Your share is ready" now opens the split that was shared.**
- The notice, and its reminder, open `/night/<id>/square-up`. The person sees their own part, who really paid, and "I've paid".
- `/plans/<id>/square-up` had its own calculator that never read the shared split. It is removed, with its server sum, its people list, its tests and its styles. Nothing else on the web linked to it.
- Old links and bookmarks to `/plans/<id>/square-up` are sent on to `/night/<id>/square-up` (`apps/web/next.config.ts`). It is a redirect there, not in a page, because the first-screen check refuses a page that redirects.

**M3, web and phone. A wrong amount no longer removes the amount boxes.**
- In a custom split the message shows under the list and every box stays, with what was typed. "Share the split" stays off until the sums are right. No shares are shown while they are wrong.
- The same now holds for an amount like 12.5, for letters, and when the bill is cleared to type it again.
- One small change to what people see: "Custom" shows the boxes before a bill is typed, too.

**Phone.**
- M3 was there and is fixed the same way.
- M1 is not there. The notice opens the phone's only Square up, which reads the shared split and names the person who paid. Checked by reading the code and by the phone's payer test. No change needed.

## Tests

Failed first, before the fixes:
- web: `Tests  7 failed | 24 passed (31)` (`share-is-ready.test.tsx`, `pf27.test.tsx`)
- phone: `Tests  1 failed | 99 skipped (100)` (`screens.test.tsx`, the new M3 test)

After the fixes:
- web, the night, plan, activity and feedback folders, `pf27`, `next-config`, `budget`, `lazy-client`: `Test Files  36 passed (36)`, `Tests  862 passed (862)`
- phone, the night folder and `phone-links`: `Test Files  10 passed (10)`, `Tests  230 passed (230)`
- Type checks: web 0 errors, phone 0 errors. Lint of the changed folders: clean on both.
- The redirect was tried on the built web app: 307 to `/night/<id>/square-up`, which answers 200.
- First-screen check: **fails on `/me`, and it failed before this work.** `First screens: 62 measured, 1 over 300.0 KB; biggest /me at 300.0 KB.` The starting commit gives `/me: 300.1 KB of 300.0 KB`. The night's Square up is far under.

The full suite was not run, as the brief asks. No database tests: no API or SQL changed.

## Done when

- M1 fixed: yes, with a test that failed first.
- M3 fixed: yes, with a test that failed first.
- A person sees only their own part to pay and who to pay, as on `/night/<id>/square-up`: yes, it is now the same page. That page also lists who pays what, as it did before.
- Phone checked for both: yes. M3 fixed, M1 not present.
- Tests of changed files and neighbours, and type checks: pass.
- Web first-screen check: run. Not green, because of `/me` (above).

## Known limits

- Not walked again in a real browser with a signed-in person. The tests drive the real page against a stand-in for the API.
- `@tonightly/payments` is now unused by the web app but still in its `package.json` and `next.config.ts`. Left there so the lock file does not change.
- `docs/quality/SCREEN-CLAIMS-2026-12-22.md` row 83 still names the removed file. It is a dated record, so it was left.
- `STATUS.md` was not touched: the orchestrator lands the work.

## Left

- `/me` is a few bytes over the first-screen limit on the stack. Somebody has to trim it before the merge check can pass.
- Minor 16 of the walk: the night page's Square up card still says "Everyone pays <organiser>" when another member paid the bill (`NightView.tsx:218`). It was not in this brief, but it is the same kind of wrong name.
- M2, M4, M5 and the other minors are not touched.
