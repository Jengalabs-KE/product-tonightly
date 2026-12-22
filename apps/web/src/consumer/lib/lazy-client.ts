// The API client for code that runs in the browser. The real client carries every request and
// response schema, the heaviest thing we ship, so it is downloaded with the first API call and not
// with the first screen (first-screen budget, apps/web/scripts). Server code imports the client directly.
import { ApiCallError, type Client, type ClientOptions } from "@tonightly/contracts";

/** A change already sent still arrives if the page is reloaded or closed (the swipe card's vote on pagehide).
 * Small bodies only: browsers refuse a kept-alive request past 64 KB. */
const outlivesPage = (f?: typeof fetch): typeof fetch => (url, init) =>
  (f ?? fetch)(url, init?.method === "GET" || String(init?.body ?? "").length > 8_000 ? init : { ...init, keepalive: true });

export function createLazyClient(opts: ClientOptions): Client {
  let real: Promise<Client> | null = null;
  const load = () =>
    (real ??= import("@tonightly/contracts").then(
      (c) => c.createClient({ ...opts, fetch: outlivesPage(opts.fetch) }),
      (e: unknown) => {
        // The download failed (a dropped connection): say so like any other network failure, and try again next call.
        real = null;
        throw new ApiCallError(0, "network", e instanceof Error ? e.message : "network error");
      },
    ));
  return {
    async call(name, req) {
      return (await load()).call(name, req);
    },
  };
}
