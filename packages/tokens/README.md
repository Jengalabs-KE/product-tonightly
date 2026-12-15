# @tonightly/tokens

Design tokens for every app. Brand v1 comes from `brand/tokens.json`; brand v2 (Cobalt, decision 34, the look of prototype v2, decision 41) comes from `brand/v2/tokens.json`.

- React Native and shared code: `import { themes, tokens } from "@tonightly/tokens"`.
- Web: `import "@tonightly/tokens/tokens.css"` gives CSS variables (`--primary`, `--bg`, `--space-4`, ...). Dark theme follows the system, or set `data-theme="dark"` on `<html>`.

After you change `brand/tokens.json`, run `pnpm tokens` from the repo root. A test fails if the generated files are out of date.

## Brand v2 (prototype v2)

- `import { themes, tokens } from "@tonightly/tokens/v2"` and `import "@tonightly/tokens/v2/tokens.css"`.
- UI text uses the phone's own font: in the TS file its `fontFamily` is `null` (leave it unset in React Native). Figtree is only for the display styles.
- A test checks every colour, radius, space and theme value against `design/prototype-v2/tokens.css`, and keeps a snapshot of `src/v2/generated.ts`.
- The v1 files stay as they are until the apps move to v2.

## Kit v3 (prototype v3)

`@tonightly/tokens/v3` holds what prototype v3 adds on top of brand v2: the kit roles (card, sheet, fills, hairline, glass, skeleton, map colours, elevation, soft status fills, the art palette) as `kitV3`, and the 13 Nairobi art files as `ART_SVG`. `pnpm generate` reads them from `design/prototype-v3/tokens.css` and `design/prototype-v3/art/`. Mixed colours are written as `#RRGGBBAA`. Lamp amber is in the art palette only, never a UI role.
