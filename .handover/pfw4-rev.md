# pfw4-rev hand-over (first review of pfw4: web Me, Takes, Seen, Plus)

Status: finished

23 Dec 2026 (UTC). Ran as: the model set in the brief (named in the session's reply, not here), effort high. No helpers were started. Nilay typed nothing in this session.

## Result

`.review/pfw4-r1.md`: 0 blockers, 0 majors, 6 minors. Tests: pass. Nothing found should hold the landing.

Reviewed `pfw4-product-tonightly-nv5b1y` at `48c2bcdce`, merged locally with `origin/main` at `9dda6650e`. The merge was clean and was not pushed.

## What changed

Two files: this one and `.review/pfw4-r1.md`. No code.

## Tests run

```
apps/web  vitest run (all)       Test Files  119 passed (119)   Tests  2026 passed (2026)
apps/web  tsc --noEmit           exit 0
apps/web  eslint .               exit 0
apps/web  first-screen-check     61 measured, 0 over 300.0 KB
```

Also 11 checks in Chromium, 390 px wide, on the built page with made-up replies. The results are in the review.

## Done when

- **Reviewed on a local merge with main, not pushed:** yes.
- **Judged against the brief and `design/MOTION.md`:** `MOTION.md` yes. The pfw4 brief is not in the repository, so I used the W4 rows of the scores file, `plan/24` and the hand-over.
- **Looked for behaviour that changed or got worse:** yes. One case: a failed refresh lost its "Try again" (finding 1).
- **Diff tests, type check and lint run:** yes, above. All of `apps/web`, not only the changed folders.
- **Report only, counts and "Tests: pass/fail" at the top:** yes.

## Known limits

- `turbo` could not start in this container, so its package scripts were run directly.
- What main does was read from its code, not played.
- Not checked: Safari, a real phone, the real API, dark mode, laptop width.

## What is left

- The six minors, for whoever next touches these pages.
- Privacy (shift 0.321) and `NoAccountMe.tsx` are still open for M4-09 and M9-12. Another open branch, `pf18-fix3`, changes those files.
- The pfw4 branch name and this one carry a vendor name (decision 146). Rename them when landing.
