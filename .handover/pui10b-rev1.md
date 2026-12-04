# Hand-over: pui10b, review round 1

Status: finished
Model and effort: opus, high
Branch: claude/pui10b-rev1-a1-54pogl (from oracle/pui10b at b3e0db95)
Report: `.review/pui10b-r1.md`

## Result

Findings: 7. Blockers: 0. Majors: 2. Verdict: fix needed. Tests: pass.

- Major 1: the screen's context never reaches Tilly. `AskRequest` has no `subject` and the live port drops it, so
  "About Saffron Yard" with "Is it good for a group of 6?" is answered with no place in mind.
- Major 2: the mic is hard-coded on (`voice="available"`), against decision 29 (hide the mic unless the device
  can do it). `useRecorder().available` already says whether it can.
- Minors: "×" then typing still sends a follow-up of the place-bound answer; on `Screen` pages the button has its
  own row above the nav bar, not in it; "Closer to Kilimani" on every plan worldwide; Save and feedback still go
  out offline. Low: the Activity chip promises context it does not send.
- Earned (decision 144 (6)): yes. The brief's checks: `Screen` unchanged without `tilly`; no name or personal data
  in the Ask; offline sends no Ask; light and dark shots fine; talked-about page a known limit.

## What ran

- `pnpm install --frozen-lockfile --config.strict-dep-builds=false`: exit 0.
- `pnpm build` in packages analytics, geo, huddle-engine, fixtures (turbo not used, as in the build hand-over).
- `apps/mobile`: `pnpm lint` pass; `pnpm typecheck` pass.
- `apps/mobile` `timeout 900 pnpm test`: run 1 had 1 failure (`shell-walk.test.tsx`, a theme probe, not in the
  diff; passed alone, 5/5); run 2 `Test Files  44 passed (44)` / `Tests  673 passed (673)`.
- `vitest run src/features/ask/anywhere`: `Test Files  3 passed (3)` / `Tests  49 passed (49)`.
- No CI, no workflow, no database tests, no device check.

## Founder said

Nothing this session.
