# whatsapp (owned by B22)

Empty on purpose. B22 (WhatsApp go-live) puts the webhook route and its handlers here, on top of `services/whatsapp`.

- Add handlers to `apps/api/src/app.ts` with a one-line change through B09's owner, and the routes to `packages/contracts/src/routes.ts`.
- Webhooks check the Meta signature and ignore replays by message ID (plan/01 6.3).
- Sends run in the worker: enqueue a job (`apps/api/src/worker/queue.ts`) and register a handler; never call Meta inside a request.
