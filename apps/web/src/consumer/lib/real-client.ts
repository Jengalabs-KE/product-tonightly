// The client itself, downloaded with the first API call (lazy-client.ts). Nothing here is in a first screen.
import { createClient, type Client, type ClientOptions } from "@tonightly/contracts";

/** A change already sent still arrives if the page is reloaded or closed (the swipe card's vote on pagehide).
 * Small bodies only: browsers refuse a kept-alive request past 64 KB.
 * Never a call that spends a one-time token or code for a new session: with the page gone nobody stores the answer,
 * so a kept-alive renewal would sign the person out. */
const SPENDS_ONCE = /\/auth\/(refresh|otp\/verify|google|apple)$/;
const outlivesPage = (f?: typeof fetch): typeof fetch => (url, init) =>
  (f ?? fetch)(url, init?.method === "GET" || SPENDS_ONCE.test(String(url)) || String(init?.body ?? "").length > 8_000 ? init : { ...init, keepalive: true });

/** Adding kept plans to an account (../kept/browserPlans.ts). It works on the same schemas, so it comes with them. */
export { moveKeptPlans } from "@tonightly/contracts";

export const realClient = (opts: ClientOptions): Client => createClient({ ...opts, fetch: outlivesPage(opts.fetch) });
