# pxbill: six small Square up and photo fixes

Status: finished
Model and effort: opus, medium.
Branch: the one this session was assigned, from `origin/main` at 5741e256d. Not reviewed yet.
Answers `.review/pf37a-c1.md`, findings 1 to 6. All six were still open on main.

## What changed, by finding

1. **The payer's user ID on a closed bill: gone.** The API sends an all-zero ID for that person's line, so the screens still say "A former member". The new migration also takes the ID out of the saved split of bills that the earlier clean-up closed.
2. **Lock order: fixed.** Starting a Square up now locks the accounts, then the plan, then the members. The review suggested the plan first. That order still clashes when someone alone in a plan starts a bill and deletes their account at the same moment, because the deletion takes the account first and the empty plan last. A test covers that case too.
3. **A payer who comes back: fixed** on web, phone and the guest page. The text now says "The person who paid this bill left the plan or deleted their account".
4. **Guests by link: now said.** The guest page says to ask the organiser. When a closed bill has guests, members who are not the organiser read "Only the organiser can include guests who came by the link. Ask them to start the new one." The organiser does not see that line.
5. **Old bills on which nobody owes: settled,** and the number is cleared, by the new migration `20261223130000_pxbill_01_old_square_ups.sql`. It changes no table or function.
6. **"Photo 2 waited too long": fixed.** The words carry no number. Web and phone mark the right photo on the form by its path, the same way as a photo that failed to upload. The next Post leaves it out.

Only words and one line of text changed on the Square up screens. No layout or style changed.

## Tests run

Only the tests of the changed files and those beside them. The full suites were not run.

Each new or changed check failed first on the old code: API 5 (`5 failed | 25 passed (30)`), takes 1 (`1 failed | 4 passed (5)`), web 4 (`4 failed | 63 passed (67)`), phone 3 (`3 failed | 234 passed (237)`).

Now:

- API (`wiring2`, `pxbill-square-up`, `ps34-bill-split`): `Test Files  3 passed (3)` `Tests  39 passed (39)`
- API takes (`photos`, `takes`, `photo-consent`): `Test Files  3 passed (3)` `Tests  46 passed (46)`
- Web (`night`, `takes`, `guest-square-up`, `leave-bill`): `Test Files  11 passed (11)` `Tests  203 passed (203)`
- Phone (`features/night`, `features/takes`, `features/me`): `Test Files  18 passed (18)` `Tests  381 passed (381)`
- Database (`pf37a`, `012`, `006`), with the new migration applied: `Files=3, Tests=154` `Result: PASS`
- Type check: contracts, api, web and mobile exit 0.
- Lint: clean on the changed files and folders.

## Done when

- Finding 1 has a test that failed first and passes now: yes (`wiring2`, and the saved split in `pxbill-square-up`).
- Finding 2: yes (`pxbill-square-up`, three cases: a member leaves, a member deletes their account, the starter deletes theirs).
- Finding 3: yes (web, guest page and phone).
- Finding 4: yes (web, guest page and phone, for the organiser and for another member).
- Finding 5: yes (`pxbill-square-up` runs the migration file on made-up old rows).
- Finding 6: yes (API words, web marking, phone form from pick to second Post).
- Type check clean: yes.
- What only a real phone can show is listed, not claimed: yes, next section.

## Only a real phone can show

- How the new, longer lines wrap on the closed bill on a small screen and with large text.
- How a cleared photo looks once it is marked (dimmed) on the review form, and what a screen reader says.
- A real photo that waited two days, was cleared from storage, and is then posted.

## Known limits

- Another member can still start a new bill without the guests by link. The screens now say so; the rule itself is unchanged.
- A settled bill whose payer later leaves the plan, but keeps their account, still carries their ID. The finding is about closed bills only.
- An installed phone build from before this change shows the new words for a cleared photo but does not mark which one.
- A marked photo also shows the existing notice "Some photos didn't upload".
- On web, the marking rule and the API call are tested, not the click through the form. On the phone the whole form is tested.
- Not run: the first-screen size check, a real browser and a real phone.

## For the landing

- The migration must go after `20261223100000_pf37a_01`, which is on main. No pushed branch among the 60 newest uses the number `20261223130000`.
- Database and API can go out in either order.
- Shared files touched: `packages/contracts/src/night.ts` (one comment), `apps/mobile/src/features/me/data/caller.ts` (one line: it now passes on the fields the API names in a refusal), and the phone test helper `b17Fake.ts`.
- Tasks pfw3 and pfp6 restyle the Square up screens. If they clash, keep their layout and these words: "left the plan or deleted their account", and the "Only the organiser can include guests" line with its condition.
- Line for `STATUS.md`: "pxbill: a closed Square up no longer carries the payer's ID; starting one no longer clashes with a leave or a deletion; clearer words for a returning payer and guests by link; old bills nobody owes on are settled; a cleared photo is marked on the form. New migration `20261223130000`. Not reviewed yet."

## What is left

- Review, then landing.
