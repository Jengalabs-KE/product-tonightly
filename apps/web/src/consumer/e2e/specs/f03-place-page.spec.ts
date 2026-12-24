// F-3 Place page (docs/product/11), consumer web. Menus, takes and ratings need routes the API
// doesn't have yet (STATUS.md): their tabs show honest empty states, tested here.
import { expect, test } from "@playwright/test";
import { API, fixtures, lowEnd } from "../support";

test.describe("F-3 Place page", () => {
  test("a card opens the place page with name, kind, area, price, labels, freshness and actions", async ({ page }, info) => {
    if (info.project.name === "low-end-android") await lowEnd(page);
    await page.goto("/explore?category=food");
    const card = page.locator("article.tn-card").first();
    const name = (await card.locator("h3").innerText()).trim();
    await card.locator("h3 a").click();
    await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
    // Kind, area and price in one line under the name ("Nyama choma · Westlands · KSh 1,900 a head").
    const meta = page.getByRole("heading", { level: 1, name }).locator("xpath=following-sibling::p[1]");
    await expect(meta).toHaveText(/^.+ · .+ · (KSh [\d,]+ a head|\$+)(, not checked|, as of [A-Z][a-z]{2} \d{4})?$/);
    await expect(page.getByText(/^(Verified|Found|Unconfirmed)$/).first()).toBeVisible();
    await expect(page.getByText(/Checked .+|Not checked yet/).first()).toBeVisible();
    await expect(page.getByRole("heading", { name: "Ratings by source" })).toBeVisible();
    await expect(page.getByRole("link", { name: /Directions to / })).toBeVisible();
    await expect(page.getByRole("button", { name: /^Save / })).toBeVisible();
    // Suggest to plan only shows with an open plan: a visitor has none.
    await expect(page.getByRole("button", { name: "Suggest to plan" })).toHaveCount(0);

    // Tabs (wait until the page's scripts have loaded: a slow phone takes a while).
    await page.waitForLoadState("networkidle");
    await page.getByRole("tab", { name: "Menu" }).click();
    await expect(page.getByText(/We never guess allergens/)).toBeVisible();
    await page.getByRole("tab", { name: "Takes" }).click();
    await expect(page.getByText("No takes yet.")).toBeVisible();
    await page.getByRole("tab", { name: "Overview" }).click();
    await expect(page.getByRole("heading", { name: "Opening hours" })).toBeVisible();

    // Report a problem.
    await page.getByRole("button", { name: "Report a problem" }).click();
    await expect(page.getByRole("dialog", { name: /Something wrong with/ })).toBeVisible();
  });

  test("search engines get a canonical link, structured data and a share card", async ({ page, request }) => {
    const place = fixtures().places.find((p) => p.listing_status === "live" && p.status === "open" && p.category === "food")!;
    const res = await page.goto(`/places/${place.id}`);
    expect(res?.url()).toMatch(new RegExp(`/places/${place.id}/[a-z0-9-]+$`));
    const ld = JSON.parse((await page.locator('script[type="application/ld+json"]').first().textContent())!);
    expect(ld["@type"]).toBe("Restaurant");
    expect(ld.name).toBe(place.name);
    expect(ld.geo.latitude).toBeCloseTo(place.location.lat, 4);
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", /\/places\//);
    const og = await page.locator('meta[property="og:image"]').getAttribute("content");
    const img = await request.get(og!);
    expect(img.status()).toBe(200);
    expect(img.headers()["content-type"]).toContain("image/png");
  });

  // The fixtures hide places closed for good (listing_status hidden), so the API no longer serves
  // them; a place closed for now keeps its page with a notice. STATUS.md asks B08/B26 which applies.
  test("a closed venue keeps its page with a Closed notice", async ({ page }) => {
    const closed = fixtures().places.find((p) => p.listing_status === "live" && p.status === "closed_temporarily")!;
    await page.goto(`/places/${closed.id}`);
    await expect(page.getByText("Closed for now.")).toBeVisible();
    // A closed place takes no plans and shows no booking buttons.
    await expect(page.getByText("Not taking plans while it's closed.")).toBeVisible();
    await expect(page.getByRole("link", { name: /Start a plan/ })).toHaveCount(0);
    await expect(page.getByRole("link", { name: /Message them on WhatsApp|Call to book/ })).toHaveCount(0);
    await expect(page.getByRole("heading", { name: "Usual hours" })).toBeVisible();
  });

  test("an event page shows its label, checked time, tickets and Plan this, with Event structured data", async ({ page, request }) => {
    await page.goto("/events?when=week");
    // The first listed event that has a ticket link: not every event has one, and the list's order moves with the hour.
    let card = page.locator("article.tn-card").first();
    let ticketUrl: string | null = null;
    for (const c of await page.locator("article.tn-card").all()) {
      const id = /\/events\/([0-9a-f-]{36})/.exec((await c.locator("h3 a").getAttribute("href")) ?? "")?.[1];
      const res = await request.get(`${API}/events/${id}`);
      const { event } = (await res.json()) as { event: { ticketUrl: string | null; status: string; startsAt: string } };
      if (event.ticketUrl && event.status === "scheduled" && Date.parse(event.startsAt) > Date.now() + 3600_000) {
        card = c;
        ticketUrl = event.ticketUrl;
        break;
      }
    }
    expect(ticketUrl, "a listed upcoming event has a ticket link").not.toBeNull();
    const title = (await card.locator("h3").innerText()).trim();
    await card.locator("h3 a").click();
    await expect(page.getByRole("heading", { level: 1, name: title })).toBeVisible();
    await expect(page.getByText(/^(Verified|Found|Unconfirmed)$/).first()).toBeVisible();
    await expect(page.getByText(/^(Checked .+|Not checked yet)$/).first()).toBeVisible();
    await expect(page.getByRole("link", { name: /Plan this/ }).first()).toBeVisible();
    await expect(page.getByRole("link", { name: /Get tickets/ })).toHaveAttribute("href", new URL(ticketUrl!).toString());
    const ld = JSON.parse((await page.locator('script[type="application/ld+json"]').first().textContent())!);
    expect(ld["@type"]).toBe("Event");
  });

  test("an unknown place is a plain 404", async ({ page }) => {
    const res = await page.goto("/places/00000000-0000-4000-8000-000000000000/nowhere");
    expect(res?.status()).toBe(404);
    await expect(page.getByText(/can.t find that page/i)).toBeVisible();
  });
});
