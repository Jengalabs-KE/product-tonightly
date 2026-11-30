# @tonightly/contracts

The API's contract: every request and response schema for `apps/api`, in one route table, plus a
typed client. The apps import it, so a change to a response shape is a type error in the app, not a
surprise at run time.

```ts
import { createClient } from "@tonightly/contracts";

const api = createClient({ baseUrl: "http://127.0.0.1:5185", getToken: () => session?.accessToken ?? null });
const { plan } = await api.call("createPlan", { body: { occasion: "dinner", planDate, proposedWindow } });
await api.call("castVote", { params: { planId: plan.id, pitchId }, body: { value: "love" } });
```

- `routes` (`src/routes.ts`): name, method, path, who may call it (`public`, `user`, `member` = not a
  web guest, `staff` with roles), rate-limit class, schemas and success status. 73 routes.
- Bodies are strict: unknown fields are refused with 400. Responses are filtered: the API drops any
  field the contract does not name before it leaves the server.
- Errors always look like `{ error: { code, message, retryAfterSeconds?, issues? } }`. `code` is
  one of `ErrorCode`; messages are plain English and safe to show.
- `createClient({ validate: true })` checks every response against the contract (tests and dev builds).
- `CONTRACT_VERSION` goes up when a response shape changes in a way old apps cannot read.
- Live Plan totals: subscribe to the private Realtime channel `plan:<planId>` (events `totals` and
  `status`) with the API's access token; `planTotals` returns the same shape and the topic.

Adding a route: add it to `routes`, add the handler in the owning module of `apps/api`, register it
in `apps/api/src/app.ts`, and call it in a test (`apps/api/test/coverage.test.ts` fails otherwise).

```bash
pnpm --filter @tonightly/contracts test
```
