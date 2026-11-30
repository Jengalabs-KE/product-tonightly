// Page weight budgets for the public consumer pages, first load on an empty cache. Run against a
// production build (next build && next start): the dev server's bundles are not what phones get.
//   Budget: JavaScript under 270 KB and everything under 450 KB, compressed, as sent (30 Nov 2026:
//   241-256 KB JS, 380-426 KB total). About 117 KB is React and Next. Two shared packages add ~80 KB:
//   zod through the contracts client (~41 KB) and every weight of every Phosphor icon through the UI
//   kit (~38 KB). STATUS.md asks their owners for a lighter client; then lower this to 200 KB.
// The guest vote page has its own, tighter budget (B19: under 300 KB).
import { expect, test } from "@playwright/test";
import { fixtures } from "../support";

const JS_BUDGET = Number(process.env.WEIGHT_JS_KB ?? 270) * 1024;
const TOTAL_BUDGET = Number(process.env.WEIGHT_TOTAL_KB ?? 450) * 1024;

test("public pages stay inside the page weight budget", async ({ page }) => {
  test.skip(!process.env.E2E_PROD, "page weight is measured on a production build (set E2E_PROD=1)");
  const t = fixtures();
  const place = t.places.find((p) => p.listing_status === "live" && p.status === "open" && p.category === "food")!;
  const event = t.events.find((e) => e.listing_status === "live")!;
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Network.enable");
  await cdp.send("Network.setCacheDisabled", { cacheDisabled: true });
  const sizes = new Map<string, { type: string; bytes: number }>();
  const types = new Map<string, string>();
  cdp.on("Network.responseReceived", (e) => types.set(e.requestId, e.type));
  cdp.on("Network.loadingFinished", (e) => sizes.set(e.requestId, { type: types.get(e.requestId) ?? "Other", bytes: e.encodedDataLength }));
  const report: string[] = [];
  for (const path of ["/", "/explore", "/events", `/places/${place.id}`, `/events/${event.id}`, "/ask?q=rooftop%20for%206"]) {
    sizes.clear();
    await page.goto(path, { waitUntil: "networkidle" });
    const all = [...sizes.values()];
    const js = all.filter((s) => s.type === "Script").reduce((a, s) => a + s.bytes, 0);
    const total = all.reduce((a, s) => a + s.bytes, 0);
    report.push(`${path}: JS ${Math.round(js / 1024)} KB, total ${Math.round(total / 1024)} KB`);
    expect.soft(js, `${path} JavaScript`).toBeLessThan(JS_BUDGET);
    expect.soft(total, `${path} total`).toBeLessThan(TOTAL_BUDGET);
  }
  console.log(report.join("\n"));
});
