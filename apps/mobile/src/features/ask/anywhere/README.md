# Tilly anywhere (UI plan row pui10)

Tilly is one tap away from every screen that has no Tilly bar. A Tilly button sits top right in the
nav bar. It opens the kit's Tilly sheet with three general questions. (When the subject can reach Tilly,
it also shows a chip such as "About Lantern House" and questions made for that screen: see the switch below.)
Tap one, or type, and the answer shows inside the sheet.

Today and Explore keep their Tilly bar and have no button.

## Where the button is

| Screen | How it gets the button |
| --- | --- |
| Activity, plan home, crew (`Members.tsx`), booking tracker (`Booking.tsx`, the `Tracker` views) | `tilly={contextFor(...)}` on `Screen`. `Screen` draws a header row at the top, inside the safe area, with the 44 by 44 button at the right. The row does not scroll. |
| Place, event | `TillyHeaderButton` in their own nav bar, next to Share and Save. |
| Collection (`FeedScreen.tsx`, feed `collections`) | `TillyHeaderButton` in the page header. |
| Talked-about page | Not on this branch yet (row pui08). Give its `Screen` `tilly={contextFor("talk", { name, id })}` and it works. |

## The rules (`context.ts`, no model)

- `contextFor(screen, { name, id })`: the chip label and the subject (a kind and an id).
- `promptsFor(context)`: exactly 3 prompts. Place, event, plan and talked-about have their own set.
  Collection, crew, Activity and the tracker use the Explore set. With no context (after the chip's "×")
  the Explore set too. Never an empty tray.
- `askFor(context, prompt)`: the prompt's words plus the subject's kind and id. Never the name, never
  anything about the person.

## What the sheet does (`TillyAnywhere.tsx`)

- Opening it asks nothing and calls nothing. An Ask goes out only on a tap of a prompt or on send.
- It runs the Ask through the Ask feature's `useTilly` port and draws the turns with `TurnView`.
- States: "Tilly is looking", the answer, nothing found, "Tilly couldn't answer. Try again." (with Try
  again), and "You're offline" (nothing is sent, the words stay in the field).
- The mic and the photo button hand over to the Ask screen (`/ask?voice=1`, `/ask?poster=1`), which
  keeps the microphone consent and the poster flow. A pasted link is only passed on, never fetched.
- Closing the sheet puts focus back on the button.

## The switch (`SUBJECT_REACHES_TILLY` in `context.ts`)

The Ask contract has no `subject` field, and `liveTilly` builds the POST /ask body from named fields, so a
subject never reaches Tilly. Until it does, the switch is **off**: the sheet shows no chip and only the
general prompts (none says "it" or "this"). The per-screen rules above stay, with their tests. `visibleContext`
is the one place the switch is read. The mic shows only when `useRecorder().available` is true.

Follow-up that turns it on: add `subject?: { kind, id }` to `AskRequest`; send it from `liveTilly`; make the
Ask route accept and use it (`apps/api/src/modules/ask/contract.ts` `AskBody` is strict) and narrow its search;
then set the switch to `true`.

## Not done here

- The shots in the build hand-over show the chip and per-screen prompts. They are out of date and not retaken.
- The kit's sheet has one height (medium) and a composer that cannot be switched off, so "pull the sheet
  up for the full chat" and a disabled composer need a kit change. Offline is handled in the sheet.

## Check

```bash
pnpm --filter @tonightly/mobile test      # anywhere/__tests__: context, screen-tilly, anywhere
```

Screenshots: `dev/shots-pui10.mjs` (the command is at the top of the file); output in `.shots/pui10/`.
