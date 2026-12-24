# pwfix-guestpages: walk 5 majors M3 and M4

Status: finished

Ran as: model sonnet (claude-sonnet-5-6), effort medium.
Base: `origin/oracle/stack-1224d` (7debf0ce3f). Source: `.review/pwalk5-r1.md`.

## Founder said

Nothing typed in this session.

## What changed

**M3, a called-off event on an "I decide" plan**

- The plan's facts now carry `calledOff` when its event is cancelled and the plan is still ahead (contracts and API).
- Guest page: "This event was called off: ..." and no Yes, No or Suggest. A guest can still delete what they typed.
- Organiser page: a warning, the tag "Called off", no "It's on", no own yes or no, no table request. "Change the place" and "Call it off" stay.
- Link preview and the message to send: "This event was called off". Never "It's on" or "Who wants to go".
- API: "It's on" is refused (409), so the older lock buttons cannot say it either.
- `/plans/ask`: a cancelled event is not offered. The API already refused to make the link, and the event page already hid "Ask the group".

**M4, the way to "What Plansy keeps about you"**

- "See or delete what we keep about you" (`MyDataLink.tsx`) once a guest has joined: the vote, "You're in", the open plan, a decided plan, after the night, "I decide", and the "called off" and "ended" messages.

No database change.

## Tests

Failed first: the new web tests (11 for the guest and 3 for the organiser) and the API test "tells the guest and the organiser". The API test "cannot be asked about" passed from the start, as the API already refused that.

- API: `plans-i-decide`, `plans-closed-place`, `test/guests`: `Test Files  13 passed (13)`, `Tests  229 passed (229)`.
- Web: `app/(guest)`, `src/consumer/plan`: `Test Files  66 passed (66)`, `Tests  1093 passed (1093)`.
- Contracts, all: `Test Files  27 passed (27)`, `Tests  362 passed (362)`.
- Type check and lint of the changed parts: clean for api, web and contracts.
- First-screen check: `First screens: 62 measured, 0 over 300.0 KB; biggest /plans/00000000-0000-4000-8000-000000000000 at 297.3 KB.`
- Snapshot `views.test.tsx.snap` updated: three new views added; the other changed lines differ only in React's generated field ids.
- Not run: full suites, browser walks, the phone app's tests.

The database was a throwaway local Postgres 16 with stand-ins for the Supabase-managed schemas (no Docker here). All migrations applied. Run the API tests again on the real stack at merge.

## Done when

| Line | Result |
| --- | --- |
| M3: guest, organiser and preview say the event was called off | Done, tested |
| M3: no plain "It's on" | Done: page, preview, message and API |
| M3: a cancelled event is not offered at `/plans/ask` | Done, tested by drawing the screen |
| M4: a joined guest has a line to their data | Done, tested with and without a join |
| A test that failed first for each | Done |

## Known limits

- A **postponed** event is not handled on "I decide"; the walk and the brief name only a called-off one. Vote plans do warn about it.
- Nobody is sent a message when an event is cancelled. They see it on opening the page.
- An update link already in a chat keeps its old picture until the plan changes, because the chat keeps it.
- The guest API still accepts a yes or no on a called-off event if sent by hand. The page has no button for it.
- The plans list does not mark such a plan.
- Looked at only as drawn markup, not in a real browser.
- The plan page is 2.7 KB under the first-screen limit.

## What is left

- A review, and the merge session's run on the real database.
- A note for pxidec, if it touches the same files: `IDecideHome.tsx`, `IDecideGuest.tsx`, `i-decide-state.ts`.
