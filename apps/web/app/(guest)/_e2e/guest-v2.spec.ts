import { expect, test, type Page } from "@playwright/test";

/** Made-up plans from the local mock (app/(guest)/_lib/guest/mock.ts). */
const SIMPLE = "/p/FRIDINNER";
const OPEN = "/p/OPENVOTE1";
const LOCKED = "/p/LOCKEDPLAN";

const noSideScroll = async (page: Page) =>
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);

test.describe("guest plan page v2", () => {
  test("shows the plan to a stranger: header, options, a count, no friend's name", async ({ page }) => {
    await page.goto(SIMPLE);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Dinner, Friday 8pm");
    await expect(page.getByText("Amani's plan")).toBeVisible();
    await expect(page.getByText(/Westlands · \d+ in so far/)).toBeVisible();
    await expect(page.getByRole("heading", { name: "Which works for you?" })).toBeVisible();
    await expect(page.getByText("A) Saffron Yard")).toBeVisible();
    await expect(page.getByText("B) Lantern House")).toBeVisible();
    await expect(page.getByRole("button", { name: "I can't make it" })).toBeVisible();
    await expect(page.getByTestId("who-in")).toHaveCount(0);
    // Before joining no friend's first name is anywhere in the page, including its source.
    const html = await page.content();
    for (const n of ["Wanjiru", "Kamau", "Zara"]) expect(html).not.toContain(n);
    await noSideScroll(page);
  });

  test("a guest taps I'm in with no sign-up: they are in, it is their pick, names appear, it survives a reload", async ({ page }) => {
    await page.goto(SIMPLE);
    await page.getByRole("button", { name: /I.m in, Saffron Yard/ }).click();
    await expect(page.getByTestId("you-are-in")).toBeVisible();
    await expect(page.getByRole("heading", { name: "You're in." })).toBeVisible();
    await expect(page.getByText(/Your pick: Saffron Yard/)).toBeVisible();
    // The optional name, and the light install nudge.
    await page.getByLabel(/Add your name/).fill("Brian");
    await expect(page.getByTestId("nudge")).toBeVisible();
    await page.getByRole("button", { name: "Done" }).click();
    await expect(page.getByTestId("who-in")).toContainText("Wanjiru");
    await expect(page.getByRole("button", { name: "Your pick: Saffron Yard" })).toHaveAttribute("aria-pressed", "true");
    await page.reload();
    await expect(page.getByRole("button", { name: "Your pick: Saffron Yard" })).toBeVisible();
    await expect(page.getByTestId("you-are-in")).toHaveCount(0);
    await expect(page.getByTestId("nudge")).toHaveCount(0); // once per plan
    // No login page, no phone field, no code field at any point.
    await expect(page.getByLabel(/phone/i)).toHaveCount(0);
    // The token is not readable by the page's scripts.
    expect(await page.evaluate(() => document.cookie)).not.toContain("pgt_");
    expect((await page.context().cookies()).find((c) => c.name === "pgt_FRIDINNER")?.httpOnly).toBe(true);
  });

  test("a vote is marked at once while it saves, and nothing greys out", async ({ page }) => {
    let release = () => {};
    const held = new Promise<void>((r) => { release = r; });
    await page.route("**/guest-api/**/vote", async (route) => { await held; await route.continue(); });
    await page.goto(OPEN);
    const inSaffron = page.getByRole("button", { name: "In on Saffron Yard" });
    await inSaffron.click();
    await expect(inSaffron).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator("button:disabled")).toHaveCount(0);
    // A second place can be answered while the first is still saving.
    await page.getByRole("button", { name: "Pass on Lantern House" }).click();
    await expect(page.getByRole("button", { name: "Pass on Lantern House" })).toHaveAttribute("aria-pressed", "true");
    release();
    await expect(page.getByTestId("who-in")).toBeVisible();
    await page.reload();
    await expect(page.getByRole("button", { name: "Pass on Lantern House" })).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByRole("button", { name: "In on Saffron Yard" })).toHaveAttribute("aria-pressed", "true");
  });

  test("a vote that does not save is put back, and the page says so", async ({ page }) => {
    await page.route("**/guest-api/**/vote", (route) =>
      route.fulfill({ status: 503, contentType: "application/json", body: JSON.stringify({ error: { code: "unavailable", message: "That didn't work on our side. Try again in a moment." } }) }));
    await page.goto(OPEN);
    const inSaffron = page.getByRole("button", { name: "In on Saffron Yard" });
    await inSaffron.click();
    await expect(page.locator("p.pg-error[role=alert]")).toContainText("That didn't work on our side");
    await expect(inSaffron).toHaveAttribute("aria-pressed", "false");
  });

  /** Keeps the first save of `kind` on the wire until the returned function is called. */
  const holdFirst = async (page: Page, kind: "vote" | "answer") => {
    let release = () => {};
    const held = new Promise<void>((r) => { release = r; });
    let first = true;
    await page.route(`**/guest-api/**/${kind}`, async (route) => {
      if (first) { first = false; await held; }
      await route.continue();
    });
    return () => release();
  };
  const savingWords = (page: Page) => page.getByText("Saving your answer…");

  test("can't, a place, can't again: the guest ends as can't", async ({ page }) => {
    await page.goto(SIMPLE);
    const release = await holdFirst(page, "answer");
    await page.getByRole("button", { name: "I can't make it" }).click();
    await expect(page.getByRole("status").filter({ hasText: "Saving your answer…" })).toBeVisible();
    await page.getByRole("button", { name: /I.m in, Saffron Yard/ }).click();
    await page.getByRole("button", { name: "I can't make it" }).click();
    release();
    await expect(savingWords(page)).toHaveCount(0);
    await expect(page.getByTestId("you-cant")).toBeVisible();
    await expect(page.getByTestId("you-are-in")).toHaveCount(0);
    await page.reload();
    await expect(page.getByTestId("you-cant")).toBeVisible();
  });

  test("a place, can't, the same place again: the guest ends as in", async ({ page }) => {
    await page.goto(SIMPLE);
    const release = await holdFirst(page, "vote");
    await page.getByRole("button", { name: /I.m in, Lantern House/ }).click();
    await page.getByRole("button", { name: "I can't make it" }).click();
    await page.getByRole("button", { name: /I.m in, Lantern House/ }).click();
    await expect(page.getByRole("button", { name: "Your pick: Lantern House" })).toBeVisible();
    release();
    await expect(savingWords(page)).toHaveCount(0);
    await page.reload();
    await expect(page.getByRole("button", { name: "Your pick: Lantern House" })).toBeVisible();
    await expect(page.getByTestId("you-cant")).toHaveCount(0);
  });

  test("open vote: In, can't, In again on the same place", async ({ page }) => {
    await page.goto(OPEN);
    const release = await holdFirst(page, "vote");
    const inSaffron = page.getByRole("button", { name: "In on Saffron Yard" });
    await inSaffron.click();
    await page.getByRole("button", { name: "I can't make it" }).click();
    await expect(inSaffron).toHaveAttribute("aria-pressed", "false");
    await inSaffron.click();
    await expect(inSaffron).toHaveAttribute("aria-pressed", "true");
    release();
    await expect(savingWords(page)).toHaveCount(0);
    await page.reload();
    await expect(inSaffron).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByTestId("coming")).toContainText("You're coming");
  });

  test("a vote that saved but lost its reply is not called a failure", async ({ page }) => {
    await page.route("**/guest-api/**/vote", async (route) => {
      await route.fetch();
      await route.fulfill({ status: 503, contentType: "application/json", body: "{}" });
    });
    await page.goto(OPEN);
    await page.getByRole("button", { name: "In on Saffron Yard" }).click();
    await expect(page.getByTestId("who-in")).toBeVisible();
    await expect(savingWords(page)).toHaveCount(0);
    await expect(page.locator("p.pg-error")).toHaveCount(0);
    await expect(page.getByRole("button", { name: "In on Saffron Yard" })).toHaveAttribute("aria-pressed", "true");
  });

  test("a failure names its place, and says nothing once a newer tap has replaced it", async ({ page }) => {
    let release = () => {};
    const held = new Promise<void>((r) => { release = r; });
    let votes = 0;
    await page.route("**/guest-api/**/vote", async (route) => {
      const n = ++votes;
      if (n === 1) await held;
      if (n === 2) return route.continue();
      await route.fulfill({ status: 503, contentType: "application/json", body: "{}" });
    });
    await page.goto(OPEN);
    await page.getByRole("button", { name: "In on Saffron Yard" }).click();
    await page.getByRole("button", { name: "Pass on Saffron Yard" }).click();
    release();
    await expect(savingWords(page)).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Pass on Saffron Yard" })).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator("p.pg-error")).toHaveCount(0);
    await page.getByRole("button", { name: "In on Lantern House" }).click();
    await expect(page.locator("p.pg-error")).toContainText("Your vote for Lantern House didn't save.");
  });

  test("a guest can change their pick, and say they can't make it", async ({ page }) => {
    await page.goto(SIMPLE);
    await page.getByRole("button", { name: /I.m in, Lantern House/ }).click();
    await page.getByRole("button", { name: "Done" }).click();
    await page.getByRole("button", { name: /I.m in, Saffron Yard/ }).click();
    await expect(page.getByRole("button", { name: "Your pick: Saffron Yard" })).toBeVisible();
    await expect(page.getByRole("button", { name: /I.m in, Lantern House/ })).toBeVisible();
    await page.getByRole("button", { name: "I can't make it" }).click();
    await expect(page.getByTestId("you-cant")).toBeVisible();
  });

  test("can't, then in again on the same place", async ({ page }) => {
    await page.goto(SIMPLE);
    await page.getByRole("button", { name: /I.m in, Saffron Yard/ }).click();
    await page.getByRole("button", { name: "Done" }).click();
    await page.getByRole("button", { name: "I can't make it" }).click();
    await expect(page.getByTestId("you-cant")).toBeVisible();
    // The place is no longer shown as picked, and a tap on it brings the guest back in.
    await expect(page.getByRole("button", { name: "Your pick: Saffron Yard" })).toHaveCount(0);
    await page.getByRole("button", { name: /I.m in, Saffron Yard/ }).click();
    await expect(page.getByTestId("you-cant")).toHaveCount(0);
    await expect(page.getByTestId("you-are-in")).toBeVisible();
    await page.getByRole("button", { name: "Done" }).click();
    await expect(page.getByRole("button", { name: "Your pick: Saffron Yard" })).toBeVisible();
  });

  test("the open vote: In, Maybe and Pass with no sign-up, saved on each tap", async ({ page }) => {
    await page.goto(OPEN);
    await expect(page.getByRole("heading", { name: "Which places work?" })).toBeVisible();
    // Totals are hidden until the guest has voted.
    await expect(page.getByText(/\d+ in · \d+ maybe · \d+ pass/)).toHaveCount(0);
    await page.getByRole("button", { name: "In on Saffron Yard" }).click();
    await expect(page.getByRole("button", { name: "In on Saffron Yard" })).toHaveAttribute("aria-pressed", "true");
    await page.getByRole("button", { name: "Maybe on Lantern House" }).click();
    await expect(page.getByRole("button", { name: "Maybe on Lantern House" })).toHaveAttribute("aria-pressed", "true");
    await page.getByRole("button", { name: "Pass on Kiko's Kitchen" }).click();
    await expect(page.getByRole("button", { name: "Pass on Kiko's Kitchen" })).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByText(/\d+ in · \d+ maybe · \d+ pass/).first()).toBeVisible();
    // A vote is changed in place.
    await page.getByRole("button", { name: "Pass on Lantern House" }).click();
    await expect(page.getByRole("button", { name: "Maybe on Lantern House" })).toHaveAttribute("aria-pressed", "false");
    await page.reload();
    await expect(page.getByRole("button", { name: "In on Saffron Yard" })).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByTestId("coming")).toContainText("You're coming");
    await noSideScroll(page);
  });

  test("open vote: say if you are coming, and change your mind", async ({ page }) => {
    await page.goto(OPEN);
    await page.getByRole("button", { name: "I'm coming" }).click();
    await expect(page.getByTestId("coming")).toContainText("You're coming");
    await page.getByTestId("coming").getByRole("button", { name: "I can't make it" }).click();
    await expect(page.getByTestId("coming")).toContainText("You can't make it");
    await page.getByRole("button", { name: "Actually, I'm coming" }).click();
    await expect(page.getByTestId("coming")).toContainText("You're coming");
  });

  test("a locked plan shows It's on, with in or can't and no vote buttons", async ({ page }) => {
    await page.goto(LOCKED);
    await expect(page.getByRole("heading", { name: "It's on." })).toBeVisible();
    await expect(page.getByText("Saffron Yard")).toBeVisible();
    await expect(page.getByRole("button", { name: "I'm coming" })).toBeVisible();
    await expect(page.getByRole("button", { name: "I can't make it" })).toBeVisible();
    await expect(page.getByTestId("answers-closed")).toHaveCount(0);
    // No place can be voted for. (The "Ask Tilly" panel has its own plain "I'm in".)
    await expect(page.getByRole("button", { name: /^I.m in, / })).toHaveCount(0);
    await expect(page.getByRole("group", { name: /^Your vote on/ })).toHaveCount(0);
  });

  test("a friend opens a locked RSVP plan, taps I'm coming and is shown as coming", async ({ page }) => {
    await page.goto("/p/RSVPNIGHT");
    await expect(page.getByRole("heading", { name: "You're invited." })).toBeVisible();
    await page.getByRole("button", { name: "I'm coming" }).click();
    await expect(page.getByTestId("coming")).toContainText("You're coming");
    await expect(page.getByTestId("who-in")).toContainText("Kamau");
    await page.getByLabel(/Add your name/).fill("Brian");
    await page.getByRole("button", { name: "Save name" }).click();
    await expect(page.getByTestId("who-in")).toContainText("Brian");
    await page.reload();
    await expect(page.getByTestId("coming")).toContainText("You're coming");
    await noSideScroll(page);
  });

  test("a wrong token shows the message and no plan data", async ({ page, context, baseURL }) => {
    await context.addCookies([{ name: "pgt_FRIDINNER", value: "not-a-real-token-00000000000", url: baseURL! }]);
    const res = await page.goto(SIMPLE);
    expect(res!.status()).toBe(200);
    await expect(page.getByTestId("msg-bad_token")).toBeVisible();
    await expect(page.getByRole("heading", { name: "Your spot on this plan has ended" })).toBeVisible();
    const html = await page.content();
    for (const s of ["Saffron Yard", "Lantern House", "Amani", "Westlands", "Wanjiru", "Dinner"]) expect(html).not.toContain(s);
    expect(await page.title()).toBe("Plansy");
    // Starting again opens the link as a new guest.
    await page.getByRole("button", { name: "Start again as a new guest" }).click();
    await expect(page.getByRole("heading", { name: "Which works for you?" })).toBeVisible();
  });

  test("a token that was valid and then stops being valid ends the page without showing the plan", async ({ page, context, baseURL }) => {
    await page.goto(SIMPLE);
    await page.getByRole("button", { name: /I.m in, Saffron Yard/ }).click();
    await page.getByRole("button", { name: "Done" }).click();
    await expect(page.getByTestId("who-in")).toBeVisible();
    // The organiser resets the link: this browser's token no longer matches.
    await context.addCookies([{ name: "pgt_FRIDINNER", value: "organiser-reset-the-link-0000", url: baseURL! }]);
    await page.getByRole("button", { name: "I can't make it" }).click();
    await expect(page.getByTestId("msg-bad_token")).toBeVisible();
    await expect(page.getByText("Saffron Yard")).toHaveCount(0);
    await expect(page.getByTestId("who-in")).toHaveCount(0);
  });

  test("an expired or unknown link shows one message", async ({ page }) => {
    await page.goto("/p/NOSUCHLINK");
    await expect(page.getByTestId("msg-gone")).toBeVisible();
    await expect(page.getByRole("heading", { name: "This link has expired" })).toBeVisible();
    expect(await page.content()).not.toContain("Saffron Yard");
  });

  test("I decide: after the end, the bill is on the guest's first screen", async ({ page }) => {
    // The made-up plans have no bill, so the site's own bill route is answered here.
    await page.route("**/guest-api/ASKWASON1/square-up", (r) => r.fulfill({ json: { squareUp: {
      status: "open", venueName: "Mlima Rooftop", totalShillings: 4000, tipShillings: 0, payTo: { number: "+254700000001" },
      lines: [{ you: true, name: "Baraka", due: 2000, state: "owed", paidIn: null }, { you: false, name: "Amani", due: 2000, state: "confirmed", paidIn: null }],
    } } }));
    // The mock lets a guest join after the end; the real API does not.
    await page.goto("/p/ASKWASON1");
    expect((await page.request.post("/guest-api/ASKWASON1/join", { data: { state: "in", rev: 1 }, headers: { origin: new URL(page.url()).origin } })).status()).toBeLessThan(300);
    await page.reload();
    await expect(page.getByTestId("is-over")).toHaveText("This one is over. Answers are closed.");
    await expect(page.getByTestId("my-part")).toHaveText("Your part is KSh 2,000.");
    // Without scrolling: the amount and the number to pay are both on the screen.
    expect(await page.evaluate(() => window.scrollY)).toBe(0);
    const screen = page.viewportSize()!.height;
    for (const id of ["my-part", "pay-to"]) {
      const box = (await page.getByTestId(id).boundingBox())!;
      expect(box.y + box.height, id).toBeLessThanOrEqual(screen);
    }
    await expect(page.locator(".pg")).toHaveCount(1);
    await noSideScroll(page);
  });

  test("first load is light, and the server sends names to no one who is not in", async ({ page }) => {
    let bytes = 0;
    page.on("response", async (r) => { try { bytes += (await r.body()).length; } catch { /* a redirect or aborted request */ } });
    await page.goto(SIMPLE, { waitUntil: "networkidle" });
    // Uncompressed, so well over what goes over the wire. The G5 line is 300 KB on the wire.
    expect(bytes).toBeLessThan(600 * 1024);
    // Stranger: the API route sends no names either.
    const res = await page.request.get("/guest-api/FRIDINNER");
    expect((await res.json()).card.names).toBeNull();
  });
});
