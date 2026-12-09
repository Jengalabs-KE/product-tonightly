# Bake-off reports

Two kinds of report land here. Both hold no keys or personal data. Commit the ones that inform a decision.

- `pnpm bakeoff` (repo root) runs the three free hosts one by one and writes one comparison:
  `<date>-free-hosts.md` and `.json`. It ends with the line `TILLY_BOOKING_HOSTS=...`.
  Each host's own result is also saved in `hosts/<host>.json`, so one host can be re-run alone.
  See `eval/bakeoff/README.md`.
- `pnpm --filter @tonightly/agents bakeoff` runs one provider from the environment and writes one Markdown
  and one JSON report named by the model.
