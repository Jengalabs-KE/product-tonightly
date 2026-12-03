import { expect, test } from "@playwright/test";

/**
 * The guest page in STAGING mode: the local mock is off (the server has GUEST_PLAN_MOCK=1 and still
 * must not use it), and the page talks to a stand-in for the API's real guest routes
 * (`_e2e/fake-api.mjs`, which logs each call). See playwright.config.ts for the three servers.
 */
const REAL = `http://127.0.0.1:${process.env.GUEST_E2E_REAL_PORT ?? 5188}`;
const FAKE = `http://127.0.0.1:${process.env.GUEST_E2E_API_PORT ?? 5187}`;

test.use({ baseURL: REAL });
test.beforeEach(async ({ request }) => { await request.post(`${FAKE}/__reset`); });

type Call = { method: string; path: string; token: string | null; body: unknown };
const callsOf = async (request: import("@playwright/test").APIRequestContext): Promise<Call[]> => (await request.get(`${FAKE}/__calls`)).json();

test.describe("guest page on the real routes (mock off)", () => {
  test("opening a link shows the plan the real route sent, not a mock plan", async ({ page, request }) => {
    await page.goto("/p/REALROUTE1");
    await expect(page.getByText("Nia's plan")).toBeVisible();
    await expect(page.getByText("A) Test Kitchen One")).toBeVisible();
    await expect(page.getByText("B) Test Garden Two")).toBeVisible();
    expect(await page.content()).not.toMatch(/Saffron|Lantern House|Amani/);
    expect((await callsOf(request)).some((c) => c.method === "GET" && c.path === "/guest/plans/REALROUTE1")).toBe(true);
  });

  test("a mock link code is not a plan here: the API says it is not there, and the page says so", async ({ page }) => {
    await page.goto("/p/FRIDINNER");
    await expect(page.getByTestId("msg-gone")).toBeVisible();
    expect(await page.content()).not.toContain("Saffron Yard");
  });

  test("I'm in, a name, then Done shows 'Your pick: <place>' (the guest page in production mode)", async ({ page, request }) => {
    await page.goto("/p/REALROUTE1");
    await page.getByRole("button", { name: /I.m in, Test Kitchen One/ }).click();
    await expect(page.getByTestId("you-are-in")).toBeVisible();
    await expect(page.getByText(/Your pick: Test Kitchen One/)).toBeVisible();
    await page.getByLabel(/Add your name/).fill("Brian");
    await page.getByRole("button", { name: "Done" }).click();
    await expect(page.getByTestId("you-are-in")).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Your pick: Test Kitchen One" })).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByTestId("who-in")).toContainText("Brian");
    // The page's scripts cannot read the token; the cookie is httpOnly.
    expect(await page.evaluate(() => document.cookie)).not.toContain("pgt_");
    expect((await page.context().cookies()).find((c) => c.name === "pgt_REALROUTE1")?.httpOnly).toBe(true);
    // The real routes got join, vote and name, and the last two carried the token the join returned.
    const sent = (await callsOf(request)).filter((c) => c.method !== "GET");
    expect(sent.map((c) => `${c.method} ${c.path.replace("/guest/plans/REALROUTE1", "")}`)).toEqual(["POST /join", "PUT /vote", "PUT /name"]);
    expect(sent[0]!.token).toBeNull();
    expect(sent[1]!.token).toMatch(/^gst_/);
    expect(sent[2]!.token).toBe(sent[1]!.token);
    expect(sent[2]!.body).toEqual({ firstName: "Brian" });
    // It survives a reload (the token cookie is sent on).
    await page.reload();
    await expect(page.getByRole("button", { name: "Your pick: Test Kitchen One" })).toBeVisible();
  });

  test("I can't make it shows the out state and clears the pick, also after a reload", async ({ page }) => {
    await page.goto("/p/REALROUTE1");
    await page.getByRole("button", { name: /I.m in, Test Kitchen One/ }).click();
    await page.getByRole("button", { name: "Done" }).click();
    await expect(page.getByRole("button", { name: "Your pick: Test Kitchen One" })).toBeVisible();
    await page.getByRole("button", { name: "I can't make it" }).click();
    await expect(page.getByTestId("you-cant")).toBeVisible();
    await expect(page.getByRole("button", { name: "Your pick: Test Kitchen One" })).toHaveCount(0);
    await page.reload();
    await expect(page.getByTestId("you-cant")).toBeVisible();
    await expect(page.getByRole("button", { name: "Your pick: Test Kitchen One" })).toHaveCount(0);
  });

  test("a link turned off shows its own message and no plan", async ({ page }) => {
    await page.goto("/p/REALOFF001");
    await expect(page.getByTestId("msg-gone")).toBeVisible();
    await expect(page.getByRole("heading", { name: "This link has expired" })).toBeVisible();
  });

  test("a closed (locked) plan shows It's on, with no vote buttons", async ({ page }) => {
    await page.goto("/p/REALLOCKED");
    await expect(page.getByRole("heading", { name: "It's on." })).toBeVisible();
    await expect(page.getByText("Test Kitchen One")).toBeVisible();
    await expect(page.getByRole("button", { name: /^I.m in/ })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "I'm coming" })).toBeVisible();
  });

  test("a locked RSVP plan: I'm coming joins and answers through the real routes", async ({ page, request }) => {
    await page.goto("/p/REALRSVP01");
    await expect(page.getByRole("heading", { name: "You're invited." })).toBeVisible();
    await page.getByRole("button", { name: "I'm coming" }).click();
    await expect(page.getByTestId("coming")).toContainText("You're coming");
    const sent = (await callsOf(request)).filter((c) => c.method !== "GET");
    expect(sent.map((c) => `${c.method} ${c.path.replace("/guest/plans/REALRSVP01", "")}`)).toEqual(["POST /join", "PUT /answer"]);
  });

  test("a happened plan says answers are closed and refuses a join with the closed message", async ({ page, request }) => {
    await page.goto("/p/REALDONE01");
    await expect(page.getByTestId("answers-closed")).toBeVisible();
    await expect(page.getByRole("button", { name: /I'm coming|I can't make it/ })).toHaveCount(0);
    const res = await request.post("/guest-api/REALDONE01/join", { data: {} });
    expect(res.status()).toBe(409);
    expect(JSON.stringify(await res.json())).toContain("This plan is locked, so votes are closed.");
  });

  test("a guest who joined before the lock: a vote is refused with the closed message, and in or can't still work", async ({ page, request }) => {
    await page.goto("/p/REALROUTE1");
    await page.getByRole("button", { name: /I.m in, Test Kitchen One/ }).click();
    await page.getByRole("button", { name: "Done" }).click();
    await expect(page.getByRole("button", { name: "I can't make it" })).toBeVisible();
    expect((await request.get(`${FAKE}/__lock?code=REALROUTE1`)).ok()).toBe(true);
    // The page's own call, with this browser's token cookie: the API refuses it, and the guest reads why.
    const res = await page.request.put("/guest-api/REALROUTE1/vote", { data: { pitchId: "00000000-0000-4000-8000-000000000002", value: "in" } });
    expect(res.status()).toBe(409);
    const body = await res.json();
    expect(body.error.code).toBe("plan_closed");
    expect(body.error.message).toBe("This plan is locked, so votes are closed.");
    const sent = (await callsOf(request)).filter((c) => c.method === "PUT" && c.path.endsWith("/vote") && (c.body as { pitchId: string }).pitchId.endsWith("2"));
    expect(sent[0]!.token).toMatch(/^gst_/);
    // Opened again, the decided plan has no vote buttons; the guest can still say they can't make it.
    await page.reload();
    await expect(page.getByRole("heading", { name: "It's on." })).toBeVisible();
    await expect(page.getByRole("button", { name: /^I.m in/ })).toHaveCount(0);
    await page.getByRole("button", { name: "I can't make it" }).click();
    await expect(page.getByTestId("coming")).toContainText("You can't make it");
  });

  test("a full plan says so when a friend taps I'm in", async ({ page }) => {
    await page.goto("/p/REALFULL01");
    await page.getByRole("button", { name: /I.m in, Test Kitchen One/ }).click();
    await expect(page.locator("p.pg-error")).toContainText(/plan is full/i);
    await expect(page.getByTestId("you-are-in")).toHaveCount(0);
  });
});
