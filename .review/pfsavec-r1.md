Round: 1
Findings: 8
Blockers: 0
Majors: 0

Reviewed: `git diff c50e0578c5...oracle/pfsavec` (d8b98377c), and a trial merge with `origin/main` 5741e256d.

1. [minor] apps/mobile/src/ui/index.tsx:71 The pressed state does not reach a real iPhone or Android phone. React Native 0.88.1 has no `aria-pressed` anywhere in its source; it passes on `aria-selected`, `aria-checked`, `aria-disabled`, `aria-busy` and `aria-expanded` only. The tests read it from a web page, where it works. Input: save a thing on a phone with VoiceOver or TalkBack. The heart does fill, and the name changes to "Saved: ... Tap to unsave", so the person still hears the state; that is why this is minor. The older hearts (`:92`, `:106`) have the same gap. Smallest fix: in the phone kit's `Pressable`, also pass `aria-pressed` on as `aria-selected` on iOS and Android.
2. [minor] apps/web/src/consumer/components/PlaceActions.tsx:70 While a save is being sent, the web button now shows nothing. Before, a spinner came after 300 ms. Input: press Save with the answer held back. The button still reads "Save" with an empty heart, and a second press is ignored without a word; only the mouse pointer changes, which a touch screen does not have. Smallest fix: show the kit's spinner in the button while busy, without `disabled`.
3. [minor] apps/mobile/src/features/place/PlaceScreen.tsx:274 The second Save button on a place is still spoken as only "Save" or "Saved". This is pf23 minor 1 again, on places, and the new test looks for that bare name. The hand-over says so openly. Smallest fix: give it the same `label` as the heart at the top of the screen.
4. [minor] apps/web/src/consumer/components/save-button.test.tsx:62 No web test checks that the web asks for `things=1`. Input: I took the query out of `PlaceActions.tsx:33` and all 52 web tests I ran still passed. If it is lost later, a saved thing shows an empty heart on the web and nothing goes red. Smallest fix: expect `listSaves` to be called with `{ query: { things: "1" } }`.
5. [low] apps/mobile/src/features/explore/hub/saves.ts:89 A heart can stay on if the save is removed in Me while the hearts' own list, or a new save of the same item, is still on its way. Input: `load` waiting, `forget`, then the old list arrives: the heart is on until the next load. It needs a slow connection and unusual timing. Smallest fix: remember forgotten items until the waiting answer has been handled.
6. [low] apps/api/src/modules/saves/routes.ts:53 The limit of 500 rows is applied before things are left out. Input: one saved place and 500 newer saved things, asked without `things=1`: the older app gets an empty list. Smallest fix: leave out things in the query itself when they were not asked for.
7. [low] apps/mobile/src/features/me/Profile.tsx:254 In Me, every row's buttons are spoken as "Remove from saved" and "Move to a list" with no item name, so a list of saves sounds the same on each row. It was so before this work. Smallest fix: add the item's name to both labels.
8. [low] docs/product/20-explore-and-things-to-do.md:625 The route table says `GET /me/saves` returns saved things to do. It now does so only with `things=1`. Smallest fix: add those words.

## The brief, point by point

| Point | Result | Input used |
|---|---|---|
| 1. Name on the thing's Save | Done | Test fails on the old code, passes now |
| 2. Filled heart and pressed state | Heart done; the pressed state works in a browser only (finding 1) | Test fails on the old code; React Native's source searched |
| 3. Keyboard focus on the web | Done for a place, an event and a thing | Old code: the button is disabled. My own input: a refused save keeps the focus, says why, and the next press tries again |
| 4. Older app | Done | No query: place only. `things=1`: place and thing. `things=0`, `true` or empty: 400. Unknown query: place only. The test's frozen list shape matches the contract just before pf23 |
| 6. Remove in Me | Done for all three on the phone; the web has no list to remove from (finding 5 is an edge) | With only the `forget` line taken out, the hearts stay "on on on" |
| 7. Move test | Done | It moves the thing and checks what is sent and shown |
| 8. "Words didn't match" | Done, same words as the web | Test fails on the old code; no note when there are no results |
| Deploy order | Kept | No migration in this change |
| Same for all three, web and phone | Done, apart from findings 1 and 3 | |

Do the new tests fail on the old code? Yes: 6 phone, 1 web and 1 API test. The Me heart test fails there partly because its fake changed, so I also checked it with only the fix removed: it fails for the right reason. The event test and three web tests pass on the old code; they guard what already worked.

## What an existing user or caller sees

- An app or an open web page built after pf23 but before this does not ask for things, so it stops showing saved things until it is updated or reloaded. Nothing is lost. Ship the web together with the API.
- The new app works with the old API, which ignores the query.
- No other caller of `GET /me/saves` was missed, in this branch or on today's main.

## Merge with today's main

Clean, no conflicts. All the runs below, and typecheck and lint for contracts, API, web and phone, were done on the merged code.

## Tests on the merged code

API 48 of 48, phone 279 of 279, web 50 of 50 (the job's and neighbouring tests, without my probes). Three of my seven probes fail; they are findings 5 (two) and 6. Not done: a real browser, a real phone, a real screen reader, or a full suite.

Tests: pass
Verdict: minors only
