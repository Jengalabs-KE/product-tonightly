# @tonightly/tokens

Design tokens for every app, made from `brand/tokens.json`.

- React Native and shared code: `import { themes, tokens } from "@tonightly/tokens"`.
- Web: `import "@tonightly/tokens/tokens.css"` gives CSS variables (`--primary`, `--bg`, `--space-4`, ...). Dark theme follows the system, or set `data-theme="dark"` on `<html>`.

After you change `brand/tokens.json`, run `pnpm tokens` from the repo root. A test fails if the generated files are out of date.
