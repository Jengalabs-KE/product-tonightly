Status: finished
Model and effort I ran as: sonnet, medium
What I did: Copied attempt 1's four optimistic files (findings 1 and 2) and committed them with my own trailer.
Added `apps/mobile/public/index.html` (Expo "single" template, page colour, theme-color metas, viewport-fit=cover) and deleted `+html.tsx`.
Fixed the reskin test and the `coldOpen.ts` comment, and added two cases in `frame.test.tsx` that read the HTML and check it against `themeColors`.
Files changed:
- apps/mobile/public/index.html (new)
- apps/mobile/app/+html.tsx (deleted)
- apps/mobile/src/shell/coldOpen.ts (comment)
- apps/mobile/src/shell/__tests__/frame.test.tsx (2 new cases)
- apps/mobile/src/shell/__tests__/reskin.test.tsx (line reading +html.tsx dropped)
- apps/mobile/src/shell/optimistic.ts, apps/mobile/src/shell/__tests__/optimistic.test.tsx (from attempt 1)
- apps/web/src/consumer/lib/optimistic.ts, apps/web/src/consumer/test/optimistic.test.ts (from attempt 1)
- .handover/pdes03-fix2.md
Wiring files touched: none (`app.json` untouched, `web.output` stays "single")
Tests run and result:
- apps/mobile `npx vitest run src/shell/__tests__/optimistic.test.tsx src/shell/__tests__/frame.test.tsx src/shell/__tests__/reskin.test.tsx`: pass. `Test Files  3 passed (3)`, `Tests  89 passed (89)`
- apps/web `npx vitest run src/consumer/test/optimistic.test.ts`: pass. `Test Files  1 passed (1)`, `Tests  15 passed (15)`
- `pnpm --filter @tonightly/mobile typecheck`: pass (no errors)
- `git grep "+html" apps/mobile`: no output
Self-check against the brief:
- No-key writes do not touch each other, and same-key newest-fails ends on what the server accepted or on the start: attempt 1's code and tests, copied unchanged. They pass in mobile (optimistic.test.tsx) and web (optimistic.test.ts).
- `public/index.html` paints `#F5F6F8` by default and `#17181C` under `prefers-color-scheme: dark`, in `<head>`: the new frame.test case parses the style block and compares to `themeColors.light.bg` and `themeColors.dark.bg`. Passes. The light rule comes before the media rule (also tested).
- Both `theme-color` metas, `viewport-fit=cover`, `%WEB_TITLE%`, `lang="%LANG_ISO_CODE%"`, `<div id="root">`: second new frame.test case. Passes.
- `+html.tsx` gone, nothing relies on it: reskin.test passes, `git grep "+html" apps/mobile` is empty.
- Typecheck passes.
Known limits:
- The web build is not run here and the `cold-open-*` shots are not retaken, so the built page is not checked by eye.
- The colours in the HTML are copied as hex (a static file cannot import `themeColors`); the frame test fails if they drift from the tokens.
- The template comes from the installed `@expo/cli` 58.1.22 (`static/template/index.html`), with `expo-reset` kept as is.
- Environment note: `pnpm install` stops on "Ignored build scripts" (esbuild, sharp) after linking everything, and `turbo run build` fails with "Exec format error". I built `analytics`, `fixtures`, `huddle-engine` and `geo` by running `pnpm exec tsc -p tsconfig.build.json` in each. Nothing from this is committed.
- Findings 4 to 16 are not in this part.
What is left or risky: nothing
Blocked on: n/a

## Founder said
nothing
