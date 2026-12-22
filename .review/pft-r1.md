# pft review, round 1: motion tokens and design/MOTION.md (M2-01 to M2-04)

Round: 1
Reviewed: `origin/claude/premium-feel-scores-doc-8pbwxp` at 4f2971da against `origin/main` at 8bc1b019 (merge base 8ccac6ff). Only the diff was reviewed. Line numbers are on the reviewed branch.
Findings: 7
Blockers: 0
Majors: 1
Minors: 6

## Findings

1. **Major. On the web app, Reduce Motion gives no fade at all, but the new rule and `design/MOTION.md` promise a 150 ms fade.** `design/MOTION.md:11` and `:81`; cause in `packages/ui-web/src/styles/kit.css:21` (older code, not in this diff).
   - Why: `apps/web/app/layout.tsx:53` puts `tn-root` on `<body>`. Under Reduce Motion, `kit.css:21` sets `animation: none !important; transition: none !important` on everything inside it. That covers every page of `apps/web`, newer `.p2` parts included. So the new Reduce Motion variables have no effect on CSS motion there.
   - How to trigger: load the real token, kit, v2 and guest CSS with `<body class="tn-root">` and Reduce Motion on. In Chromium, `.pl-fade`, `.pl-rise`, the `.card` example from MOTION.md, a fade that uses `--duration-slow` and the guest moon all compute to `none 0s`. Without `tn-root` they do fade.
   - Effect: safe for the person, because nothing moves. But M2-03's rule ("moves become a 150 ms fade") is not true on any web page, and the web groups would write fades that never show. The hand-over does not list it.
   - Smallest fix: one sentence in MOTION.md's Web part: "Today the web app's older kit switches all CSS motion off under Reduce Motion (`kit.css:21`), so things change at once, with no fade." Or, if the fade is wanted, group W1 (owner of `kit.css`) narrows that rule. Narrowing it needs a check of every older animation first.

2. **Minor. "The variables shorten by themselves under Reduce Motion" is only partly true.** `design/MOTION.md:96`, `packages/tokens/scripts/spring.mjs:41`.
   - Only the springs, `slow` and `celebrate` drop to 150 ms. `--motion-duration-state` stays 180 and `move` and `base` stay 240, also through the old `--duration-*` names. The file's own `.card` example fades in 180 ms, not 150, under Reduce Motion.
   - How to trigger: Reduce Motion on, no `tn-root`, read the computed `transition-duration`.
   - Smallest fix: name the ones that shorten ("the springs, `slow` and `celebrate`"), and use `--motion-duration-reduced` for the fade in the example.

3. **Minor. In a browser without `linear()`, one spring variable drops the whole `transition` or `animation` line, fades included.** `packages/tokens/scripts/spring.mjs:44`, `design/MOTION.md:102` and `:106`.
   - How to trigger: tested with a made-up curve name in the same place. The computed `transition` becomes `all` with no time, so the opacity fade in the same list is lost too. An `animation` becomes `none`. The end state still shows, so the page is not broken.
   - `element.animate` does throw (`TypeError: ... is not a valid value for easing`). It is not reachable today: the only call in the repo is `packages/ui-web/src/v2/motionStory.tsx:41`, and it passes `cubic-bezier` curves only. No screen reads `MOTION.spring` or `--motion-spring-*` on the web yet.
   - Smallest fix: have the build also write `@supports not (transition-timing-function: linear(0, 1))` that sets each `--motion-spring-<name>` to `var(--motion-easing-standard)` (`pop` to `--motion-easing-pop`), before the Reduce Motion block.

4. **Minor. The springs are cut at "within 1%", which shows on long moves.** `packages/tokens/scripts/spring.mjs:19` and `:30`, `design/MOTION.md:10`.
   - Web: the last step jumps from 0.988 to 1 (`gentle`) in about 13 ms. On a 480 px sheet that is a 5.8 px snap, after a step of 1.4 px. Not reachable today; M6-10 (web sheets) would show it.
   - Phone: the same springs reach 1% in 171 to 341 ms, but 0.1% in 279 to 474 ms. `Animated.spring` with its default rest limits stops at about 406 (`snappy`), 637 (`smooth`), 597 (`gentle`) and 627 ms (`pop`). So "Nothing takes longer than 350 ms" is not strictly true on the phone. `gentle` and `pop` already behaved like this.
   - Smallest fix: divide the web points by the last computed value so the curve ends at 1 without a jump (not needed for `pop`), and say in MOTION.md that a phone spring looks settled within 350 ms.

