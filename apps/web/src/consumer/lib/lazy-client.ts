// The API client for code that runs in the browser. The real client carries every request and
// response schema, the heaviest thing we ship, so it is downloaded with the first API call and not
// with the first screen (first-screen budget, apps/web/scripts). Server code imports the client directly.
import { ApiCallError, type Client, type ClientOptions } from "@tonightly/contracts";

/** How long "sign out" waits on a hanging line before the browser signs out by itself. */
export const SIGN_OUT_MS = 5000;
/** How many sign-outs gave up waiting, in every client here. */
let gaveUp = 0;

export function createLazyClient(opts: ClientOptions): Client {
  let real: Promise<Client> | null = null;
  const load = () =>
    (real ??= import("./real-client").then(
      (c) => c.realClient(opts),
      (e: unknown) => {
        // The download failed (a dropped connection): say so like any other network failure, and try again next call.
        real = null;
        throw new ApiCallError(0, "network", e instanceof Error ? e.message : "network error");
      },
    ));
  return {
    call(name, req) {
      const before = gaveUp;
      const sent = load().then((c) => c.call(name, req));
      // A renewal still on its way when sign-out gave up must not bring the session back.
      if (name === "refresh") return sent.finally(() => { if (gaveUp !== before) throw new ApiCallError(401, "session_ended", ""); });
      if (name !== "signOut") return sent;
      return new Promise((ok, no) => {
        const t = setTimeout(() => { gaveUp++; no(new ApiCallError(0, "network", "")); }, SIGN_OUT_MS);
        void sent.finally(() => clearTimeout(t)).then(ok, no);
      });
    },
  };
}
