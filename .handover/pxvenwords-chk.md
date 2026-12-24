# pxvenwords-chk hand-over

Status: finished
Model and effort: as the brief set them (effort medium). The model's name stays out of the repository.

## What changed

- `.review/pxvenwords-chk.md`: the report. **0 blockers, 3 majors, 8 minors. Tests: pass. Verdict: fix needed.**
- No product file changed. The merge was local and was not pushed.

## The three majors

1. "Get booking requests on WhatsApp" works for no real venue: requests cannot be turned on while the terms are a draft, and only tests queue one.
2. With claims open, the pages invite a claim that the server refuses while the terms are a draft.
3. The website form does not lead to a WhatsApp code, a Claimed badge or an editable page.

## Tests

```
web, all venue page tests and legal-links   Test Files  23 passed (23)   Tests  154 passed (154)
site, pnpm test                             # tests 39   # pass 39   # fail 0
```

Web type check and lint, site check and lint: clean.

## Done when

- Checked against `origin/main` on a local merge, not pushed: done (`45c92ed59` with `9da3f1079`).
- Every new sentence checked, WhatsApp on and off, claims open and closed: done, table in the report.
- Any promise left that does not work: yes, majors 1 to 3 and minors 6 to 9.
- Known limits in `.handover/pxvenwords.md` read: done. The first one is confirmed as major 1.
- No legal words written: done.
- Tests of the changed files run: done.
- Nothing fixed; findings in `.review/pxvenwords-chk.md`: done.

## Known limits

- The findings come from reading the code. No claim was sent against a running API or database, and no page was opened in a browser.
- The site build and the API tests were not run.

## What is left

- Someone fixes the words for majors 1 to 3, then one more check.
- For Nilay: should the website form lead to a claimed page by itself? Today it cannot. That is a feature, not wording.
