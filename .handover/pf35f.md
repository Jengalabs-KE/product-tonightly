# pf35f: the lock line (F7) and the doubled reason (F9)

Status: finished

Model: as named in the brief (sonnet). Effort: medium. Started from `origin/main` at 8b122059. `main` has since moved by two commits (`pxterms`, `pvven`); they touch none of the files changed here, and they are not merged in.

## For Nilay: should a full tie ask the organiser before it locks?

A full tie is when two places match on In, Pass, Maybes, travel and fit. The rule is unchanged: if the organiser locks before the deadline, the plan locks on the first of the tied places. At the deadline, the app flips a coin.

- **A. Keep it as it is.** One tap locks. The organiser does not choose between the tied places. The line now says who locked and on which place. Places added together have no fixed order, so which one is "first" is in effect random.
- **B. Ask first.** The organiser sees the tied places and picks one before the lock. It is one more tap and a new screen on web and phone, and an API change. The line could then truly say "Wanjiru picked". The coin at the deadline stays for when nobody answers.

## What changed

- `apps/api/src/modules/plans/loop.ts`: a new `lockedWhy` rewrites the vote's line when it is stored at the lock. The place chosen never changes.
  - Full tie locked by hand: "A full tie between A and B. Wanjiru locked it on A." A co-organiser is named if they locked it.
  - Same fault found beside it (not in the brief): with no picks, the stored line said "Wanjiru is asked to confirm" after the lock. Now: "Nobody picked, so the first option, X, stands. Wanjiru confirmed it." The timer's lock leaves out the last sentence.
- `apps/web/src/consumer/plan/Decided.tsx`: a reason equal to the summary is not listed again. It works on read, so plans already stored show the line once.
- Phone and guest pages already showed it once (they list the reasons and not the summary). Their code is unchanged; each has a test that pins it, except the link page (`/p/<code>` card), which gets no line at all.
- `tests/journey/faults.journey.ts`: the F7 and F9 `test.fail` lines are deleted and the two cases renamed "fixed". Neither had a workaround.
- New tests: `apps/api/test/contract/plans-lock-line.test.ts`, two `why-once.test.tsx` (web, guest), one case in the phone's `screens.test.tsx`.

`.review/pf31.md` is not on any branch here, so there was nothing to check against it. The decision rules (huddle engine) are unchanged.

## Tests run

API, the new file (run three times):

```
 Test Files  1 passed (1)
      Tests  11 passed (11)
```

API, beside it (`plans-lifecycle`, `plans-slots`, `sc-04`, `sc-06`, `shapes-bc`):

```
 Test Files  5 passed (5)
      Tests  63 passed | 4 expected fail (67)
```

Web, `src/consumer/plan/_tests` with the guest `why-once` and `age-ask`:

```
 Test Files  18 passed (18)
      Tests  509 passed (509)
```

(After a type-only fix to the web `why-once` test, both `why-once` files again: `Tests  4 passed (4)`.)

Phone, `screens.test.tsx`:

```
 Test Files  1 passed (1)
      Tests  28 passed (28)
```

Type check: api, web, mobile and tests clean. Lint on the changed files clean.

Journey, F7, F9 and the two groups of 3 (which tie), **with a temporary edit to `tests/journey/support/steps.ts` that is not committed** (see below):

```
  4 passed (23.9s)
```

## Done when

- **Both journey cases pass:** yes, F7 and F9, with the temporary helper edit. Without it they cannot run on current `main`.
- **Every way a plan can lock has a test for its line:** yes: vote, deadline, early agreement, organiser's pick, tie (by hand, co-organiser, coin, Simple mode), decided in the chat, and no picks (by hand and timer). Not added here: the RSVP, "I decide" and re-pick lines, which are fixed sentences this change does not touch.
- **An old stored plan shows its line once:** yes, on web (the test feeds the stored shape), phone and guest page.

## Broken on main, not fixed here (another session's)

The journey's sign-up helper fails on `main`: `createAccount` in `tests/journey/support/steps.ts:11` looks for `account-ask` on `/plans`, which now shows the kept-plans card (pf27, f086470a) with its own "Create account" link. Every journey case that signs up times out, including ones this change does not touch. The temporary edit used here:

```
await page.getByRole("link", { name: "Create account" }).first().click();
```

## Known limits

- Full ties already stored as "Wanjiru picks." keep that text. Only new locks get the new line.
- In Simple mode a tie can say a place "fits the group a little better" when the fit is equal and list order decided. That line is in the decision rules; not changed.
- Only the changed tests and their neighbours ran, not the full suite.

## Shared lines and STATUS.md

No shared file needs an edit besides `STATUS.md`. Line for it:

```
## 23 Dec 2026: the lock line says what happened, and shows once (pf35f, journey F7 and F9)

A full tie locked by hand now says who locked which place, not "Wanjiru picks.". The web's decided card no longer repeats the line, also for stored plans. Open for Nilay: ask the organiser before a full tie locks? (`.handover/pf35f.md`).
```

The assigned branch name does not follow the repository's naming rule; cherry-pick or rename when landing.
