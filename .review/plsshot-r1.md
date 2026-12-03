Round: 1
Findings: 8
Blockers: 0
Majors: 0

Reviewed: `git diff 85061070...ba7c748c` (oracle/plsshot against main), against the goal "Store readiness:
screenshot pipeline on test data" and the builder's done list in `.handover/plsshot-build.md` (the builder's
own brief is not in the repo, so the done list restated in that hand-over is what I checked against).

Round 1 earned (decision 144 (6)): yes. The hand-over has a done list with evidence per item, lint,
typecheck and the full mobile test run pasted (650 tests, 3 failing in `src/features/party`, outside this
diff and not touched by it), and a self-check against the brief.

What holds up:
- One command, three store sizes, sizes correct for Apple (1320x2868, 2064x2752) and Play (1080x1920, 9:16).
- Plain RGB output with a real header check; a missing, wrong-size or alpha file fails the run.
- Request filter allows only the run's own 127.0.0.1 origin plus data/blob/about; web sockets refused; a
  blocked request fails the run. Server listens on 127.0.0.1 only, port range 5180-5189 enforced, it closes
  only its own server, no process is killed by name.
- Data: the app's own test fakes plus `packages/fixtures`. Phones there are the unreachable +254 000 range,
  websites are `.example.test`. Names shown (Amani, Wanjiru, Otieno) are common first names with no surname,
  number or photo. No real person's details found in the code paths that feed the screens.
- Output folder is git-ignored; no workflow, lockfile or dependency change.

1. [minor] apps/mobile/scripts/store-shots/run.mjs:107 Only the files this run expects are deleted first. PNGs left by an earlier run (a `--dark` run followed by a light run, a screen renamed or removed from `SCREENS`, a screen later added to `skipDevices`) stay in `store-shots-out/<device>/` beside the new ones, and the run still says it passed. Whoever uploads "the folder" can upload a stale or unchecked picture. Fix: have `verifyOutputs` fail on any `.png` in a device folder that is not in `expectedFiles()`, or clear each device folder's PNGs before the run.
2. [minor] apps/mobile/README.md:47 (and run.mjs:31) "Runs from a clean checkout" needs a browser step the README does not give. playwright-core does not download a browser on install, and the fallback paths are Linux only (`/opt/pw-browsers`, `/usr/bin/...`), so on a clean Mac checkout the run stops with "No Chromium found" unless a Playwright browser is already cached (for example from the admin e2e) or `CHROMIUM_PATH` is set. Fix: add the one-line install (`pnpm exec playwright-core install chromium`, or point at the admin e2e install) to the README steps, and add the usual macOS Chrome path to the fallbacks.
3. [minor] apps/mobile/scripts/store-shots/config.mjs:69 The forbidden-text list misses the fixtures' own test markers: `.example.test` websites and `fx_` Instagram handles (`packages/fixtures/src/venues.ts:351-352`) and the `+254 000` fake phone range. The place page prints "Website: ...example.test · Instagram: fx_..." (`src/features/place/PlaceScreen.tsx:332-333`). Today that line is below the fold so no picture shows it, but a layout change or a taller device would put test-looking text in a store picture and the run would still pass. The check also reads text nodes only, so an input's placeholder or value is never checked. Fix: add `/example\.test/i`, `/\bfx_/`, `/\+?254\s?000/` to `FORBIDDEN_TEXT` with a test case, and include `input`/`textarea` placeholder and value in `visibleText`.
4. [minor] apps/mobile/test/store-shots.test.ts (whole file) `world.mjs` and `server.mjs` have no test, yet they carry the "made-up data only" promise (the wording swap, the flag filter, the user rename) and the server's path guard (`server.mjs:64-65`). Both run in plain Node without a browser. Fix: a test that builds `makeWorld({ now })`, calls `api()` for each route the seven screens use, and asserts no "fixture"/"made-up" text and only `isFakePhone` numbers; and one that asks the server for `/..%2f..%2fpackage.json` and gets 400.
5. [minor] apps/mobile/scripts/store-shots/run.mjs:89 `scrollNearTop` returns false when nothing scrolls, but the result is ignored, so the place picture is quietly taken unscrolled. Today the "photos coming" word check happens to catch it; if that badge's wording changes, an unscrolled picture (mostly grey illustration) passes. Fix: throw "could not scroll to ..." when it returns false.
6. [low] apps/mobile/scripts/store-shots/run.mjs:134-136 The init script rebinds `window.fetch` to work round an app bug (Ask Tilly shows "offline" on the web build, `useTilly.ts`). Right for native store pictures, but it hides the bug from anyone who uses this pipeline as a web check. Fix: open a task for the app fix (the builder already named it) and remove the rebind once it lands.
7. [low] apps/mobile/scripts/store-shots/config.mjs:88 The code comment cites "(CLAUDE.md rule 6)". The repo's rule 8 bars naming the AI vendor in code comments. Fix: "(repo rule 6: preview ports)".
8. [low] apps/mobile/package.json:18 `run.mjs` imports `playwright-core`, which `apps/mobile` does not declare; it resolves only through the root `devDependencies`. Fix: declare it in `apps/mobile` (a lockfile change, so with Nilay's yes) or say so in the README.

Not findings, noted for the store task: pictures are renders of the web build, not device captures (no status
bar, no native map), and the iPad set is the phone layout stretched. The builder disclosed both. A simulator
pass on the Mac before upload is still needed, as the hand-over says.

What ran (this session, from the tip of oracle/plsshot, ba7c748c):
- `timeout 900 pnpm install --frozen-lockfile --config.strict-dep-builds=false`: exit 0.
- `timeout 900 pnpm --filter "@tonightly/mobile^..." build`: analytics, huddle-engine, geo, fixtures: Done.
- `timeout 900 pnpm --filter @tonightly/mobile exec vitest run test/store-shots.test.ts`:
  `Test Files  1 passed (1)` / `Tests  26 passed (26)`.
- `timeout 900 pnpm --filter @tonightly/mobile typecheck` (`tsc --noEmit && tsc -p tsconfig.node.json`): no errors.
- Extra, to check "runs from a clean checkout": `pnpm --filter @tonightly/mobile build:web` ("Exported: dist"), then
  `pnpm --filter @tonightly/mobile store:shots --port 5185 --out <scratch folder>` with no `CHROMIUM_PATH` set:
  exit 0, "store shots: 20 files, all the declared size with no alpha channel". It found the browser through the
  Linux fallback path, so finding 2 stands for the Mac only. Server stopped on its own at the end.
  I looked at android-phone 03-place, 05-plan-vote and 07-me: made-up venues, first names and initials only, no
  phone number, website, handle other than the app's own `@amani.ke`, photo of a person, or test wording.
- Not run: the whole mobile suite (out of scope for a review; the builder's run shows 3 failures in
  `src/features/party`, outside this diff), `--dark`, and a second run for byte-identical output.

Tests: pass
Verdict: minors only
