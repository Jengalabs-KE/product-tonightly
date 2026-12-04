# Crew ideas (UI plan row pui16)

The crew page shows "Ideas for this crew": 3 cards that fit everyone. Tilly's picks for a plan use the same shelf and the same rule. The crew page also has the Tilly button in the nav bar (row pui10).

## The rule (`shared.ts`, no model)

A crew or plan screen is shared, so a reply made `for: plan` is cleaned before it is drawn:

- Only public reason codes show (time, price, "Takes groups of 6"). A personal, sensitive or unknown code is dropped. At most 2 reasons a card, 3 cards a shelf.
- A reason, title or meta line that names a crew member, a diet, an allergy, an age limit or "you" is dropped.
- No face line ("Wanjiru went"). A rating from a named source is fine.
- Hard limits are applied by the server and never named. The reply's `leftOut` (a count by reason) and `personalised` are never read.

## The left-out line is OFF

The UI plan asks for "N left out for the group's settings". The spec (part 4) says a Plan screen shows no left-out line and its reply carries no `leftOut`, because in a small group a count hints at one member's diet or age. The two disagree, so the line is built and tested but not drawn: `GROUP_LEFT_OUT_LINE = false` in `shared.ts`. To turn it on, set it to `true` and make the server send `leftOutForGroup` (one whole number for the group). This is Nilay's call.

## Where the ideas come from (`port.tsx`)

The Explore route (`find_things` with `for: plan`, row pex35) is not built. The screens use a port. With `EXPO_PUBLIC_CREW_IDEAS=fixture` it is the made-up Nairobi in `fixture.ts` (the web address picks a state: `?ideas=slow`, `empty`, `error`). Otherwise it is the "not available" port: the shelf draws nothing and no made-up place ever shows. When the route lands, a live port replaces `unavailablePort` in `defaultPort()`.

## Mounts

- `app/crew/[crewId]/index.tsx` mounts `CrewScreen`.
- `TillyPicksForPlan` is ready for the plan screens to mount (`Pitch.tsx` and `PlanHome.tsx` are another row's files).

## Check

```bash
pnpm --filter @tonightly/mobile test      # src/features/suggest/crew/__tests__
```

Shots: `dev/shots-pui16.mjs` (the command is at the top of the file); output in `.shots/pui16/`.
