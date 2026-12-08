// Getting home safe (T42) on the web night page: "Going home" ride links. Made-up people and places.
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { phaseOf, type NightCard } from "../_night/card";
import { rideLinks, shareTripMessage } from "../_night/links";
import { loadNight } from "../_night/load";
import { NightView, type NightViewProps } from "../_night/NightView";
import { END, ME, PLAN, START, makeWorld } from "./world";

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
