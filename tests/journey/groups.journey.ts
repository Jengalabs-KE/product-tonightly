/**
 * The whole journey for made-up groups of 1, 3 and 12, each by "Simply decide" and by full vote:
 * open the app, pick or ask for a place, make a plan, share the link, friends join in a browser,
 * vote, lock, "It's on", book by the self-booking message, go, split the bill.
 *
 * "known fault Fn" comments mark where a step goes round a product fault. Each fault has its own
 * failing case in faults.journey.ts.
 */
import { bookingRow, goingCount, lockedNotices, makeItTonight, planStatus } from "./support/db";
import { FULL_TIE, PLACES, type PlaceKey } from "./support/env";
import { expect, test, type Person } from "./support/people";
import {
  guestAnswers, guestPicks, guestVotes, joinByCode, lockNow, memberVote, openLink, pickAndSignUp, pitch,
  startPlan, startSimplePlan, ready, type Choice, type Plan,
} from "./support/steps";

type Votes = Partial<Record<PlaceKey, Choice>>;

interface Friend {
  name: string;
  /** Full vote: what they tap. "Simply decide": their one pick. */
  votes: Votes;
  pick: PlaceKey;
  /** Drops out before the lock: a member leaves the plan, a guest says they can't make it. */
  leaves?: boolean;
}

interface Group {
  size: 1 | 3 | 12;
  mode: "open" | "simple";
  via: "ask" | "search";
  organiser: { votes: Votes; pick: PlaceKey };
  members: Friend[];
  guests: Friend[];
  /** Someone who opens the link only after it is locked. */
  late?: string;
  tie?: boolean;
}

const all = (a: Choice, b: Choice, c: Choice): Votes => ({ acacia: a, baobab: b, corner: c });
const friend = (name: string, votes: Votes, pick: PlaceKey, leaves = false): Friend => ({ name, votes, pick, leaves });

const solo = { organiser: { votes: all("In", "Maybe", "Pass"), pick: "acacia" as PlaceKey }, members: [], guests: [] };

/** Three friends who split evenly: a tie. */
const tied = {
  organiser: { votes: all("In", "In", "Pass"), pick: "acacia" as PlaceKey },
  members: [friend("Otieno", all("In", "In", "Pass"), "baobab")],
  guests: [friend("Akinyi", all("In", "In", "Pass"), "corner")],
  tie: true,
};

const yes: Votes = { acacia: "In" };
/** Twelve through the door: one member leaves, one guest can't, one guest turns up after the lock. */
const crowdOfTwelve = {
  organiser: { votes: all("In", "Maybe", "Pass"), pick: "acacia" as PlaceKey },
  members: [
    friend("Otieno", { acacia: "In", baobab: "In" }, "acacia"),
    friend("Mutua", { baobab: "In", corner: "In" }, "baobab", true),
  ],
  guests: [
    friend("Akinyi", yes, "acacia"),
    friend("Baraka", yes, "acacia"),
    friend("Chebet", yes, "acacia"),
    friend("Dalia", yes, "acacia"),
    friend("Ephraim", yes, "acacia"),
    friend("Faith", { acacia: "In", baobab: "Maybe" }, "baobab"),
    friend("Gitau", { acacia: "Maybe", baobab: "In" }, "corner"),
    friend("Halima", { corner: "In" }, "acacia", true),
  ],
  late: "Imani",
};

const GROUPS: Group[] = [
  { size: 1, mode: "open", via: "ask", ...solo },
  { size: 1, mode: "simple", via: "search", ...solo },
  { size: 3, mode: "open", via: "search", ...tied },
  { size: 3, mode: "simple", via: "ask", ...tied },
  { size: 12, mode: "open", via: "ask", ...crowdOfTwelve },
  { size: 12, mode: "simple", via: "search", ...crowdOfTwelve },
];

const MPESA = "+254000123456";
const PER_HEAD = 1000;
const ksh = (n: number) => `KSh ${new Intl.NumberFormat("en-GB").format(n)}`;

