# seen: the Seen feed and invite links (plan/13 V13)

Seen shows where your people have been: Takes and shared visits from people you follow or share a
live crew with. Nobody else. People find friends from their crews (`GET /me/planned-with`, B42) and
by an invite link. No contact book is read, uploaded or matched (decision 31); contact matching waits
for the advocate's review (plan/13: launch 2 Apr).

## Routes (`contract.ts`)

| Route | Who | What |
| --- | --- | --- |
| `GET /me/seen?page=` | member | 20 a page, newest first. `coldStart: true` and no items when you follow nobody and share no crew. |
| `POST /me/seen/invite-link` | member | A signed link (`/seen/invite/<token>`) that lasts 30 days. |
| `GET /seen/invites/:token` | anyone | Who sent it; signed in, whether you follow them. |
| `POST /seen/invites/:token/accept` | member | You follow the sender (one way). Twice is fine. |

## Rules and where they are

| Rule | Where |
| --- | --- |
| Only people you follow or share a live crew with; never you, a blocked pair, a guest, a suspended or deleted account | `feed.ts` `circleOf` |
| Each author's privacy holds (Takes default everyone, visits default friends = mutual follow) | `feed.ts`, listed as the viewer with `private.audience_allows`, Takes read through `takes/views.ts` `readTake` |
| Only visits marked `shared`; never a party visit; a count of others, never who | `feed.ts` |
| "In your crew X" on items from crew-mates you don't follow | `feed.ts` `why` |
| Invite tokens carry a user ID and an end time only, signed with `API_HASH_KEY` under their own label | `invite-token.ts` |
| A forged, ended or blocked link says "doesn't work" or "ended", never who blocked whom | `index.ts` |

## Run the tests

```bash
cd apps/api
TEST_DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:54422/tonightly_seen \
  npx vitest run --config src/modules/seen/vitest.config.ts        # own database tonightly_seen
```

Set `TEST_DATABASE_URL` as above if your shell already sets it for another project.

## Hand-over (one line each)

1. **Route table**: done. `src/app.ts` mounts the module (`mountSeen`) and lists `extraRouteTables.seen`.
2. **Final form**: move `contract.ts` to `packages/contracts/src/seen.ts`, spread `seenRoutes`
   into `routes` and `seenHandlers` into `allHandlers`; delete `mount.ts`.
3. **Tests**: add `src/modules/*/test/**` to the API's vitest include.
4. **Mobile**: done. `features/me/data/routes.ts` marks `getSeenFeed` `built`.
