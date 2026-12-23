# pfsave-p1: saving a thing to do, the open minors of pf23

Run: pfsave-p1-a1. Model: Sonnet 5.6 (claude-sonnet-5-6), effort medium.
Status: finished

Base: origin/main c50e0578c. I fast-forwarded to it at the start, before any commit (no merge commit). I did not take in main again.

## Founder said

(nothing: Nilay did not write in this session)

## What main already had

None of minors 1 to 4, 6, 7 or 8 was fixed on main. Minor 5 (deploy order) is not a code change and is left as written in STATUS.md.

## What changed, one commit per item

| Minor | Commit | What |
|---|---|---|
| 1 | 1aa44511b | Phone: the Save button on a thing is spoken with the thing's name. |
| 2 | 4065fe55f | Phone: its heart fills and it reads as pressed once saved. The shared `Button` got a `selected` prop. |
| 3 | 20e463caf | Web: the Save button (places, events, things) is no longer disabled while it saves, so the keyboard keeps its place. A second press is ignored. It shows no spinner now. |
| 4 | f0da5b768 | API sends saved things only to an app that asks with `things=1`. Web and phone now ask. It also never sends a row with no place, event or thing. |
| 6 | 2fa75b496 | Phone: a save removed in Me takes its heart off everywhere. The web has no saved list in which a member can remove one. |
| 8 | ca577470d | Phone search: says the words matched nothing, also when no thing matched them either. |
| 7 | 5ee610c94 | The test now moves the thing to a list. The test fake learned to save a move. |
| extra | 677756820, 1a7f08004 | For "work the same": the second Save button on a phone place page now fills and reads as pressed. Its spoken name is still "Save" or "Saved"; the heart above it says the place's name. |

Each test failed before its fix. For item 7, a test-only item, it failed because the fake did not take the save.

The last commit of this run also removes a lint error from the new web test.

## Tests

Phone (place, me, thing, search, suggest/afterSave, onboarding save, two after-save files):

```
Test Files  19 passed (19)
     Tests  278 passed (278)
```

Web (consumer/components, me, account, activities, sign-in, places, events, ask):

```
Test Files  9 passed (9)
     Tests  51 passed (51)
```

The new web test again, after the lint fix:

```
Test Files  1 passed (1)
     Tests  4 passed (4)
```

API (save-things, saves-gone, save-link, people, wiring, route table, no-leak), on my own database, now dropped:

```
Test Files  7 passed (7)
     Tests  49 passed (49)
```

Contracts (all):

```
Test Files  23 passed (23)
     Tests  328 passed (328)
```

Typecheck and lint pass for contracts, API, web and phone. Web lint failed once on the new test; after the fix, lint of `src/consumer/components` passes. The other web files had no lint errors in the first run.

No full API, web or phone suite was run (test only the diff).

## Done when

| Line | Proof |
|---|---|
| Save and un-save work the same for a place, an event and a thing, on web | `save-button.test.tsx`: the same names and pressed state for all three. |
| The same on phone | `place/__tests__/saveHeart.test.tsx` (place, event) and `thing.test.tsx` (thing): the same names, pressed state, filled heart. |
| Keyboard tested | Web: focus stays on the button while saving; it is in the tab order. Phone: the hearts are in the tab order. Tested in a simulated DOM only, with clicks: no real browser pressed Enter or Space, and no real phone or screen reader was used. |
| Screen reader labels tested | The same tests find the buttons by their spoken names. |
| The older app's answer tested against its own contract | `save-things.test.ts`: the answer to the old request is read with a frozen copy of the pre-pf23 list shape, and every row must be a place or an event. |

## For the orchestrator

- **Deploy order:** unchanged. Migration `20261222120000` before the API; on a rollback the API goes back first.
- **Ship web with the API.** The old API ignores `things=1`, so a new app works with it. But with the new API, a web page or phone build made from pf23 without this change does not ask, so it does not see saved things.
- **Phone:** items 1, 2, 6 and 8 reach people only with a new app build.
- **Shared files touched:** `apps/mobile/src/ui/index.tsx` (`Button` `selected`), `packages/contracts/src/people.ts` and `routes.ts` (`SaveListQuery`), `apps/mobile/src/features/place/PlaceScreen.tsx` (one line), `apps/mobile/src/features/me/Profile.tsx`, `apps/mobile/src/features/explore/hub/saves.ts`, `apps/web/src/consumer/components/PlaceActions.tsx`, `apps/mobile/src/features/me/__tests__/b17Fake.ts` and `screens.test.tsx`.

## What is left

Nothing from this task. Possible follow-ups: a real-browser keyboard check; a spoken name on the place page's second Save button.

## Lines for STATUS.md

In "saving a thing to do (pf23)", replace the open minors with:

pfsave (23 Dec): pf23 minors 1 to 4 and 6 to 8 fixed. An older app is sent only places and events; web and phone ask for things with `things=1`, so ship the web with the API. Minor 5 stays: apply migration `20261222120000` before the new API, and on a rollback take the API back first. Not tried in a real browser or on a real phone.
