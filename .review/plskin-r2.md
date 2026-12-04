Round: 2
Findings: (in progress)
Blockers: (in progress)
Majors: (in progress)

Draft, review in progress. Reviewed so far: the 17 resolved files against both parents; no conflict marker left
(`git grep` for markers on 705ecf55 prints nothing). Early findings:

- Round-1 major 4 still open: `features/onboarding/screens/Welcome.tsx:37-39` draws the old `Mark` with label
  "Tonightly" and the old `Wordmark` (spoken name "Tonightly"); `FirstOpen.tsx:23` still draws the old Tonightly `Mark`.
- Round-1 major 3 still open: `features/me/Profile.tsx` not touched by resolve1.
- `TonightScreen.tsx` / `ExploreScreen.tsx`: resolve1 wraps `TrendingNow` in a gutter padding, but the kit header and
  `ItemRow` already add the gutter, so the strip is inset twice; `TrendingNow` still draws with the old kit.

Tests: not run yet.
