// The API client for code that runs in the browser. The real client carries every request and
// response schema, the heaviest thing we ship, so it is downloaded with the first API call and not
// with the first screen (first-screen budget, apps/web/scripts). Server code imports the client directly.
import { ApiCallError, type Client, type ClientOptions } from "@tonightly/contracts";

/** How long "sign out" waits on a hanging line before the browser signs out by itself. A renewal still on its way
 * then cannot sign it back in: SessionProvider.tsx looks at what is stored before it keeps the answer. */
export const SIGN_OUT_MS = 5000;

export function createLazyClient(opts: ClientOptions): Client {
  // What to do when the download fails. Fetched now, while this version is still being served (after a new
  // one goes out it is too late), and not part of the first screen.
  const recovery = import("./stale-page").catch(() => null);
  let real: Promise<Client> | null = null;
  const load = () =>
    (real ??= import("./real-client").then(
      (c) => c.realClient(opts),
      (e: unknown) => {
        // The download failed (a dropped connection): say so like any other network failure, and try again next call.
        real = null;
        // A new version is told apart first. No message: every screen has its own words, and bytes are short.
        return recovery.then(async (r) => {
          await r?.downloadFailed(e);
          throw new ApiCallError(0, "network", "");
        });
      },
    ));
  return {
    call(name, req) {
      const sent = load().then((c) => c.call(name, req));
      if (name !== "signOut") return sent;
      return new Promise((ok, no) => {
        const t = setTimeout(() => no(new ApiCallError(0, "network", "")), SIGN_OUT_MS);
        void sent.finally(() => clearTimeout(t)).then(ok, no);
      });
    },
  };
}
