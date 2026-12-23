# Motion and haptics: which one to use

For anyone building a Plansy screen. Pick the job in the table and use that motion. Do not invent a time, a curve or a spring.

The bar is the ten points in `plan/23-premium-feel-and-motion.md`. Where this file and `design/prototype-v2/MOTION-AND-PLAY.md` give different times or effects, use this file.

## The three rules

1. **Motion answers a person.** It shows that a tap landed, where a thing came from, or what changed. If it does none of these, leave it out.
2. **Calm.** One idea moves at a time. Nothing takes longer than 350 ms. Nothing loops.
3. **Reduce Motion switches it off.** Every move becomes a 150 ms fade.

## The names

Import from the kit: `MOTION` and `useReducedMotion` from `@tonightly/ui-native/v2` (phone) or `@tonightly/ui-web/v2` (web).

### Times, for fades, colour and timed steps

| Phone and web TS | CSS | ms | Use it for |
| --- | --- | --- | --- |
| `MOTION.press` | `--motion-duration-press` | 120 | Press in. A chip or tab changing colour. |
| `MOTION.reduced` | `--motion-duration-reduced` | 150 | The Reduce Motion fade. A short cross-fade between tabs or web pages. |
| `MOTION.state` | `--motion-duration-state` | 180 | Press release. A change in place: toggle colour, count roll, content replacing a skeleton, anything leaving. |
| `MOTION.move` | `--motion-duration-move` | 240 | A timed move across the screen: toast in, card insert. |
| `MOTION.slow` | `--motion-duration-slow` | 300 | A big move the eye must follow: a web card growing into its page. |
| `MOTION.celebrate` | `--motion-duration-celebrate` | 350 | The one big moment, when it is timed. The longest there is. |

The curve is `MOTION.curve` (CSS `--motion-easing-standard`). `MOTION.popCurve` (CSS `--motion-easing-pop`) is only for one-shot joy.

### Springs, for movement

| Spring | Feel | Use it for |
| --- | --- | --- |
| `snappy` | Instant, under the finger (about 0.2 s) | Press scale, switch and segment thumbs, chips, map pin size. |
| `smooth` | Lands softly, no bounce (about 0.35 s) | A result, a new card or block, a toast, a new chat turn, a thrown card settling. |
| `gentle` | Firm, no bounce (about 0.3 s) | Sheets, page pushes, the booking pass. |
| `pop` | One small overshoot, once | A vote, a reaction, a Stamp, "It's on." Never on money or booking screens. |

- Phone: `MOTION.spring.snappy` is a spring config. Pass it to Reanimated's `withSpring` or to `Animated.spring`. It looks settled within 350 ms; its last fraction of a pixel runs longer.
- Web CSS: each spring is a curve and a time: `--motion-spring-snappy` and `--motion-spring-snappy-duration`. Use both together.
- Web TS: `MOTION.spring.snappy.easing` and `MOTION.spring.snappy.duration`.
- The `--motion-*` variables come with the kits' CSS. In the newer kit they sit on its `.p2` root.

## Which motion for which job

This is what to build. The kits get there in M3 to M8.

| Job | Motion | Do | Don't |
| --- | --- | --- | --- |
| Press anything tappable | Scale to 0.97, dim to 0.85. Phone: `snappy`. Web: in over `press`, back over `state`. | Answer within 100 ms. In a grouped list, highlight the row instead of scaling it. | Press feedback on a disabled control. |
| Switch, segment, chip, map pin | `snappy` | Slide the thumb. | Jump the thumb or the pin size. |
| Vote card, time slider, sheet, swipe row | Follow the finger exactly. On release, carry on at the finger's speed: `smooth` for cards, `gentle` for sheets. | Let a new touch catch it mid-move. | Use a fixed time after a drag. |
| Sheet opens and closes, page push | `gentle` | Back reverses the way in. | Make a sheet vanish with no closing move. |
| Card opens into its page | Shared move. Phone: the native one. Web: `slow`. | Grow from where the card was, and go back there. | Move more than the card that was tapped. |
| Web page swap, tabs inside a page | Cross-fade over `reduced` | Keep the tab bar still. | Slide the whole web page. |
| Content arrives | Fade and rise 8 px (phone: `useAppear`; web: `smooth`) | Reserve its space first. | Push other things down. |
| Count changes | Roll (phone: `useRoll`; web: `Pop`) | Use steady-width digits. | Jump. |
| Loading | A skeleton shaped like the content, then fade the content in over `state` | Keep old content on screen while it reloads. | A spinner in the middle of a page. A shimmer. |
| Toast or Undo | In with `smooth`, out over `state` | | Pop in or out. |
| Your vote, a reaction | Icon pops once (`pop`) | | Particles. |
| A plan is decided ("It's on.") | Tick pops once (`pop`), title fades and rises | One per screen. | Confetti, a loop, a forced wait. |
| The result is revealed, "You're booked." | One `smooth` spring of about 24 px | Show it as soon as it is known. | Bounce. |
| Booking pass | Slide up 24 px and fade, `gentle` | | `pop`. |
| Stamp, streak, XP, drop | One-shot, as the kit plays it (`Pop`) | One celebration at a time. | Replay while the person looks. |

