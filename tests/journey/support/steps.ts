/** The journey, one step per function, as a person does it on the web. */
import { expect, type Page } from "@playwright/test";
import { API, PLACES, type PlaceKey } from "./env";
import { codeFor, type Person } from "./people";

export type Choice = "In" | "Maybe" | "Pass";

/** From the account ask (shown when something needs an account) through a new account. */
export async function createAccount(person: Person): Promise<void> {
  const { page, phone, name } = person;
  // /plans signed out has its own box (plan/24 PF27); every other page that needs an account has the ask.
  await page.getByTestId("account-ask").or(page.getByTestId("no-account-plans")).getByRole("link", { name: "Create account" }).click();
  await page.getByLabel("Mobile number").fill(phone!);
  await page.getByTestId("terms").locator("input").check();
  await page.getByRole("button", { name: "Send code" }).click();
  await page.getByLabel("Six-digit code").fill(await codeFor(phone!));
  await page.getByRole("button", { name: "Create account" }).click();
  await page.getByLabel("First name").fill(name);
  await page.getByRole("button", { name: "Next" }).click();
  await page.getByRole("button", { name: "Skip" }).click();
  await page.getByRole("button", { name: "Go to Today" }).click();
  await expect(page).not.toHaveURL(/sign-in/);
}

/** Open the app and ask Tilly, then "Plan this" on one of the picks. */
export async function askAndPick(page: Page, place: PlaceKey, insideTheApp = false): Promise<void> {
  await page.goto("/");
  await page.locator("#hero-ask").fill("dinner in Westlands");
  await page.locator("#hero-ask").press("Enter");
  await page.waitForURL(/\/ask\?q=/);
  await ready(page);
  // A mark that survives only if "Plan this" changes the page inside the app, without a full load.
  await page.evaluate(() => Object.assign(window, { journeyMark: true }));
  await planThis(page, place);
  if (insideTheApp) expect(await page.evaluate(() => "journeyMark" in window), "\"Plan this\" stayed inside the app").toBe(true);
}

/**
 * Waits until the page's scripts have run. A tap before that loads the next page in full (or, on a
 * button, does nothing), which is not what a person on a loaded page gets.
 */
export const ready = (page: Page) => page.waitForLoadState("networkidle");

async function planThis(page: Page, place: PlaceKey): Promise<void> {
  await ready(page);
  await page.locator(`a[href="/plans/new?placeId=${PLACES[place].id}"]`).filter({ visible: true }).first().click();
  await page.waitForURL(/\/plans\/new\?placeId=/);
}

/** Open the app, search for a place, open its page and start a plan from there. */
export async function searchAndPick(page: Page, place: PlaceKey): Promise<void> {
  await page.goto("/");
  await page.goto(`/search?q=${encodeURIComponent(PLACES[place].name)}`);
  await ready(page);
  await page.getByRole("link", { name: new RegExp(PLACES[place].name) }).filter({ visible: true }).first().click();
  await ready(page);
  await page.getByRole("link", { name: /^Start a plan/ }).filter({ visible: true }).first().click();
  await page.waitForURL(/\/plans\/new\?placeId=/);
}

/**
 * Pick a place while signed out, make the account the app asks for, and arrive on "New plan".
 * Known fault F1: after "Plan this" the account ask sends the new person back to the page before,
 * so they have to tap the place again. The journey does what a person would do.
 */
export async function pickAndSignUp(person: Person, via: "ask" | "search", place: PlaceKey): Promise<void> {
  const { page } = person;
  if (via === "ask") await askAndPick(page, place);
  else await searchAndPick(page, place);
  await createAccount(person);
  if (!/\/plans\/new/.test(page.url())) {
    await planThis(page, place);
  }
  await expect(page.getByRole("heading", { name: "New plan" })).toBeVisible();
}

export interface Plan {
  id: string;
  /** The link as shared, /p/<code>. */
  link: string;
  keycode: string;
}

