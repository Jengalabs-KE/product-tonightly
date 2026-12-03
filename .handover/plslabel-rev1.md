# plslabel-rev1: review hand-over

Status: finished
Model and effort: Opus 5.5, high

What I did: reviewed `git diff 85061070...420df105` (`docs/store/data-safety-and-privacy-labels.md` and the builder's hand-over) against the build brief and the code on the branch.
Report: `.review/plslabel-r1.md`: 8 findings (0 blockers, 0 majors, 4 minor, 4 low). Verdict: minors only.

Main points:
- The draft holds up. Its store blockers are real: deletion and block call routes the API does not serve, there is no privacy address, and there is no contact in the app. Its retention periods and deletion flow match the code.
- Minor fixes are needed. The app does have the personalisation switch, so P12 is wrong. The picked area stays on the phone, so the coarse location row overstates it. The private "not tonight" list is missing from both tables. The photo permission text does not mention posters.

What ran:
- Code checks with grep and `ls` (every cited proof path exists; 31 + 7 libraries counted).
- No tests or typecheck. The diff is one Markdown document and changes no package, so nothing applied. Nothing was counted as passed.
- No `pnpm install` was needed.

## Founder said

nothing
