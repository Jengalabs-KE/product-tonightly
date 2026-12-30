# Parties on the phone (V14, PW)

The host makes a party in the app, shares the link, and sees who answered. Guests answer on the web
at `/party/<code>` with no app (B19's page, now on B31's routes). Everything here calls B31's real
routes from `packages/contracts/src/parties.ts`.

| Screen | Route | File | Route it calls |
| --- | --- | --- | --- |
| 37 Host a party | `/party/new` | `screens/NewParty.tsx` | `createParty` |
| 38 The party | `/party/<planId>` | `screens/Party.tsx` | `getMyParty` |
| Your parties | `/parties` | `screens/Parties.tsx` | `listMyParties` |

Each screen has loading, empty (list) or "can't find" (one party), and error states with Try again.

## Routes and entry points

The route files are in `apps/mobile/app/`: `party/new.tsx`, `party/[planId].tsx` and `parties.tsx`
(each one line, re-exporting the screen). No screen leads to them. They open only in a build made with
`EXPO_PUBLIC_PARTIES=on` (`on.ts`); otherwise each one is the "We can't find that page" screen. `src/shell/links.ts` accepts `party/new`, `party/<id>` and `parties`.
`__tests__/routes.test.ts` checks all of it.

## Rules kept

- The invite text and link never carry the address. The address is sent once in `createParty` and
  sealed by the API at once.
- A party is opened only by its ID; the API shows it only to its host, a guest who answered, or
  someone holding its link code. The screen asks with no link code, so in the app you see only your own.
- The form checks what the API would refuse (name, end after start, 24 hours at most, 30 minutes'
  notice, address length, up to 5 distinct questions) and says so in plain words.

## Tests

`__tests__/logic.test.ts` (body, checks, link, invite words) and `__tests__/screens.test.tsx` (each
screen and state, on `fakePartyApi.ts`, with every answer checked against the contract).