export async function readShare(page: Page): Promise<Plan> {
  await expect(page.getByLabel("Plan link")).toContainText("/p/");
  const link = (await page.getByLabel("Plan link").innerText()).trim();
  const wa = await page.getByRole("link", { name: "Share on WhatsApp" }).getAttribute("href");
  expect(wa).toContain("https://wa.me/?text=");
  expect(decodeURIComponent(wa!)).toContain(link);
  const keycode = (await page.locator(".c-keycode").first().innerText()).replace(/[^A-Z]/g, "");
  expect(keycode).toHaveLength(6);
  return { id: new URL(page.url()).pathname.split("/")[2]!, link, keycode };
}

/** "New plan" for tomorrow, then the share panel. */
export async function startPlan(page: Page, title: string): Promise<Plan> {
  await page.getByRole("group", { name: "Day" }).getByRole("button", { name: "Tomorrow" }).click();
  await page.getByLabel("Name it (optional)").fill(title);
  await page.getByRole("button", { name: "Start the plan" }).click();
  await expect(page.getByRole("heading", { level: 1, name: title })).toBeVisible();
  return readShare(page);
}

/** An account for someone who starts at the plans page, with their sign-in seen by the test. */
export async function signedIn(person: Person): Promise<Person> {
  await person.page.goto("/plans");
  await createAccount(person);
  await person.page.goto("/plans");
  await expect.poll(() => person.token, { message: "the signed-in token" }).toBeTruthy();
  return person;
}

