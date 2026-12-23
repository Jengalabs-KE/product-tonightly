Round: 1
Blockers: 0
Majors: 1
Minors: 4
Tests: pass

1. [major] `packages/ui-web/src/lib/copy.ts:12`, shown by `apps/web/src/consumer/plan/PlanHome.tsx:92` and `apps/web/app/(guest)/_components/plan/PlanHome.tsx:206`. The new offline words are untrue every time they show. Both plan pages draw this message only when no plan has loaded, so nobody can have voted on that screen. Tried in the built app: a signed-in person opens a plan with no internet and reads "You're offline. We can't reach the internet. Your vote didn't save. Try again." Someone who voted yesterday is told their saved vote is lost. Main's words are wrong too ("Your vote is saved and will send"), so this fault is changed, not closed. A vote that really fails on the guest page already has its own words (`VoteCard.tsx:64`). Smallest fix: "We can't reach the internet. Try again." Then update `packages/ui-web/test/offline-copy.test.ts` and the five snapshots. The build followed its brief's wording, so the orchestrator should confirm the new words.
2. [minor, settle before landing] `apps/web/src/consumer/components/TodayRows.tsx:17`, `apps/mobile/src/features/tonight/today/model.ts:17`. The sum is now right, but another unmerged branch fixes the same fault the other way. `origin/<cloud>/pf20m-product-tonightly-juig92` (commit `20637a4a1`) removes the percentage and keeps only the reason. The two conflict in four files: these two and their tests. Phone Explore also hides the percentage "until the owner decides what the percentage means" (`apps/mobile/src/features/explore/hub/cards.ts:110`). The number says little about the person: with no taste, friends or position known, ordinary open places scored 44% to 47% when I ran the engine on made-up places. The best made-up place (free, top ratings, nine friends' saves, a perfect taste match, right next to the person) scored 72%. `plan/20-p3-design-inputs.md` (T23) does ask for a match score on every card, so this is Nilay's choice. Smallest fix: choose one before either branch lands. My advice is the reason only, until the number means something.
3. [minor] `packages/ui-web/src/v2/v2.css:51`. The button fix on `/me/privacy` misses one kind of button. The food-need chips (Me > Privacy > Health facts: Halal, Vegetarian, No pork, Nut allergy, Gluten-free) still lose their side padding, so the words touch the edge of the pill, and their text is 17px instead of 14px. The chosen chip is still clearly coloured. Same on main. Smallest fix: add `.tn-chip` to the list in the selector and to `p2-reset.test.ts`. Tried in the browser: the padding goes from 0 to 14px and the text to 14px.
4. [minor] `brand/BRAND.md:63` still gives the old offline sentence as the brand's words, and `copy.ts` says its words come from there. Smallest fix: say there which words are for the phone and which are for the web.
5. [minor, older than this work, same on main] `apps/mobile/src/features/tonight/today/model.ts:21`. On the phone, an event card on Today never shows its day. The reason line says "starts 20:00", so under a weekend choice nobody can tell Saturday from Sunday. An event with no match shows no time at all. The web card shows day and time. The pf20m branch already fixes this ("Fri 4 Dec, 8pm", Nairobi time). Smallest fix: let pf20m land it.

Verdict: one more fix round, for finding 1. Findings 3 and 4 are small enough to go in the same round.

## What was reviewed

`origin/<cloud>/pxlooks-date-formatting-n342fy` at `fd8467cae`, merged locally with `origin/main` at `108d11856`. The merge had no conflict and was not pushed. The hand-over says it started from main, not from pf20, so main was merged as the brief asks.

The whole-app walk is not in the repository, so I could not check findings 7 to 10 against their own words. I used the four faults listed in `.handover/pxlooks.md`.

## The four faults

| Fault | Closed | How it was checked |
| --- | --- | --- |
| Area and When chips on Today | Yes | Built app, light and dark: dark text on white in light, light text on dark in dark. The chosen chip is filled. The banner's chips are unchanged. |
| Buttons and switches on `/me` and `/me/privacy` | Yes, but for the food chips (finding 3) | Built app, light and dark: off switches show their track, buttons have their fill or outline, the segmented options have their padding. |
| Offline words on the web | No (finding 1) | Built app with the API unreachable. The phone's words are unchanged. |
| Match percent | The sum is right (finding 2) | A score of 0.444 prints "44% match" on the web. The phone was checked by its tests only. |

The new and changed tests fail on main's code and pass on the branch: 2 on web, 5 in ui-web, 2 on the phone.

## Dates and times in Nairobi

The branch is named for date formatting, but it changes no date or time code, and its hand-over lists no date fault. If the walk found one, it is not fixed here.

- **Web, built app, server and browser both set to Los Angeles time:** an event at 17:00 UTC shows "Tonight · 8pm". One at 21:30 UTC shows "Tonight · 12:30am". The banner shows the Nairobi date. All correct.
- **Web, phone and shared date tests** were run again with the computer set to Los Angeles and then to Tokyo. All pass (lines below).
- **Two times follow the device's clock, not Nairobi's.** Both are on main and correct on a device set to Nairobi: the phone's offline bar (`apps/mobile/src/shell/savedAt.ts:38`) and "New code sent at" on the guest sign-in (`apps/web/app/(guest)/_components/SignIn.tsx:245`). Not counted as findings.
- The phone app itself was not run on a device or simulator.

## Tests

- apps/web, all: `Test Files  138 passed (138)` `Tests  2189 passed (2189)`
- packages/ui-web, all: `Test Files  19 passed (19)` `Tests  1357 passed (1357)`
- apps/mobile (`features/tonight`, `features/explore/hub`): `Test Files  5 passed (5)` `Tests  94 passed (94)`
- Los Angeles time, then Tokyo time, same counts in both:
  - contracts, all: `Test Files  25 passed (25)` `Tests  346 passed (346)`
  - web (`today`, `me`, `consumer/test`): `Test Files  31 passed (31)` `Tests  402 passed (402)`
  - mobile (`tonight`, `plan`, `night`): `Test Files  26 passed (26)` `Tests  457 passed | 2 skipped (459)`
- Type checks (`tsc --noEmit`): clean in ui-web, web and mobile. `eslint`: clean on the changed files.
- First-screen check: `First screens: 62 measured, 0 over 300.0 KB; biggest /me at 297.5 KB.`

One unsteady test: in the first full web run, `apps/web/test/ask-signed-in.test.tsx` ("renews an old sign-in first, then asks once with the new one") failed once: `Tests  1 failed | 2188 passed (2189)`. It passed in the second full run and three times alone. This branch does not touch that code. All of main's web tests passed in one run: `Tests  2188 passed (2188)`.
