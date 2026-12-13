// Getting home safe (T42) on the web night page: "Going home" ride links. Made-up people and places.
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { phaseOf, type NightCard } from "../_night/card";
import { rideLinks, shareTripMessage } from "../_night/links";
import { askCrewHomeSafe, askNote, askOffer, loadMarks, loadNight } from "../_night/load";
import { NightView, type NightViewProps } from "../_night/NightView";
import { ACHIENG, END, ME, OTIENO, PLAN, START, WANJIRU, makeWorld } from "./world";

const html = (el: React.ReactElement) => renderToStaticMarkup(el);
const text = (s: string) => s.replace(/<[^>]+>/g, " ").replace(/&#x27;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, "&").replace(/\s+/g, " ");

async function card(o: Parameters<typeof makeWorld>[0] = {}): Promise<NightCard> {
  const r = await loadNight(makeWorld(o).api(ME), PLAN, ME);
  if (r.kind !== "ready") throw new Error(`expected a card, got ${r.kind}`);
  return r.card;
}

function props(c: NightCard, now: number, over: Partial<NightViewProps> = {}): NightViewProps {
  return {
    card: c, now, phase: phaseOf(c, now), travelMin: null, onTravel: () => undefined, marks: null, marksError: null, onRetryMarks: () => undefined,
    onHere: () => undefined, hereBusy: false, onHomeSafe: () => undefined, homeSafeBusy: false, tapError: null, savedNote: null, ...over,
  };
}

/** The "Going home" block of the page, or "" when it is not drawn. */
function goingHome(out: string): string {
  const i = out.indexOf('data-testid="going-home"');
  if (i < 0) return "";
  return out.slice(i, out.indexOf("</section>", i));
}

describe("share my trip: the venue being left, never an address or a location", () => {
  it("names the venue and says they'll message when home; reads right without one", () => {
    expect(shareTripMessage("Saffron Yard", "Amani")).toBe("Amani here: I'm leaving Saffron Yard now and heading home. I'll message you when I'm home. Sent from Plansy.");
    expect(shareTripMessage(null, null)).toBe("I'm leaving now and heading home. I'll message you when I'm home. Sent from Plansy.");
  });

  it("the page shows the trip text with WhatsApp and SMS, and no address, pin or map link in it", async () => {
    const c = await card();
    const out = html(<NightView {...props(c, START + 3600_000)} />);
    const i = out.indexOf('data-testid="share-trip"');
    expect(i).toBeGreaterThan(0);
    const block = out.slice(i, out.indexOf("</section>", i));
    const t = text(block);
    expect(t).toContain("I'm leaving Saffron Yard now and heading home");
    expect(t).toContain("For live location, use the ride app's own \"share trip\" or WhatsApp");
    expect(block).toContain("https://wa.me/?text=");
    expect(block).toContain("sms:?body=");
    const sent = decodeURIComponent(block.match(/https:\/\/wa\.me\/\?text=([^"]+)/)![1]!.replace(/&amp;/g, "&"));
    expect(sent).toContain("Saffron Yard");
    for (const leak of ["Riverside", "Westlands", "-1.2641", "36.8029", "maps", "http"]) expect(sent).not.toContain(leak);
  });
});

describe("Home safe? asks the crew", () => {
  const onAt = START + 3600_000;
  async function night(now: number, as = ME) {
    const world = makeWorld({ now: () => now });
    const r = await loadNight(world.api(as), PLAN, as);
    if (r.kind !== "ready") throw new Error(r.kind);
    const m = await loadMarks(world.api(as), PLAN);
    if (m.kind !== "ok") throw new Error(m.kind);
    return { world, card: r.card, marks: m.view };
  }
  const page = (c: NightCard, now: number, marks: NightViewProps["marks"], over: Partial<NightViewProps> = {}) =>
    html(<NightView {...props(c, now, { marks, onAskCrew: () => undefined, ...over })} />);

  it("is offered once the night is on, to someone who is in, while a friend isn't home yet", async () => {
    const { card: c, marks } = await night(onAt);
    const out = page(c, onAt, marks);
    expect(out).toContain('data-testid="ask-crew"');
    expect(text(out)).toContain("Ask the crew: home safe?");
    expect(text(out)).toContain("Plansy doesn't check on anyone by itself");
  });

  it("is not offered before the night starts, from the saved copy, or to someone who is only a maybe", async () => {
    const before = await night(START - 30 * 60_000);
    expect(page(before.card, START - 30 * 60_000, before.marks)).not.toContain("ask-crew");
    const on = await night(onAt);
    expect(page(on.card, onAt, on.marks, { savedNote: "Saved 2 min ago" })).not.toContain("ask-crew");
    const maybe = await night(onAt, ACHIENG);
    expect(page(maybe.card, onAt, maybe.marks)).not.toContain("ask-crew");
  });

  it("when everyone else still in is home, the ask is not offered", async () => {
    const { world, card: c } = await night(onAt);
    await world.api(WANJIRU).call("nightHomeSafe", { params: { planId: PLAN } });
    await world.api(OTIENO).call("nightHomeSafe", { params: { planId: PLAN } });
    const m = await loadMarks(world.api(ME), PLAN);
    if (m.kind !== "ok") throw new Error(m.kind);
    expect(page(c, onAt, m.view)).not.toContain("ask-crew");
    expect(askOffer(c.people, m.view, onAt)).toEqual({ kind: "hidden" });
  });

  it("an ask reaches only friends still in and not home; a second one inside 30 minutes sends nothing and says when", async () => {
    const { world, card: c } = await night(onAt);
    await world.api(OTIENO).call("nightHomeSafe", { params: { planId: PLAN } });
    const first = await askCrewHomeSafe(world.api(ME), PLAN, c.tz);
    expect(first).toMatchObject({ ok: true, sent: true });
    expect(world.notified).toEqual([WANJIRU]); // not the asker, not Otieno (home), not Achieng (maybe)
    if (!first.ok) throw new Error();
    expect(first.note).toBe("Sent to 1 friend with the Plansy app. It reaches them only if their Plansy notifications are on. Guests without the app aren't asked: message them yourself.");
    const again = await askCrewHomeSafe(world.api(WANJIRU), PLAN, c.tz);
    expect(again).toMatchObject({ ok: true, sent: false });
    if (!again.ok) throw new Error();
    expect(again.note).toBe("Your crew was asked at 8pm. Nothing more was sent. You can ask again at 8:30pm.");
    expect(world.notified).toEqual([WANJIRU]);
    // The page shows the wait instead of the button.
    const out = page(c, onAt + 5 * 60_000, first.view);
    expect(out).not.toContain('data-testid="ask-crew"');
    expect(text(out)).toContain("Your crew was asked at 8pm. You can ask again at 8:30pm.");
  });

  it("a guest who is in is not counted, not asked and not told 'they get a notification'", async () => {
    const world = makeWorld({ now: () => onAt, guests: [OTIENO] });
    const r = await loadNight(world.api(ME), PLAN, ME);
    if (r.kind !== "ready") throw new Error(r.kind);
    const m = await loadMarks(world.api(ME), PLAN);
    if (m.kind !== "ok") throw new Error(m.kind);
    expect(askOffer(r.card.people, m.view, onAt)).toEqual({ kind: "ready", notHome: 1, guests: 1 });
    const out = text(page(r.card, onAt, m.view));
    expect(out).toContain("notification to the friend with the app still in");
    expect(out).toContain("Guests without the app aren't asked: message them yourself.");
    expect(out).not.toMatch(/they get a notification/i);
    const sent = await askCrewHomeSafe(world.api(ME), PLAN, r.card.tz);
    if (!sent.ok) throw new Error();
    expect(world.notified).toEqual([WANJIRU]);
    expect(sent.note).toMatch(/^Sent to 1 friend with the Plansy app\./);
    expect(sent.note).not.toMatch(/they get a notification/i);
  });

  it("when the only others still in are guests, nothing is offered to send and the page says to message them", async () => {
    const world = makeWorld({ now: () => onAt, guests: [WANJIRU, OTIENO] });
    const r = await loadNight(world.api(ME), PLAN, ME);
    if (r.kind !== "ready") throw new Error(r.kind);
    const m = await loadMarks(world.api(ME), PLAN);
    if (m.kind !== "ok") throw new Error(m.kind);
    expect(askOffer(r.card.people, m.view, onAt)).toEqual({ kind: "guests", guests: 2 });
    const out = page(r.card, onAt, m.view);
    expect(out).not.toContain('data-testid="ask-crew"');
    expect(out).toContain('data-testid="ask-guests"');
    expect(text(out)).toContain("Guests without the app aren't asked: message them yourself.");
    const sent = await askCrewHomeSafe(world.api(ME), PLAN, r.card.tz);
    expect(sent).toMatchObject({ ok: true, sent: false });
    expect(world.notified).toEqual([]);
  });

  it("the server's refusal before the night starts is shown in words", async () => {
    const { world, card: c } = await night(START - 10 * 60_000);
    const r = await askCrewHomeSafe(world.api(ME), PLAN, c.tz);
    expect(r).toEqual({ ok: false, message: "You can ask once the night has started." });
    expect(world.notified).toEqual([]);
  });

  it("nobody left to ask is said plainly", () => {
    const view = { planId: PLAN, here: [], homeSafe: [], went: { yes: 0, no: 0 }, me: { hereAt: null, homeSafeAt: null, went: null }, ask: null };
    expect(askNote({ outcome: "nobody_to_ask", asked: 0, night: view }, "Africa/Nairobi")).toBe("Nobody with the Plansy app is left to ask. Guests without the app aren't asked: message them yourself.");
  });
});

describe("going home: Bolt, Uber and Little, with no venue as the drop-off", () => {
  it("the web's home links are the phone's: three apps, no drop-off, no made-up parameter", () => {
    const v = { name: "Saffron Yard", address: "12 Riverside Lane, Westlands", lat: -1.2641, lng: 36.8029 };
    const home = rideLinks(v, { home: true });
    expect(home.map((r) => r.key)).toEqual(["uber", "bolt", "little"]);
    expect(home.map((r) => r.url)).toEqual(["https://m.uber.com/ul/?action=setPickup&pickup=my_location", "https://bolt.eu/", "https://little.africa/"]);
    expect(home.every((r) => !r.fillsDropOff)).toBe(true);
  });

  it("shows the three ride apps once the night is on, none of them carrying the venue", async () => {
    const c = await card();
    const out = html(<NightView {...props(c, START + 3600_000)} />);
    const block = goingHome(out);
    expect(block).not.toBe("");
    const t = text(block);
    for (const app of ["Open Uber", "Open Bolt", "Open Little"]) expect(t).toContain(app);
    expect(block).toContain('href="https://m.uber.com/ul/?action=setPickup&amp;pickup=my_location"');
    expect(block).toContain('href="https://bolt.eu/"');
    expect(block).toContain('href="https://little.africa/"');
    expect(block).not.toContain("dropoff");
    expect(block).not.toContain("-1.2641");
    expect(block).not.toContain("Riverside");
    expect(text(out)).toContain("Going home");
  });

  it("is still there just after the night ends", async () => {
    const c = await card();
    expect(goingHome(html(<NightView {...props(c, END + 3600_000)} />))).not.toBe("");
  });

  it("is not shown before the night starts, the morning after, or when the plan is called off", async () => {
    const c = await card();
    expect(goingHome(html(<NightView {...props(c, START - 3600_000)} />))).toBe("");
    expect(goingHome(html(<NightView {...props(c, END + 12 * 3600_000)} />))).toBe("");
    const off = await card({ status: "cancelled" });
    expect(goingHome(html(<NightView {...props(off, START + 3600_000)} />))).toBe("");
  });
});
