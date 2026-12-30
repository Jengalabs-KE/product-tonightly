// F-4 Group plan, consumer web side (docs/product/11 and 04): start a plan from a place, invite by
// WhatsApp link or code, a friend joins, answers the time, keeps private needs private, pitches,
// votes by list and swipe (In, Maybe, Pass), the organiser locks, It's on, the plan card and Square up.
// The web guest joining from the link is B19's (guest) pages; the booking tracker is B29's.
import { expect, test, type Page } from "@playwright/test";
import { fixtures, newPerson, signIn } from "../support";

test.describe.configure({ mode: "serial" });

test.describe("F-4 Group plan", () => {
  let organiser: Page;
  let friend: Page;
  let planUrl = "";
  let firstId = "";
  const t = () => fixtures();

  test("the organiser starts a plan from a place page with defaults, and it is pitched first", async ({ browser }) => {
    const place = t().places.find((p) => p.listing_status === "live" && p.status === "open" && p.category === "food" && p.age_limit === null)!;
    firstId = place.id;
    const ctx = await browser.newContext({ locale: "en-KE", timezoneId: "Africa/Nairobi" });
    organiser = await ctx.newPage();
    await signIn(organiser, { firstName: "Amani", next: `/places/${place.id}` });
    await expect(organiser.getByRole("heading", { level: 1, name: place.name })).toBeVisible();
    await organiser.getByRole("link", { name: "Start a plan with friends" }).click();
    await expect(organiser.getByRole("heading", { name: "New plan" })).toBeVisible();
    await expect(organiser.getByText(`Starting with ${place.name}`)).toBeVisible();
    // Defaults: an occasion and a day are already chosen; the time window is set.
    await expect(organiser.getByRole("group", { name: "Occasion" }).getByRole("button", { pressed: true })).toHaveCount(1);
    await expect(organiser.getByRole("group", { name: "Day" }).getByRole("button", { pressed: true })).toHaveCount(1);
    await organiser.getByRole("group", { name: "Day" }).getByRole("button", { name: "Tomorrow" }).click();
    await organiser.getByLabel("Name it (optional)").fill("Test dinner");
    // This flow is the full vote; a new plan is "Simply decide" unless this is picked.
    await organiser.getByText("More options").click();
    await organiser.getByRole("button", { name: "Vote together" }).click();
    await organiser.getByRole("button", { name: "Start the plan" }).click();
    await expect(organiser.getByRole("heading", { level: 1, name: "Test dinner" })).toBeVisible();
    planUrl = organiser.url().replace(/\?.*$/, "");
    await expect(organiser.getByText("Your plan is ready.")).toBeVisible();
    await expect(organiser.getByRole("listitem").filter({ hasText: place.name }).first()).toBeVisible();
  });

  test("the invite shares a WhatsApp link and a code to say out loud", async () => {
    const wa = organiser.getByRole("link", { name: /Share on WhatsApp/ });
    await expect(wa).toHaveAttribute("href", /^https:\/\/wa\.me\/\?text=.*%2Fp%2F/);
    await expect(organiser.getByLabel("Plan link")).toContainText("/p/");
    await expect(organiser.getByText(/Or say the code out loud/)).toBeVisible();
  });

  test("the organiser can change when voting closes", async () => {
    await organiser.getByRole("heading", { name: "Plan settings" }).click();
    await organiser.getByLabel("New deadline").selectOption("In 3 hours");
    await organiser.getByRole("button", { name: "Change", exact: true }).click();
    await expect(organiser.getByText("Voting deadline changed. The crew sees the new time.")).toBeVisible();
  });

  test("a friend joins with the code, answers the time, and sets private needs only they can see", async ({ browser }) => {
    const code = (await organiser.locator(".c-keycode").first().innerText()).trim();
    expect(code).toMatch(/^[A-Z]{6}$/);
    friend = await newPerson(browser, "Wanjiru", "/plans");
    await friend.getByLabel("Plan code").fill(code);
    await friend.getByRole("button", { name: "Join" }).click();
    await expect(friend.getByRole("heading", { level: 1, name: "Test dinner" })).toBeVisible();
    await friend.getByRole("button", { name: "Works for me" }).click();
    // Once answered it is one line, with "Change".
    await expect(friend.getByText("You said the time works")).toBeVisible();
    await expect(friend.getByRole("button", { name: /^Change your answer/ })).toBeVisible();

    await friend.getByRole("heading", { name: "Your private needs" }).click();

    await friend.getByLabel("Most I want to spend a head (KSh)").fill("4321");
    await friend.getByRole("group", { name: "Not tonight" }).getByRole("button", { name: "Seafood" }).click();
    await friend.getByRole("button", { name: "Save privately" }).click();
    await expect(friend.getByText("Saved. Only you can see it.")).toBeVisible();

    // The organiser sees that the friend answered, never what they said privately.
    await organiser.reload();
    await expect(organiser.getByText(/2 coming · 1 of 2 answered the time/)).toBeVisible();
    await expect(organiser.locator("body")).not.toContainText("4321");
    await expect(organiser.locator("body")).not.toContainText("4,321");
  });

  test("the friend pitches a second place and sees the pitch counter", async () => {
    const second = t().places.find((p) => p.listing_status === "live" && p.status === "open" && p.category === "food" && p.age_limit === null && p.id !== firstId && !p.name.includes("&"))!;
    await friend.reload();
    await expect(friend.getByText(/pitch(es)? left/)).toBeVisible();
    await friend.getByRole("button", { name: "Pitch a spot" }).click();
    const dialog = friend.getByRole("dialog", { name: "Pitch a spot" });
    await dialog.getByLabel("Search places").fill(second.name);
    await dialog.getByRole("button", { name: "Search" }).click();
    await dialog.getByRole("listitem").filter({ hasText: second.name }).first().getByRole("button", { name: "Pitch" }).click();
    await expect(dialog.getByText(/^Pitched/)).toBeVisible();
    await dialog.getByRole("button", { name: "Close" }).click();
    await expect(friend.getByText("Your pitch")).toBeVisible();
  });

  test("votes by list and by swipe: In, Maybe or Pass, no Love (founder decision #17)", async () => {
    // Friend: swipe through both.
    await friend.getByRole("tab", { name: "Swipe" }).click();
    await friend.getByRole("button", { name: /^In for / }).click();
    await friend.getByRole("button", { name: /^Maybe / }).click();
    await expect(friend.getByText("You've voted on every pitch.")).toBeVisible();
    // The list shows three votes and no Love; a changed vote is kept after a reload.
    await friend.getByRole("tab", { name: "List" }).click();
    const fr = friend.locator("li.c-pitch");
    await expect(fr.nth(0).getByRole("button", { name: /^Love / })).toHaveCount(0);
    await fr.nth(1).getByRole("radio", { name: "In" }).click();
    await friend.waitForLoadState("networkidle");
    await friend.reload();
    await expect(fr.nth(1).getByRole("radio", { name: "In" })).toHaveAttribute("aria-checked", "true");
    await expect(friend.getByText(/In a small plan, the totals can show how each person voted/)).toBeVisible();

    // A third person joins but doesn't vote, so the plan can't lock itself (everyone voted) and
    // the organiser's "Lock it now" is what decides (quorum: half the group voted on every place).
    const code = (await organiser.locator(".c-keycode").first().innerText()).trim();
    const third = await newPerson(organiser.context().browser()!, "Otieno", "/plans");
    await third.getByLabel("Plan code").fill(code);
    await third.getByRole("button", { name: "Join" }).click();
    await expect(third.getByRole("heading", { level: 1, name: "Test dinner" })).toBeVisible();

    // Organiser: In on both.
    await organiser.reload();
    const rows = organiser.locator("li.c-pitch");
    await expect(rows).toHaveCount(2);
    await rows.nth(0).getByRole("radio", { name: "In" }).click();
    await expect(rows.nth(0).getByRole("radio", { name: "In" })).toHaveAttribute("aria-checked", "true");
    await rows.nth(1).getByRole("radio", { name: "In" }).click();
    await expect(rows.nth(1).getByRole("radio", { name: "In" })).toHaveAttribute("aria-checked", "true");
    await expect(organiser.getByRole("button", { name: /Can't make it/ })).toBeVisible();
  });

  test("the organiser locks: Deciding, then It's on with the reason, the plan card and Square up", async () => {
    // Two of three voted on every place: quorum, but not everyone, so the organiser locks it.
    await organiser.reload();
    await organiser.getByRole("button", { name: "Lock it now" }).click();
    await expect(organiser.getByText("Deciding…")).toBeVisible();
    const itsOn = organiser.getByRole("region", { name: /./ }).filter({ has: organiser.locator("#itson-h") });
    await expect(itsOn).toBeVisible({ timeout: 20_000 });
    await expect(itsOn.getByText("It's on", { exact: true })).toBeVisible();
    await expect(organiser.getByRole("heading", { name: "The plan for the night" })).toBeVisible();
    await expect(organiser.getByText(/Amani|Wanjiru/).first()).toBeVisible();

    await organiser.getByRole("link", { name: "Square up" }).click();
    await expect(organiser.getByRole("heading", { level: 1, name: "Square up" })).toBeVisible();
    await organiser.getByLabel("Bill total (KSh)").fill("3000");
    // The night's Square up works the shares out as you type; no tip is set until you pick one.
    await organiser.getByRole("group", { name: "Tip" }).getByRole("button", { name: "10%" }).click();
    const shares = organiser.getByTestId("split-lines");
    await expect(shares.getByText("KSh 1,100")).toHaveCount(3);
    await expect(shares.getByText(/^Total KSh 3,300, including a KSh 300 tip\./)).toBeVisible();

    // The friend sees the same decision.
    await friend.goto(planUrl);
    await expect(friend.locator("#itson-h")).toBeVisible();
  });
});
