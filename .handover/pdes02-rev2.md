# Hand-over: pdes02 rev2 (review round 2)

Status: finished
Model: opus, effort: high
Branch: claude/pdes02-rev2-a1-k4ismn (base oracle/pdes02 at 2091d4cf)
Report: `.review/pdes02-r2.md`

## Result

- Round 2 found 4 findings: 0 blockers, 0 majors, 2 minors, 2 lows. Tests pass. Verdict: minors only.
- I looked at all 27 pictures in `docs/design/fix-2026-12-04/pdes02/`:
  - 5 route cards and 7 drawn cards
  - 6 web home shots
  - 3 phone shots from the web build
  - 5 asset previews and 1 rendering of the served icon
- All 27 are under 150 KB. Each one matches its README line. No preview or web-build picture is passed off as a device shot.

## Round 1's major (no after shots)

Fixed in part. What is left is now finding 1, a minor.

These are now shot: all card routes, the drawn card states, web `/` at every spec size, and phone sizes from the Expo web build. The icon and splash files are shown as composites, and the README says what they are.

These are still not shot:
- the home-screen icon, which is an acceptance line
- the native splash in light and dark
- the Android icon under its mask

The reasons are true here:
- An iOS simulator needs macOS.
- There is no `/dev/kvm` here, so an Android emulator cannot run.
- The Expo web build draws no native splash.
- The web app has no manifest, so the spec's "web build manifest" route is closed too (round 1 finding 6).

`app.json` uses the documented Expo 58 shapes, and nothing seen is wrong. So I graded what is left as minor. The acceptance line needs a Mac simulator run before it can be ticked.

## Who owns the old-brand screens

- Web `/` wordmark, hero and all-caps date line: pdes11 part a (`Logo.tsx`, `(consumer)/page.tsx`, `consumer.css`).
- `Nav.tsx`: pui02.
- Phone welcome screen ("Tonight, sorted."): pdes04 Onboarding (`Welcome.tsx`).

None of these is pdes02's work.

## Tests (pasted result lines)

- `pnpm install --frozen-lockfile --config.strict-dep-builds=false`: "Done in 6.8s"
- `pnpm --filter "@tonightly/web^..." run --if-present build`: geo, payments, fixtures, ui-web "Done"
- `pnpm --filter @tonightly/web exec vitest run src/consumer/test/brand-assets.test.ts`: "Test Files  1 passed (1)", "Tests  24 passed (24)"
- `pnpm --filter @tonightly/web typecheck`: `tsc --noEmit`, exit 0
- I also redrew the cards with `CARD_OUT` and compared them with the shipped JPEGs. They are the same apart from JPEG noise.

## Founder said

(nothing)