export async function call<T>(person: Person, method: string, path: string, body?: unknown): Promise<T> {
  expect(person.token, "the person is signed in").toBeTruthy();
  const res = await fetch(`${API}${path}`, {
    method,
    headers: { authorization: `Bearer ${person.token}`, ...(body ? { "content-type": "application/json" } : {}) },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const text = await res.text();
  expect(res.ok, `${method} ${path} -> ${res.status} ${text.slice(0, 300)}`).toBeTruthy();
  return JSON.parse(text) as T;
}

/**
 * A plan made with the same call the apps use: 2 or 3 places, by "Simply decide" or full vote.
 */
export async function makePlan(person: Person, title: string, mode: "simple" | "open", places: PlaceKey[]): Promise<string> {
  const day = new Date(Date.now() + 36 * 3_600_000).toISOString().slice(0, 10);
  const made = await call<{ plan: { id: string; loop: { mode: string } } }>(person, "POST", "/plans", {
    occasion: "dinner",
    title,
    mode,
    planDate: day,
    proposedWindow: { start: `${day}T16:00:00.000Z`, end: `${day}T19:00:00.000Z` },
    options: places.map((p) => PLACES[p].id),
  });
  expect(made.plan.loop.mode).toBe(mode);
  return made.plan.id;
}

/**
 * A "Simply decide" plan. The web's "New plan" always opens a full vote (known fault F8; the phone
 * app has the choice), so this makes it with the call and then opens it on the web.
 */
export async function startSimplePlan(person: Person, title: string, places: PlaceKey[]): Promise<Plan> {
  const id = await makePlan(person, title, "simple", places);
  await person.page.goto(`/plans/${id}?invite=1`);
  return readShare(person.page);
}

export async function pitch(page: Page, place: PlaceKey): Promise<void> {
  const name = PLACES[place].name;
  await page.getByRole("button", { name: "Pitch a spot" }).first().click();
  const dialog = page.getByRole("dialog", { name: "Pitch a spot" });
  await dialog.getByLabel("Search places").fill(name);
  await dialog.getByRole("button", { name: "Search" }).click();
  await dialog.locator(".li").filter({ hasText: name }).getByRole("button", { name: "Pitch" }).click();
  await expect(dialog.getByText(/^Pitched/)).toBeVisible();
  await dialog.getByRole("button", { name: "Close" }).click();
  await expect(page.locator("li.c-pitch").filter({ hasText: name })).toBeVisible();
}

/** A signed-in friend answers on the plan page. In "Simply decide" the only answer is the pick. */
export async function memberVote(page: Page, place: PlaceKey, choice: Choice): Promise<void> {
  const name = PLACES[place].name;
  const row = page.locator("li.c-pitch").filter({ hasText: name });
  const radio = row.getByRole("radio", { name: choice });
  const pick = row.getByRole("button", { name: `I'm in, ${name}` });
  await expect(radio.or(pick)).toBeVisible();
  const simple = await pick.isVisible();
  if (simple) expect(choice, "\"Simply decide\" has no Maybe or Pass").toBe("In");
  const saved = page.waitForResponse((r) => r.url().includes("/vote") && r.request().method() !== "OPTIONS");
  await (simple ? pick : radio).click();
  expect((await saved).ok()).toBeTruthy();
  if (simple) await expect(row.getByRole("button", { name: `Your pick: ${name}`, pressed: true })).toBeVisible();
  else await expect(radio).toBeChecked();
}

/** A new friend makes an account from the plans page and joins with the six-letter code. */
export async function joinByCode(person: Person, plan: Plan, title: string): Promise<void> {
  const { page } = person;
  await page.goto("/plans");
  await createAccount(person);
  await page.goto("/plans");
  await page.getByLabel("Plan code").fill(plan.keycode);
  await page.getByRole("button", { name: "Join", exact: true }).click();
  await expect(page.getByRole("heading", { level: 1, name: title })).toBeVisible();
}

export async function openLink(guest: Person, plan: Plan): Promise<void> {
  await guest.page.goto(plan.link);
  await expect(guest.page.getByText("Which places work?").or(guest.page.getByText("Which works for you?")).or(guest.page.getByTestId("its-on"))).toBeVisible();
  await ready(guest.page);
}

async function saveName(guest: Person): Promise<void> {
  const field = guest.page.getByLabel("Add your name?");
  await field.fill(guest.name);
  await guest.page.getByRole("button", { name: "Save name" }).click();
  await expect(field).toBeHidden();
}

/**
 * A guest in a full vote: In, Maybe or Pass on each place, then their first name. The page marks a tap
 * before it is saved, so each vote waits for the server's OK, and the marks are read again after a reload.
 */
export async function guestVotes(guest: Person, votes: Partial<Record<PlaceKey, Choice>>): Promise<void> {
  const taps = Object.entries(votes) as [PlaceKey, Choice][];
  const button = (place: PlaceKey, choice: Choice) => guest.page.getByRole("button", { name: `${choice} on ${PLACES[place].name}` });
  for (const [place, choice] of taps) {
    const saved = guest.page.waitForResponse((r) => r.url().endsWith("/vote") && r.request().method() === "PUT");
    await button(place, choice).click();
    expect((await saved).ok(), `${guest.name}'s ${choice} on ${PLACES[place].name} was saved`).toBeTruthy();
  }
  await saveName(guest);
  await guest.page.reload();
  for (const [place, choice] of taps) await expect(button(place, choice)).toHaveAttribute("aria-pressed", "true");
  await ready(guest.page);
}

/** A guest in "Simply decide": one tap, their first name, done. */
export async function guestPicks(guest: Person, place: PlaceKey): Promise<void> {
  await guest.page.getByRole("button", { name: `I'm in, ${PLACES[place].name}` }).click();
  await expect(guest.page.getByTestId("you-are-in")).toBeVisible();
  await guest.page.getByLabel("Add your name?").fill(guest.name);
  await guest.page.getByRole("button", { name: "Done" }).click();
  await expect(guest.page.getByRole("button", { name: `Your pick: ${PLACES[place].name}` })).toBeVisible();
}

export async function guestAnswers(guest: Person, answer: "in" | "out"): Promise<void> {
  const panel = guest.page.getByTestId("coming");
  if (answer === "in") await panel.getByRole("button", { name: /I'm coming|Actually/ }).click();
  else {
    // "Simply decide" has the link under the places; a full vote has it in the coming panel.
    await guest.page.getByRole("button", { name: "I can't make it" }).click();
  }
  if (await panel.isVisible()) await expect(panel).toContainText(answer === "in" ? "You're coming" : "You can't make it");
  else await expect(guest.page.getByTestId("you-cant")).toBeVisible();
}

export async function lockNow(page: Page, planId: string): Promise<void> {
  await page.goto(`/plans/${planId}`);
  await page.getByRole("button", { name: "Lock it now" }).click();
  await expect(page.locator(".plw-itson-kicker")).toHaveText("It's on");
}
