# ps204lf rev1: review round 1 of the place photos landing fix

Status: finished
Model: Opus 5.5, effort high

## What I did

- Reviewed `git diff f467cc59...origin/oracle/ps204lf`: one grant of `private.can_manage_place_photos` to
  `service_role`, one database check, the build hand-over.
- Checked that round 1 was earned: yes on all three points.
- Followed every ps204 call path in the API (venue add, remove and upload; the place photo list; Take photo copies)
  for another missing right: none found.
- Read the newer migrations on `origin/main` for a revoke, name or order clash.
- Report: `.review/ps204lf-r1.md`. 1 finding, a minor; 0 blockers, 0 majors. Verdict: minors only. Tests: pass.

The minor: main's ps2011 data-quality counts (`20261209110000_ps2011_01_data_quality.sql:77` and `:105`) count every
`place_photos` row, so once ps204 lands they also count removed venue photos. Fix in a small migration at landing.

## Tests run (local Supabase in Docker, databases rebuilt from zero)

- `place-photos.test.ts`: 8 of 8 passed.
- `place-photo-list.test.ts` and `coverage.test.ts`: 12 of 12 passed.
- `photo-consent` through the Takes config: 8 of 8 passed.
- `supabase test db` on the ps204 and 001 coverage files: Tests=1616, PASS.

## Known limits

- Only the targeted tests above, no full suite, no lint or typecheck (the change has no TypeScript).
- I did not re-run the failing "before" case; the builder pasted it, and the direct rights check in the built database
  shows the grant is what lets the service key call the function.
- In this cloud session `pnpm db:start` needed the Docker network created by hand, and the API's packages were built
  with `pnpm -r` because turbo could not spawn processes here.

## Founder said

nothing
