// The API client for code that runs in the browser. The real client carries every request and
// response schema, the heaviest thing we ship, so it is downloaded with the first API call and not
// with the first screen (first-screen budget, apps/web/scripts). Server code imports the client directly.
import { ApiCallError, type Client, type ClientOptions } from "@tonightly/contracts";

export function createLazyClient(opts: ClientOptions): Client {
  let real: Promise<Client> | null = null;
  const load = () =>
    (real ??= import("@tonightly/contracts").then(
      (c) => c.createClient(opts),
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
