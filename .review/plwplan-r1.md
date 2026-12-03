# Review: plwplan, round 1 (part `pages`)

INTERIM. The review is still running. The tests have not run yet, so the `Tests:` line reads `fail` until they have run and passed.

Reviewed: `oracle/plwplan` at fce1642 against `main` at 7cf1cff.

Round: 1
Findings: 6
Blockers: 0
Majors: 0
1. [minor] apps/web/src/consumer/plan/kit.tsx:273 The sheet's Close button is the kit's small glass button, 36 by 36 (`.p2 .gb.sm`). The old one was 40 by 40, and the build's rule is 44 by 44 for every control of a stand-in. Fix: in `plan.css` add `.p2 .plw-sheet .gb.sm { min-width: 44px; min-height: 44px; }` and add it to the 44 by 44 test.
2. [minor] apps/web/src/consumer/plan/PlanHeader.tsx:72 "I'm in", "Maybe" and "Can't make it" lost their busy state. The old buttons took `loading` (spinner and `aria-busy`); the new chips only go `disabled`. Fix: give `Chip` a `loading` prop that sets `aria-busy` and shows the kit spinner, and pass it on lines 72 to 74.
3. [low] apps/web/src/consumer/plan/PlanHome.tsx:122 "Call it off" in the confirm sheet lost its danger look. It was `variant="danger"`; it is now the same filled Cobalt button as "Leave". Fix: give `ActionButton` a filled danger look (the kit's `--error` with `--bg` text) and use it when `confirmLeave === "cancel"`.
4. [low] apps/web/src/consumer/plan/plan.css:206 In dark, the "Pitch a spot" sheet (`grouped`) keeps the light rule's `--bg` background. The kit's dark rule (`v2.css:142`, `.p2.p2-dark .sheet.grouped`) never matches, because the plan root is `p2-system`. Fix: add `html[data-theme="dark"] .p2.plw-root .sheet.grouped { background: var(--sheet); }` and the same under `@media (prefers-color-scheme: dark)` for `html:not([data-theme="light"])`.
5. [low] apps/web/src/consumer/plan/Pitches.tsx:149 The trust label lost its tone: "Unconfirmed" was a warning badge and "Verified" a success badge; all three are now the same grey tag (Verified keeps a seal icon). "Already pitched" (line 223) lost its success tone and tick too. Fix: none needed if the founder accepts the plainer look; else add a warning tag to `kit.tsx`.
6. [low] .handover/plwplan-pages.md:18 The build hand-over gives each command and its result line, but not the pasted output the round-1 check asks for. Fix: paste the last lines of each run next time.
Tests: fail
Verdict: minors only
