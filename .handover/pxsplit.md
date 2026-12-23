# pxsplit: guests who came by the link are in the bill split

Status: finished
Model and effort: the model this brief set, effort medium
Branch: claude/pxsplit-guest-validation-znh13y, started from origin/main at 028f648

## What was wrong
Checked on main first: the fault is real. The web calculator at `/plans/<id>/square-up` read only the plan's members. Guests who came by the link are not members, so they were not listed, not counted and could not be added. Everyone else's share came out too high. Square up links in notifications open this page.

The other two places were already mostly right. The night page (`/night/<id>/square-up`, where the plan page's buttons go) and the phone list the guests for the organiser. A member who is not the organiser got no guests there and was not told.

## What changed
- **Web calculator** (`apps/web/src/consumer/plan/SquareUp.tsx`, new `squareup-people.ts`): lists members and guests, and shows the count ("Who's paying · 4").
  - The organiser gets the guest list. Guests who are in start in the split. Guests who have not answered are listed and can be added. Guests who are out or waiting for approval are not listed.
  - Everyone else gets the guests from the plan's own "who is coming". A person who is counted but not named to them shows as "Another person", so the shares are still right.
  - If the guests do not load, the page says so and has a "Reload guests" button.
- **Night page and phone** (`SquareUpView.tsx`, `SquareUp.tsx` and both `card.ts`): a member who is not the organiser now reads which guests are missing from the split, and that only the organiser can add them.
- No API, contract or database change.

## Tests
Only the changed files' tests and those beside them. Each fix had a test that failed first:
- Web calculator, old code: `Tests  7 failed (7)`
- Night page, before the notice: `Tests  1 failed | 5 passed (6)`
- Phone, without the notice: `Tests  1 failed | 95 skipped (96)`

After the fix:
- Web, plan views and night folders: `Test Files  21 passed (21)`, `Tests  619 passed (619)`
- Phone, night folder: `Test Files  9 passed (9)`, `Tests  207 passed (207)`
- Typecheck of web and phone, and lint of the changed folders: clean

Four saved drawings of the calculator were updated. The only difference is the new count.

Not run: the full suites, the API tests (no API change), the web build and its first-screen size check, a real browser and a real phone.

## Done when
- "The split counts and lists guests who are in":
  - Web calculator: yes, for the organiser and for members.
  - Night page and phone, organiser: yes, already so on main.
  - Night page and phone, other members: **no**. They are told who is missing, but cannot add them. See below.
- "Check the phone too": done, as above.
- "A test that failed first": done.

## Known limits
- On the night page and the phone, a member who paid the bill but is not the organiser cannot put link guests in the split. The server needs the guest's id, and only the organiser may read the guest list. Unnamed plus-ones are not in the new notice either.
- When the organiser set the head count by hand, a member's calculator adds only the guests named to them.

## Left for the orchestrator
- Decide whether a member who paid may add link guests. It needs an API change, and a choice about showing the names of plus-ones that are hidden from members today.
- There are two Square up pages on the web. Notifications open the plain calculator, which does not show a saved Square up or what the person owes. Sending `/plans/<id>/square-up` to the night page would fix that. Settle the question above first: the calculator is the one page where every member can split with guests.