5. **Minor. The Stamp haptic is not what the code or the 4 Dec spec says.** `design/MOTION.md:148`.
   - It says `success`, then `soft`. `packages/ui-native/src/v2/playParts.tsx:276` plays `success` only, and so does `docs/design/FIX-SPEC-2026-12-04.md:135`. The second buzz comes from the older `design/prototype-v2/MOTION-AND-PLAY.md:90`, whose effects MOTION.md says it overrules.
   - Smallest fix: write `success`, once.

6. **Minor. The job table reads as how things work now, but several rows are the target.** `design/MOTION.md:44` onwards.
   - Examples: phone press says `snappy`, but `usePress` (`packages/ui-native/src/v2/motion.ts:67`) runs timed, 120 in and 180 back. Sheets say `gentle`, but the web sheet runs on the standard curve at 240 ms (`packages/ui-web/src/v2/v2.css:138`). The plan (M8-01) says toasts have no motion yet. Only the haptics part says it is not live.
   - Smallest fix: one line above the table: "This is what to build. The kits get there in M3 to M8."

7. **Minor. The web motion gallery now states something untrue.** `packages/ui-web/src/v2/motionStory.tsx:15`, `:24` and `:25` (not in this diff).
   - It says the web has no springs, and shows `gentle` and `pop` as 240 ms. The web table now gives both 320 ms `linear()` curves. The hand-over says the galleries lack the new names, but not that these two rows are wrong.
   - Smallest fix: group W1 uses `MOTION.spring.*` in those rows, with a `CSS.supports` check first (see 3).

## What was checked and is right

- **Times and curves.** Each spring was worked out again by a separate step-by-step integration, not the branch's formula. Every curve point is within 0.001 of it, except the last point, which is set to 1 on purpose (see 4).

| Spring | Reaches 1% at | CSS time | Peak |
| --- | --- | --- | --- |
| `snappy` | 170.9 ms | 180 ms | 1.0015 |
| `smooth` | 340.8 ms | 350 ms | 1.0000 |
| `gentle` | 317.3 ms | 320 ms | 1.0000 |
| `pop` | 314.9 ms | 320 ms | 1.0319 |

- **Reduce Motion in the variables.** Read back in Chromium on `:root`, `.p2` and `.p2.p2-dark`, with the style sheets in two orders, and for the admin and guest sets alone. All four springs, `slow` and `celebrate` become 150 ms on the standard curve. `--duration-slow` and `--duration-celebrate` follow, with `--ease-standard`.
- **Reduce Motion on the phone.** `MOTION.rule(true, ...)` gives no move and 150 ms. Every place in the kit that uses a spring (`Sheet`, `Pop`, the motion gallery) asks `useReducedMotion` first and fades. `MOTION.slow` and `MOTION.celebrate` are plain numbers, so a screen must ask; MOTION.md says so. No phone screen reads either yet.
- **Old names.** None lost. The only values that changed are `slow` (240 to 300) and `celebrate` (240 to 350), both on purpose. Readers of the two: web, only `apps/web/app/(guest)/_styles/guest.css:208` (`celebrate`, now 350 ms); phone, none; admin, none; site, none (it has its own `--dur-*` copy, not regenerated). No other file sets or falls back on the `--motion-*` names.
- **Generated files.** The token build and both kits' two sync scripts were run on a clean copy. `git status` was empty after, so every generated file matches.
- **Merge.** A trial merge with `origin/main` has no conflicts.

## Tests

Tests: pass

```
packages/tokens      Test Files  3 passed (3)      Tests  21 passed (21)       typecheck 0
packages/ui-web      Test Files  15 passed (15)    Tests  1303 passed (1303)   typecheck 0
packages/ui-native   Test Files  16 passed (16)    Tests  1276 passed (1276)   typecheck 0
```

Not run: the `apps/web`, `apps/mobile` and `apps/admin` tests, lint, a real phone, a real browser without `linear()`.

Verdict: not clean. No blockers, one major. The tokens and generated files are right. Finding 1 can be closed with one sentence in `design/MOTION.md`; 2, 5 and 6 are one-line edits to the same file.
