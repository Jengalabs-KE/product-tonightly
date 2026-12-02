Status: blocked
Model and effort I ran as: sonnet, medium
What I did: Fixed major 2 and minors 3, 5, 6, 7, 9 inside the allowed files, each with a test. The blocker (1) and findings 4 and 8 need files outside the allowed list, so I did not touch them.
Files changed: apps/web/app/(guest)/party/[code]/page.tsx, _components/PartyGone.tsx (new), _components/GuestParty.tsx, _components/NewParty.tsx, _lib/guest.ts, _lib/create.ts, _tests/pages.test.ts, _tests/party-routes.test.ts; apps/mobile/src/features/party/screens/NewParty.tsx, screens/Party.tsx, __tests__/screens.test.tsx; .handover/plparty-fix1.md

| Finding | Change | Test |
|---|---|---|
| 1 blocker: no mobile routes | NOT DONE. Needs apps/mobile/app/party/new.tsx, apps/mobile/app/party/[planId].tsx, apps/mobile/app/parties.tsx, a Plan tab entry and src/shell/links.ts: all outside "Files this part may touch" | none |
| 2 major: guest loses party when link is off | When the preview is gone, `/party/<code>` shows `PartyGone`: "I'm already in this party" → sign in → `listMyParties` → open one → `getMyParty` by id with no link code (address only as the API gives it). No API change. Limit: it lists the guest's own parties, not only the one behind this link (the API gives no link-to-party answer once the link is off) | pages.test.ts "an ended link..." (404 gives PartyGone); party-routes.test.ts "a guest who answered can open the party when the link is off" |
| 3 minor: called-off screen | A called-off party's 404 now reaches the same path: the guest opens it from their list and GuestParty shows "called this party off" | same tests; pages.test.ts called-off case still covers the screen |
| 4 minor: no web link to /party/new | NOT DONE (consumer web is outside the list). Owed in OPEN-ITEMS | none |
| 5 minor: Enter submits form | Enter in "A question" calls `withQuestion`, no submit | party-routes.test.ts "Enter in the question box adds the question" (logic test; the key handler is not exercised in a browser) |
| 6 minor: stale answers block RSVP | `keepAnswers` keeps only answers whose key is in `p.questions` | party-routes.test.ts "answers to a question the host removed..." |
| 7 low: wrong address text | "No address for this one" for declined or called-off guests (Party.tsx:133) | no test (fake API cannot make a declined guest) |
| 8 low: old mock files | NOT DONE (files outside the list) | none |
| 9 low: duplicate keys | Duplicate refused in both forms; keys use index + text | screens.test.tsx "adding the same question twice keeps one row"; `withQuestion` test |

Tests run and result:
- web: `pnpm exec vitest run "app/(guest)/party"`: pass, Test Files 2 passed, Tests 20 passed
- mobile: `pnpm exec vitest run` (all): pass, Test Files 24 passed, Tests 407 passed
- eslint on both party folders: clean
- web `tsc --noEmit`: no errors in party files; unrelated errors exist in src/consumer/plan/squareup-action.ts (missing @tonightly/payments build, not mine)
- I built workspace packages locally to run the tests; build output is untracked.
Self-check against the brief:
- "Each blocker and major has a fix and a test": major 2 yes (tests above). Blocker 1 NO: blocked by the file list.
- "No file outside the list changed": true; `git diff --stat` shows only the files above.
- "Hand-over says finished and is pushed": it says blocked, because of finding 1.
Known limits: finding 2 is a client-side fix; a proper one (preview answering a signed-in RSVP guest with the party ID) needs an API change outside this part. Finding 5 is tested as logic only.
What is left or risky: Needs a fix2 part with the widened file list: mobile route files, Plan tab entry, links.ts and a router test (1); web link to /party/new (4); delete old mock files and GUEST_PARTY_MOCK lines (8).
Blocked on (only if blocked): finding 1 requires editing apps/mobile/app/**, the Plan tab and apps/mobile/src/shell/links.ts, which this brief forbids. I looked at the brief's file list and the review text.

## Founder said
nothing
