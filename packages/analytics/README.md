# @tonightly/analytics

One typed `track()` for the app, the web app and the guest page. Every event in the tracking plan in
`docs/product/18` is here, with the only properties it may carry. Events go to our own store
(`events_raw`, through the API), never to an outside analytics tool (docs/legal/06, README A8).

```ts
import { createAnalytics, httpTransport } from "@tonightly/analytics";

const analytics = createAnalytics({
  platform: "android",
  appVersion: "1.0.0",
  transport: httpTransport({ baseUrl: API_URL, getAuthToken: () => session?.access_token ?? null }),
});
analytics.newSession();
analytics.setContext({ cityId, areaId, screen: "plan/vote" });
analytics.track("swipe", { value: "love" }, { planId });   // checked by the compiler
```

## Privacy by shape

- A property is a yes/no, a whole number, an ID or a word from a fixed list, and the screen is one of a fixed
  list of route names (`SCREENS`). There is no free-text field, so a name, phone number, email, message or Ask
  text has nowhere to go.
- The phone may send only the events marked `client`; the API and worker send the `server` ones (a Plan
  locked, a payment completed), so a changed app cannot claim them.
- Location is the area ID, never a point. The device never sends who it is: the API takes the account from
  the session and the database swaps it for a pseudonymous ID.
- `allergy_set` says only that an allergy was set, never which.
- The database checks every event again (`private.track_events` and a trigger on `events_raw`), because a
  client can be changed.

## How it sends

Events wait in memory and go in batches of 20 (at most 50), every 10 seconds, or on `flush()`. A failed send
keeps them for the next try, up to 500; the oldest go first when full. Nothing is written to cookies or
browser storage. The phone app may pass a `storage` adapter to keep unsent events across restarts; saved
events older than 7 days are dropped on load (the database would refuse them).

In development a bad event throws (`strict`, on unless `NODE_ENV` is `production`); in production it is
dropped and `onDrop` is called.

## The tracking plan

`src/plan.ts` is the single source. The migration `…_b32_warehouse.sql` holds the same plan as SQL; print it
with `pnpm --filter @tonightly/analytics plan:sql` and paste it between the BEGIN and END lines in a **new**
migration when the plan changes (a test fails if the newest copy drifts from `plan.ts`).

Added to the list in docs/product/18: `app_opened` (sessions, for retention and weekly users) and
`onboarding_completed` (the onboarding completion metric in docs/product/13).

## The API contract

`src/contract.ts`: `POST /v1/events` with `{ events: TrackedEvent[] }`, answered with
`{ accepted, duplicates, rejected, reasons }`. `packages/contracts` (B09) is not on `main` yet; B09 re-exports
these types from there and adds the one route line.
