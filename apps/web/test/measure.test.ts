/** A page that breaks while it streams has already answered 200: it must not be measured as "ok".
 * The markers below are what Next 16.4.6 sends on a production build. */
import http from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
// @ts-expect-error plain script, no types
import { measureRoute } from "../scripts/measure-lib.mjs";

const PAGES: Record<string, string> = {
  "/late-404": '<p>Loading</p><script>$RX=function(b,c){};;$RX("B:0","NEXT_HTTP_ERROR_FALLBACK;404")</script>',
  "/late-throw": '<p>Loading</p><script>$RX("B:0","1429887750")</script>',
  "/broken-boundary": '<!--$!--><template data-dgst="1429887750"></template><p>Loading</p><!--/$-->',
  // A healthy page that leaves part of itself to the browser (/sign-in does).
  "/client-only": '<!--$!--><template data-dgst=""></template><p>Loading</p><!--/$-->',
  "/healthy": '<script>$RC("B:0","S:0")</script><p>Here</p>',
};

describe("measureRoute", () => {
  const server = http.createServer((req, res) => res.end(PAGES[req.url ?? ""] ?? ""));
  let base = "";

  beforeAll(async () => {
    await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });
  afterAll(() => new Promise((r) => server.close(r)));

  it.each(["/late-404", "/late-throw", "/broken-boundary"])("does not measure %s", async (route) => {
    await expect(measureRoute(base, route)).rejects.toThrow("broke while it was drawn");
  });

  it.each(["/client-only", "/healthy"])("measures %s", async (route) => {
    await expect(measureRoute(base, route)).resolves.toMatchObject({ route });
  });
});
