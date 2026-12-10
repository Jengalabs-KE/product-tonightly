# Bake-off reports

Two kinds of report land here. Both hold no keys or personal data. Commit the ones that inform a decision.

- `pnpm bakeoff` (repo root) runs the three free hosts one by one and writes one comparison:
  `<date>-free-hosts.md` and `.json`. It ends with the line `TILLY_BOOKING_HOSTS=...`.
  Each host's own result is also saved in `hosts/<host>.json`, so one host can be re-run alone.
  See `eval/bakeoff/README.md`.
- `pnpm --filter @tonightly/agents bakeoff` runs one provider from the environment and writes one Markdown
  and one JSON report named by the model.

## 50-ask picks set (plan/19 3b.2)

`picks-50-<date>.md` and `picks-50-<date>-hand-score.csv` come from the one suggestion engine answering the 50-ask set in `eval/picks/` (made-up catalogue, written rubrics). From `apps/api`:

```
PICKS_REPORT=1 TEST_DB_REUSE=1 npx vitest run test/picks-eval.test.ts
```

The CSV has one row per pick with an empty column to score it good or bad by hand.
