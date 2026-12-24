# pwfix-phonedays (pwalk9 M5: day words after midnight, phone app)

Status: finished

Model: as set in the brief. Effort: medium. Base: origin/oracle/stack-1224d.

## The rule now

One function, `nightWord` in `apps/mobile/src/features/explore/hub/time.ts`:

- A night runs until 5am, as the contracts and the web already count it.
- "Tonight" is the night in progress. "Tomorrow" is the one after it.
- From midnight to 4:59am the date is written beside the word: "Tonight, Wed 23 Dec", "Tomorrow, Thu 24 Dec".

At 2am on Thursday 24 December, every page now calls the 23rd "Tonight" and the 24th "Tomorrow".

## What changed

- Today and Explore events, event page, the plan line on Today and on the place page: date added before 5am.
- New plan, New party, booking sheet day chips: used the calendar day; now use the rule.
- A new plan still starts on the coming evening (Thursday at 2am), shown as "Tomorrow, Thu 24 Dec".
- A new party's default day at 2am was Friday the 25th; it is now Thursday the 24th ("tomorrow" by the rule).
- Huddle closing time, Ask cards, poster day chips, free-table alert day chips, night page overline: same rule.
- Two small new files so the words can be tested without screens: `alerts/days.ts`, `night/logic/dayLine.ts`.
- `dayChoices` now takes the time now, not a date. `relativeDay` takes the time now as its second value.
- Two old tests looked for a button named exactly "Tomorrow" and read the real clock, so they failed between
  midnight and 5am (`ask/__tests__/screen.test.tsx`, `onboarding/__tests__/pf27.test.tsx`). They now match the
  start of the name. `plan/__tests__/logic.test.ts` follows the new `dayChoices` input.

## Tests run

Failing first, against the old code:

- A temporary probe of the old functions (7 checks, not committed): `Tests  7 failed (7)`.
- `plan/__tests__/dayWordsScreens.test.tsx` (New plan, New party at 2am): `Tests  2 failed (2)`.

After the fix (folders in `apps/mobile/src`: features/plan, party, night, explore, ask, tonight, place,
onboarding, and ui):

```
Test Files  91 passed (91)
     Tests  1417 passed | 2 skipped (1419)
```

That run was at about 2:47am Nairobi time. Type check (`pnpm run typecheck` in apps/mobile) passed.
Lint (`eslint src`) passed with no output. The full suite was not run.

## Done when

- After midnight, "Tonight" and "Tomorrow" mean the same day on every page of the phone app: done. See known limits.
- The date is beside the word between midnight and 5am: done for the day words the app writes itself.
- One rule, taken from how the web and contracts name days: done (the 5am night).
- A test that failed first for each: done for events, plan line, day chips, plan days, closing time, Ask,
  poster chips, New plan and New party. The free-table chips and the night overline were written inside screens,
  so they had no old function to fail; their new tests cover the rule only.
- Tests of changed files and neighbours, type checks: done.

## Known limits

- Not walked in a browser or on a phone. The longer words may wrap or crowd cards on a narrow screen.
- At 2am, picking "Tonight" for a dinner shows "That starts too soon", because that evening is over.
- Words sent by the server (Ask's summary chips) and shelf titles such as "Tonight near you" carry no date.
- The on-phone made-up Ask (`windowFor` in `ask/model/time.ts`) still reads "tonight" before 5am as the coming
  evening. It chooses results, it does not write a day word. The server's finder was not checked.

## What is left

- The web was not changed. Its event labels name the day after midnight, which fits the rule, but its New plan
  and "Ask the group" day chips still use the calendar day, so they have the same fault. Worth its own row.
