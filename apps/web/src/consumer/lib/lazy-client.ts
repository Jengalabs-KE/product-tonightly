// The API client for code that runs in the browser. The real client carries every request and
// response schema, the heaviest thing we ship, so it is downloaded with the first API call and not
// with the first screen (first-screen budget, apps/web/scripts). Server code imports the client directly.
import { ApiCallError, type Client, type ClientOptions } from "@tonightly/contracts";

export function createLazyClient(opts: ClientOptions): Client {
  // What to do when the download fails. Fetched now, while this version is still being served (after a new
  // one goes out it is too late), and not part of the first screen.
  const recovery = import("./stale-page").catch(() => null);
  let real: Promise<Client> | null = null;
  const load = () =>
    (real ??= import("@tonightly/contracts").then(
      (c) => c.createClient(opts),
      async (e: unknown) => {
        // The download failed (a dropped connection, or a new version): say which, and try again next call.
        real = null;
        await (await recovery)?.downloadFailed(e);
        // No message: every screen puts its own words to "network", and bytes are short on the first screen.
        throw new ApiCallError(0, "network", "");
      },
    ));
  return {
    async call(name, req) {
      return (await load()).call(name, req);
    },
  };
}
