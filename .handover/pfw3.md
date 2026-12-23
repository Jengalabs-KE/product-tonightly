# pfw3: premium feel, group W3 (PF33, PF34): web plans and the night

Status: finished

Model: sonnet. Effort: high (as the brief set it).

Started from `origin/main` at 615c97d73. Took in 41ff0ef42 (API and STATUS only) before finishing.

## What changed

| Item | Fix | Test |
|---|---|---|
| M4-08 press answer | Main already answers a press on plan rows, occasion tiles, friend chips and square-up rows (W1's kit rule), so those were skipped. Three things still did not: "More options" on New plan, the tick rows (such as Hide votes) and the album's consent tick. Each now dims and shrinks a little. Under Reduce Motion it only dims. | `plan/_tests/going-back.test.tsx` ("M4-08: the press rules drop their movement...") |
| M6-12 going back | The plan page, the Plans list and Today's strip keep the last answer in memory, show it at once and read it again. A failed re-read keeps the list and says it may be out of date. It is emptied when a sign-in ends, and after leaving, joining or making a plan. Nothing is written to the browser. | `plan/lastAnswer.test.tsx` (sign-out and refused sign-in, with the real session code); `going-back.test.tsx` (list, plan, another person) |
| M8-10 "Deciding" | The 1.2 s minimum hold is gone. "It's on" moves up into place once (the kit's smooth spring, 24px), only for someone who was watching while the plan was open. No movement under Reduce Motion. | `going-back.test.tsx` (moves on at once; settles only for a watcher; rule sits behind the motion setting) |
| M9-11 jumping pages | Today holds the plan strip's space before the first paint for someone signed in, at last time's height. Plan, list, booking, square-up and night loading states are now drawn in the page's shape (the night's spinner is gone). The "Got a code?" card waits for the list. The crew picker on New plan moved to the end of the form so it cannot push what is being read. | `going-back.test.tsx` (strip); `views.test.tsx` snapshots; `night/_tests/night.test.tsx` ("loading") |

The footer jump on the night page was already fixed on main (W1).

One new browser key: `tn.home.strip` (the strip's height in pixels, no personal data, cleared at sign-out).

## Measured (built app, stand-in API with made-up data, desktop Chromium at 390px, slowed line)

Layout shift, main then now:

- Today: 0.197, now 0.011 on a first visit and 0 after.
- Plans: 0.087, now 0.
- New plan, plan, square up, night, night square up: 0, still 0.
- Booking: not measured on main (the stand-in could not draw it); now 0.

Also seen:

- With the API silenced, going back showed the Plans list, and going forward showed the plan, with no skeleton.
- With Reduce Motion, "It's on" has no animation. Without it, one 0.35 s settle.

Press check: 1,153 presses across the drawn page states. Everything answered except the dark backdrop behind an open sheet, which is not a button and stays still on purpose.

## Tests run

Only the plan and night folders and the two tests beside them, as the brief says. The full suite was not run.

`npx vitest run src/consumer/plan "app/(consumer)/night" src/consumer/test/browserKeys src/consumer/test/signed-out` (in `apps/web`):

```
 Test Files  29 passed (29)
      Tests  775 passed (775)
```

- Type check (`tsc --noEmit`): clean.
- ESLint on the changed files: clean.
- First-screen budget (`node scripts/first-screen-check.mjs --all`): `Budget kept.`

Older tests changed on purpose: the saved page drawings (loading states, New plan, the wrapper around "Got a code?"), the list of browser keys, and the night loading test.

## Done when, line by line

- Each item listed with its fix and its test: the table above.
- Type check clean: yes.
- What needs a real phone, listed and not claimed: below.

## Needs a real phone (not checked)

- A press shows within 100 ms under a finger, on iPhone Safari and Android Chrome.
- iPhone edge swipe and Android back: the list and plan appear at once, at the same scroll place.
- "It's on" settles smoothly, and appears without movement with the phone's Reduce Motion on.
- Today does not visibly jump on a slow mobile line.
- The loading shapes look right on a small screen.

## Known limits

- **Weight is tight.** A plan page's first screen went from 297.3 to 298.4 KB of 300. Plans went from 294.5 to 295.6. Me stays at 299.7 (on main it has 0.3 KB spare: any group that adds to Me will hit it).
- The new styles are in `plan/plan-feel.css`, not `plan.css`, because Me, Takes and Activity also load `plan.css`.
- Going back: chat, times, your needs and the bill inside a plan still read again and show their own waiting state.
- A kept answer can be a little old for a moment. Form fields then start from it, as they already can between the 15 s refreshes.
- The memory is lost on a full reload.
- Today's strip: the first visit holds 260px, so a small move remains. If the plans cannot be read, the space closes.

## Shared lines (for the merge session)

- `apps/web/src/consumer/test/browserKeys.test.tsx`: one line, `"tn.home.strip": "goes",`.
- `apps/web/app/(consumer)/plans/layout.tsx`: one import line for `plan-feel.css`.
- `STATUS.md`: one new entry at the top.

## What is left

- A review round.
- The real-phone checks above.
- The assigned branch name breaks the branch naming rule (decision 146). Rename it when landing.

## Founder said

Nothing was typed in this session.
