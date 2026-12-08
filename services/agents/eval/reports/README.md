# Bake-off reports

`pnpm bakeoff` writes one Markdown and one JSON report here per run. Commit the ones that inform a decision; they hold no keys or personal data.

## 50-ask picks set (plan/19 3b.2)

`picks-50-<date>.md` and `picks-50-<date>-hand-score.csv` come from the one suggestion engine answering the 50-ask set in `eval/picks/` (made-up catalogue, written rubrics). From `apps/api`:

```
PICKS_REPORT=1 TEST_DB_REUSE=1 npx vitest run test/picks-eval.test.ts
```

The CSV has one row per pick with an empty column to score it good or bad by hand.