for (const group of GROUPS) {
  const style = group.mode === "open" ? "full vote" : "Simply decide";
  test(`a group of ${group.size}, ${style}, goes from asking to the split bill`, async ({ crowd }) => {
    const title = `Journey night ${group.size} ${group.mode}`;
    const organiser = await crowd.account("Wanjiru");
    const members: (Person & Friend)[] = [];
    const guests: (Person & Friend)[] = [];
    let plan!: Plan;

    await test.step(`open the app, ${group.via === "ask" ? "ask for" : "pick"} a place and make the plan`, async () => {
      await pickAndSignUp(organiser, group.via, "acacia");
      if (group.mode === "open") {
        plan = await startPlan(organiser.page, title);
        await pitch(organiser.page, "baobab");
        await pitch(organiser.page, "corner");
      } else {
        plan = await startSimplePlan(organiser, title, ["acacia", "baobab", "corner"]);
      }
    });

    await test.step("friends join from the shared link or code", async () => {
      for (const f of group.members) {
        const person = Object.assign(await crowd.account(f.name), f);
        await joinByCode(person, plan, title);
        members.push(person);
      }
      for (const f of group.guests) guests.push(Object.assign(await crowd.guest(f.name), f));
      await Promise.all(guests.map((g) => openLink(g, plan)));
    });

    await test.step("everyone has their say", async () => {
      const voters = [{ page: organiser.page, ...group.organiser }, ...members];
      for (const person of voters) {
        const votes: Votes = group.mode === "open" ? person.votes : { [person.pick]: "In" };
        await person.page.goto(`/plans/${plan.id}`);
        for (const [place, choice] of Object.entries(votes) as [PlaceKey, Choice][]) await memberVote(person.page, place, choice);
      }
      await Promise.all(guests.map((g) => (group.mode === "open" ? guestVotes(g, g.votes) : guestPicks(g, g.pick))));
    });

    await test.step("someone leaves before the decision", async () => {
      for (const m of members.filter((p) => p.leaves)) {
        await m.page.goto(`/plans/${plan.id}`);
        await m.page.getByRole("button", { name: "Leave this plan" }).click();
        await m.page.getByRole("dialog", { name: "Leave this plan?" }).getByRole("button", { name: "Leave", exact: true }).click();
        await expect(m.page).toHaveURL(/\/plans$/);
      }
      for (const g of guests.filter((p) => p.leaves)) await guestAnswers(g, "out");
    });

    const stayingMembers = () => members.filter((p) => !p.leaves);
    const stayingGuests = () => guests.filter((p) => !p.leaves);
    let going = 1 + stayingMembers().length + stayingGuests().length;

    await test.step("the count the guests see is right", async () => {
      expect(goingCount(plan.id)).toEqual({ accounts: 1 + stayingMembers().length, guests: stayingGuests().length });
      for (const g of stayingGuests().slice(0, 2)) {
        await g.page.reload();
        await expect(g.page.getByText(`${going} in so far`).first()).toBeVisible();
        await ready(g.page);
      }
    });

    let venue!: PlaceKey;
    await test.step("the plan is decided and it's on for everyone", async () => {
      await lockNow(organiser.page, plan.id);
      expect(planStatus(plan.id)).toBe("locked");
      const winner = await organiser.page.locator("#itson-h").innerText();
      venue = (Object.keys(PLACES) as PlaceKey[]).find((k) => winner.includes(PLACES[k].name))!;
      const decided = organiser.page.locator(".plw-itson");
      if (!group.tie) expect(venue).toBe("acacia");
      else if (group.mode === "simple") {
        expect(venue).toBe("acacia");
        await expect(decided).toContainText("A tie, 1 each. Wanjiru's pick, Journey Acacia, stands.");
      } else {
        expect(["acacia", "baobab"]).toContain(venue);
        await expect(decided).toContainText(FULL_TIE);
      }
      for (const m of stayingMembers()) {
        await m.page.goto(`/plans/${plan.id}`);
        await expect(m.page.locator(".plw-itson-kicker")).toHaveText("It's on");
      }
      await Promise.all(stayingGuests().map(async (g) => {
        await g.page.reload();
        await expect(g.page.getByTestId("its-on")).toContainText("It's on.");
        await expect(g.page.getByTestId("its-on").locator("..")).toContainText(PLACES[venue].name);
      }));
      expect(lockedNotices(plan.id), "an \"it's on\" notice for each member who is in").toBe(stayingMembers().length);
    });

    if (group.late) {
      await test.step("a late joiner still gets in", async () => {
        const late = Object.assign(await crowd.guest(group.late!), friend(group.late!, {}, "acacia"));
        await openLink(late, plan);
        await expect(late.page.getByTestId("its-on")).toContainText("It's on.");
        await guestAnswers(late, "in");
        await late.page.getByLabel("Add your name?").fill(late.name);
        await late.page.getByRole("button", { name: "Save name" }).click();
        await expect(late.page.getByLabel("Add your name?")).toBeHidden();
        guests.push(late);
        going += 1;
        expect(goingCount(plan.id).guests).toBe(stayingGuests().length);
      });
    }
    // The size of the group, less the two who dropped out of the twelve.
    expect(going).toBe(group.size === 12 ? 10 : group.size);

    await test.step("book by the self-booking message", async () => {
      const { page, context } = organiser;
      await page.goto(`/plans/${plan.id}`);
      const whatsapp = context.waitForEvent("page");
      await page.getByRole("link", { name: "Message on WhatsApp" }).click();
      const popup = await whatsapp;
      await popup.waitForURL(/wa\.me/);
      expect(popup.url()).toContain("wa.me/25400091000");
      // Before typing over it: the message and the form count the account holders who are in. Browser
      // guests are left out today (known fault F3). When they are counted too, this becomes `going`.
      const { accounts } = goingCount(plan.id);
      expect(decodeURIComponent(popup.url())).toContain(`could we book a table for ${accounts},`);
      await popup.close();
      await page.getByRole("link", { name: "Booked it? Save it here" }).click();
      await expect(page).toHaveURL(new RegExp(`/plans/${plan.id}/booking$`));
      await expect(page.getByLabel("How many")).toHaveValue(String(accounts));
      // known fault F3: the head count leaves out browser guests, so the organiser types it.
      await page.getByLabel("How many").fill(String(going));
      // known fault F4: this records the booking but opens no message.
      await page.getByRole("button", { name: "Message the venue" }).click();
      await page.getByRole("button", { name: "Yes", exact: true }).click();
      await expect(page.getByText("Confirmed by you").first()).toBeVisible();
      expect(bookingRow(plan.id)).toBe(`confirmed,${going}`);
    });

    await test.step("go", async () => {
      makeItTonight(plan.id);
      await organiser.page.goto(`/night/${plan.id}`);
      await organiser.page.getByRole("button", { name: "We're here" }).click();
      await expect(organiser.page.getByText("You're here.")).toBeVisible();
      expect(planStatus(plan.id)).toBe("happened");
      if (stayingGuests().length) {
        const g = stayingGuests()[0]!;
        await g.page.reload();
        await expect(g.page.getByTestId("its-on")).toContainText("That was the night.");
      }
    });

    await test.step("split the bill", async () => {
      const { page } = organiser;
      const share = ksh(PER_HEAD);
      await page.goto(`/night/${plan.id}/square-up`);
      await page.getByLabel("Bill total (KSh)").fill(String(PER_HEAD * going));
      await page.getByLabel("Your M-Pesa number").fill(MPESA);
      await page.getByLabel("Post this number in the plan chat").click();
      await expect(page.getByRole("heading", { name: `Who's in the split · ${going}` })).toBeVisible();
      await page.getByRole("button", { name: "Share the split" }).click();
      await page.getByRole("button", { name: "Share in the plan chat" }).click();
      const collector = page.getByTestId("square-up-collector");
      await expect(collector.locator("[data-testid^='share-']:not([data-testid='share-actions'])")).toHaveCount(going);
      await expect(collector.getByTestId("collector-head")).toContainText(`Bill ${ksh(PER_HEAD * going)}`);

      const payers: Person[] = [];
      await Promise.all(guests.filter((g) => !g.leaves).map(async (g) => {
        await g.page.goto(plan.link);
        await expect(g.page.getByTestId("my-part")).toHaveText(`Your part is ${share}.`);
      }));
      const guest = stayingGuests()[0];
      if (guest) {
        const panel = guest.page.getByTestId("guest-square-up");
        await panel.getByRole("button", { name: `I've paid ${share}` }).click();
        await panel.getByRole("button", { name: "Yes, I've sent it" }).click();
        await expect(guest.page.getByTestId("my-part")).toContainText(`You said you paid ${share}`);
        payers.push(guest);
      }
      const member = stayingMembers()[0];
      if (member) {
        await member.page.goto(`/night/${plan.id}/square-up`);
        const box = member.page.getByTestId("pay-box");
        await box.getByRole("button", { name: `I've paid ${share}` }).click();
        await box.getByRole("button", { name: "Yes, I've sent it" }).click();
        await expect(box.getByRole("button", { name: `I've paid ${share}` })).toBeHidden();
        payers.push(member);
      }
      await page.reload();
      for (const payer of payers) {
        await collector.getByRole("button", { name: `${payer.name}, ${share}: check this payment` }).click();
        await collector.getByRole("button", { name: `Got ${share}` }).click();
        await expect(collector.getByRole("button", { name: `${payer.name}, ${share}: check this payment` })).toBeHidden();
      }
      await expect(collector.getByTestId("collector-head")).toContainText(
        going - 1 - payers.length > 0 ? ksh(PER_HEAD * (going - 1 - payers.length)) : "All squared up",
      );
    });

    expect(crowd.external.filter((u) => !u.startsWith("https://wa.me/")), "nothing asked for anything outside this machine").toEqual([]);
  });
}
