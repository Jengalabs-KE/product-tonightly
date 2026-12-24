# pxidec

Status: finished
Run as: the model the brief set, effort medium (as briefed). Started from `origin/main` at `5a4e8a718`. `I_DECIDE` is untouched and stays off in production. No database step.

## What changed

1. **"Still coming?" after the end (idecide-c2, 1).** A signed-in member's answer is now refused with 409 `plan_closed`. It uses the same end time as the other member calls (a confirmed table can run past the plan's end). `apps/api/src/modules/plans/night.ts`.
2. **Answers from an old page (idecide-c2, 2).**
   - API: the time answer now takes `rev` and checks it (`packages/contracts/src/plans.ts`, `plans/routes.ts`).
   - Phone: the time answer, the vote and "Can't make it" / "I can come after all" now send the `rev` on screen, on "I decide" plans only. A vote waiting offline keeps the `rev` from the tap.
   - Phone: after a refused time answer or "Can't make it", the plan is read again, so the person sees what changed. A vote already did this.
3. **Names in the link picture (idecide-c2, 3).** The picture now keeps a name only if it is in Latin, Greek, Cyrillic, Chinese, Japanese or Korean letters. **This is wider than the report**, which named Hebrew. I drew the others and looked: Arabic letters come out unjoined; Hindi, Bengali, Tamil, Telugu, Kannada and Malayalam put vowel signs in the wrong places; Thai tone marks collide. The name is left out of the picture only. The page and the words beside the picture are unchanged.
4. **"It's on" for a cancelled event (pf20-c2, 5): already right on main, no change.**
   - `packages/contracts/src/i-decide.ts:282` (headline: "This event was called off: …") and `:303` (message)
   - `apps/api/src/modules/plans/i-decide-state.ts:169` (sends `calledOff`), `i-decide.ts:150` ("It's on" refused)
   - `apps/web/app/(guest)/_components/guest/IDecideGuest.tsx:93`, `apps/web/src/consumer/plan/IDecideHome.tsx:53`
   - Test: `apps/web/app/(guest)/_tests/i-decide-called-off-event.test.tsx` (passed)

## Tests run

New tests for items 1 to 3 failed first, then passed. API tests ran against a local database built from all 162 migrations.

- API, `plans-i-decide` before the fix: `Tests  2 failed | 30 passed (32)`
- API, `plans-i-decide` and the other files that call these two routes: `Test Files  12 passed (12)`, `Tests  230 passed (230)`
- Phone, `src/features/plan`: `Test Files  16 passed (16)`, `Tests  235 passed | 2 skipped (237)`
- Web, "I decide" and called-off: `Test Files  3 passed (3)`, `Tests  43 passed (43)`
- Contracts, `i-decide`, `contracts`, `guests`: `Test Files  3 passed (3)`, `Tests  42 passed (42)`
- Type check: contracts, API, web, phone: clean. Lint, same four: clean.

Not run: the full suite, browser journeys, GitHub Actions.

## Done when

- A test per item that failed first and passes now: yes for 1, 2 and 3. Item 4 was already right and has its test on main.
- Type check clean: yes.
- What only a real phone can show, listed and not claimed:
  - A vote tapped with no signal, sent after the time was changed: the note "A vote made offline couldn't be saved: The time has just changed…" appears and the new time shows.
  - A refused time answer or "Can't make it": the message can be read and the screen updates under it (inside the open sheet for "Can't make it").
  - How WhatsApp or another chat app shows the link picture when a name is left out.

## Known limits

- **A postponed event still shows "It's on" on "I decide" pages.** `calledOff` covers cancelled only. The review's suggested fix would also cover postponed; this brief named cancelled. It needs its own words and a small contract change. Worth a task before `I_DECIDE` is on in production.
- Phones on an older build send no `rev`, so their old-page answers still count.
- WhatsApp votes and "take the offered seat" carry no `rev`. Taking a vote back does not either.
- Put the API live before the next phone build: an API without this change refuses a time answer that carries `rev` on an "I decide" plan.
- The other link pictures (`_og/card.tsx`) use the same drawing library. I did not change or test them, so they likely draw those scripts wrong too.

## Lines for shared files

`STATUS.md`:

> ## 24 Dec 2026: "I decide" answers after the end or from an old page no longer count (pxidec), waiting for its check
>
> "Still coming?" closes at the end. A time answer, vote or "Can't make it" from an old screen is refused, on the phone too (needs the next build). The link picture leaves out a name it cannot draw right. A cancelled event was already right. No database step. API first, then web and phone. Details: `.handover/pxidec.md`.

## What is left

A check by a session that did not write this, then landing. The postponed-event wording.
