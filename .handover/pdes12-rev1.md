# Hand-over: pdes12, review round 1

Status: finished
Model: opus, effort: high

## What I did

Reviewed oracle/pdes12 at b890170a against main (85061070) and the spec `docs/design/FIX-SPEC-2026-12-04.md` at
1288fd5e (`## pdes12`, System rules, file ownership). Report: `.review/pdes12-r1.md`.

Result: 14 findings, 0 blockers, 7 majors, 4 minors, 3 lows. Verdict: fix needed.

The majors, in short:
1. Today is not in the spec's three cards ("Needs a person", "Data health", "Bookings and agents"); no Data health group, no "All clear" tick.
2. Selected nav item is a solid Cobalt pill (pastel in dark); spec says `primary-soft` with `primary-text`.
3. "Tonightly" still visible: the organiser message in `QueueBench.tsx` ("Hello, this is Tonightly."), Claims and Staff pages.
4. Places still opens blank; spec says the last 50 edited places.
5. Sidebar still shows "X2" to "X11" codes; spec says remove unless a real shortcut.
6. Table headers still tinted; buttons not capsules.
7. Screenshots only at 1440: no 1280, no 390, no empty queue, no wrap check at 1280, wrong folder.

Screenshots: looked at `docs/design/admin-polish-2026-12-04/after/` (01-today light and dark, 02-queue light,
02b-queue-bottom dark, 03-places light, 06-sign-in light). Nothing exists in `.shots/pdes12/`. Phone 393 and 320 do
not apply to the staff console; web 390 and 1280 are missing.

## What ran

- `pnpm install --frozen-lockfile --config.strict-dep-builds=false`: done.
- `pnpm --filter @tonightly/ui-web build`: pass.
- `pnpm --filter @tonightly/admin exec vitest run test/unit/polish.test.tsx`: pass, 19 of 19.
- `pnpm --filter @tonightly/admin typecheck`: pass.
- Not run: admin e2e and `pnpm shots` (need the local database and a seeded preview; not in this session).

## Founder said

Nothing in this session.
