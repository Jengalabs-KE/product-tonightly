// Every public page fits a small Android phone: nothing scrolls sideways. (Tap-target sizes are the
// kit's; its tests check them.)
import { expect, test } from "@playwright/test";
import { fixtures } from "../support";

const pages = () => {
  const t = fixtures();
  const place = t.places.find((p) => p.listing_status === "live" && p.status === "open" && p.category === "food")!;
  const event = t.events.find((e) => e.listing_status === "live")!;
  return ["/", "/explore", "/explore?view=map", "/events?when=week", "/ask?q=rooftop%20for%206", `/places/${place.id}`, `/events/${event.id}`, "/sign-in", "/plans", "/get-the-app"];
};

test("public pages fit a 360px phone without sideways scrolling", async ({ page }) => {
  for (const path of pages()) {
    await page.goto(path);
    await page.waitForLoadState("networkidle");
    const { scroll, client } = await page.evaluate(() => ({ scroll: document.documentElement.scrollWidth, client: document.documentElement.clientWidth }));
    expect(scroll, `${path} is ${scroll}px wide on a ${client}px screen`).toBeLessThanOrEqual(client + 1);
  }
});