## Do

- Animate `transform` and `opacity` only.
- Run phone animation off the JavaScript thread.
- Change the screen first, then send. If the server says no, put it back and say so. Never show a consent, a payment or "home safe" as done before the server has it.
- Keep a person's place: scroll position and the card they came from.

## Don't

- Animate width, height, top, margin or padding.
- Loop. The only spinner is inside a button, after 300 ms.
- Make anyone wait for an animation before the next tap counts.
- Stagger a long list.
- Write your own milliseconds, `cubic-bezier` or spring numbers in a screen.

## Reduce Motion

Under the phone's Reduce Motion, Android "Remove animations", the app's own switch, or `prefers-reduced-motion`: every move, scale and spring becomes a 150 ms fade. The press keeps its dim and drops its scale. Haptics stay. Nothing is lost: counts, states and rewards are the same.

On the web, one rule does this for the whole page (`packages/ui-web/src/styles/kit.css`, the `.tn-root *` rule, on `<body>`): every transition becomes a 150 ms fade of opacity and fill, and every keyframe animation is off. An animation that should still fade needs its own `prefers-reduced-motion: reduce` rule, with `!important`.

**Phone**

```ts
const reduced = useReducedMotion(); // sees the phone's setting and the app's own switch
if (reduced) Animated.timing(v, { toValue: 1, duration: MOTION.reduced, useNativeDriver: true }).start(); // opacity only
else Animated.spring(v, { toValue: 1, ...MOTION.spring.smooth, useNativeDriver: true }).start();
```

- Import `useReducedMotion` from the kit. Reanimated has a hook with the same name that does not see the app's switch.
- `MOTION.rule(reduced, MOTION.move)` returns `{ moves, duration }` if you need the rule as data.

**Web**

Write movement only for people who allow it. Under Reduce Motion the spring, `slow` and `celebrate` variables become 150 ms by themselves; `press`, `state`, `move` and `base` keep their times. No variable can stop a `transform`.

```css
.card { transition: opacity var(--motion-duration-reduced) var(--motion-easing-standard); }
@media (prefers-reduced-motion: no-preference) {
  .card { transition: opacity var(--motion-duration-state) var(--motion-easing-standard),
                      transform var(--motion-spring-snappy-duration) var(--motion-spring-snappy); }
}
```

A browser without `linear()` gets the plain curve in the spring variables (`pop` gets the pop curve), so the thing still moves. In `element.animate`, an unknown curve still throws: check `CSS.supports("animation-timing-function", easing)` first.

## Haptics

Use `useHaptics()` from the phone kit. Haptics follow the phone's own setting. (The app has no switch of its own for them yet, and none will be felt until M3-01 mounts `HapticsProvider`.) A haptic confirms something the person did. Taps that only take you somewhere stay quiet.

### Taps

| Tap | Haptic |
| --- | --- |
| The filled (main) button | `light` |
| The main button on a plan card | `medium` |
| Other buttons and icon buttons | none |
| Change tab | `selection` |
| Segment, switch, chip, choice tile | `selection` |
| Star or rating dot | `selection` |
| Vote: In, Maybe, Pass | `selection` |
| Reaction (Yummy, Helpful, Found it), save, follow | `light` |
| Card, list row, link, "See all", back, close, map pin | none |
| Delete, leave, remove, call a plan off | `warning` |
| A disabled control | none |

The work list (M3-06) says `light` for switches and segments. This file keeps `selection`, as set on 4 Dec (`docs/design/FIX-SPEC-2026-12-04.md`).

### Gestures

| Moment | Haptic |
| --- | --- |
| A dragged vote card passes the line | `medium` |
| Each step of the time slider | `selection` |
| A swipe action arms, or a long-press menu opens | `medium` |
| Pull to refresh reaches its point | `light` |
| A sheet opens | `light` |
| A sheet snaps or closes | none |

### Moments

| Moment | Haptic |
| --- | --- |
| Pitch added | `light` |
| "It's on.", "Everyone's in.", the result is revealed, "You're booked.", "I'm here" | `success`, once |
| A change had to be undone because it failed | `error` |
| Stamp earned | `success`, once |
| Streak grows | `rigid` |
| Drop opens | `medium` |
| XP ring fills | `soft` |
| Level up | `success` |
| Rank up | `light` |
| Live counts, "new from friends", skeletons, toasts, anything you did not do | none |

"Home safe" gets `success` only once the server has it.

## Changing a value

The one source is the `motion` block of `brand/v2/tokens.json`. (The block in `brand/tokens.json` is not used.) Then run:

```sh
pnpm tokens
for p in ui-web ui-native; do (cd packages/$p && node scripts/sync-tokens.mjs && node scripts/sync-v2-tokens.mjs); done
```

The web spring curves and their times are worked out from the spring numbers. Do not write them by hand. Each curve ends on its target without a jump.
