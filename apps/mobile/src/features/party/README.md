# Parties on the phone (V14, PW)

The host makes a party in the app, shares the link, and sees who answered. Guests answer on the web
at `/party/<code>` with no app (B19's page, now on B31's routes). Everything here calls B31's real
routes from `packages/contracts/src/parties.ts`.

| Screen | Route | File | Route it calls |
| --- | --- | --- | --- |
| 37 Host a party | `/party/new` | `screens/NewParty.tsx` | `createParty` |
| 38 The party | `/party/<planId>` | `screens/Party.tsx` | `getMyParty`; for the host also `listPartyGuests`, `decidePartyGuest`, `cancelParty` |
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
- Only the host's page asks for the guest list. "Let in" and "Not this time" show at once and are taken back with a
  word when they fail. The tap says how the guest stood on this phone (`was`), so it never turns round what another
  phone decided meanwhile. Somebody already let in is taken off only after a question.
- An open page reads itself again every 15 seconds and when the person comes back to the app, so the address goes from
  a guest's page when the party is called off or they are taken off the list.
- Calling a party off goes through `cancelParty` and has no Undo. The host reads the names of the guests who answered
  on the web, because they get no notice.
- No word says that a guest was told. Whether a notice arrives depends on the guest's phone and choices, and the host
  never learns those (`logic/guests.ts`). The table of all cases is in `.handover/pxparty1-fix1.md`, with one more
  kind of guest in `.handover/pxparty1-fix2.md`.
- When answers are lost on the way, the list is read again once the last tap is back, and only then is a tap called failed for good.
- The form checks what the API would refuse (name, end after start, 24 hours at most, 30 minutes'
  notice, address length, up to 5 distinct questions) and says so in plain words.

## Tests

`__tests__/logic.test.ts` (body, checks, link, invite words) and `__tests__/screens.test.tsx` (each
screen and state, on `fakePartyApi.ts`, with every answer checked against the contract). `__tests__/guestList.test.tsx`
has the guest list, the decisions, calling it off, and a guest's open page losing the address.
