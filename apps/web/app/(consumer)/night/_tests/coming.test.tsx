// "Who's coming" on the night page: the server's one count, browser guests included (journey fault F3),
// and the Square up still lists each guest once.
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { PlanComing } from "@tonightly/contracts";
import { buildCard, phaseOf, whoLine, type NightCard, type Plan } from "../_night/card";
import { NightView } from "../_night/NightView";
import { SetupView } from "../_night/SquareUpView";
import { loadNight } from "../_night/load";
import { ME, PLAN, START, WANJIRU, makeWorld } from "./world";

const text = (s: string) => s.replace(/<[^>]+>/g, " ").replace(/&#x27;/g, "'").replace(/\s+/g, " ");
const coming = (guests: string[], over: Partial<PlanComing> = {}): PlanComing => ({
  count: 1 + guests.length, maybe: 0, setByHand: false, names: [{ firstName: "Amani", guest: false }, ...guests.map((firstName) => ({ firstName, guest: true }))], ...over,
});
async function card(c?: PlanComing, ids = [ME]): Promise<NightCard> {
  const { plan } = await makeWorld({ members: ids }).api(ME).call("getPlan", { params: { planId: PLAN } });
  return buildCard({ plan: { ...plan, coming: c } as Plan, winner: null, place: null, myId: ME });
}

describe("who's coming on the night", () => {
  it("says 3 with 1 account holder and 2 browser guests, and names the guests", async () => {
    const c = await card(coming(["Akinyi", "Baraka"]));
    expect(whoLine(c)).toBe("3 going, with Akinyi and Baraka");
    const html = renderToStaticMarkup(<NightView card={c} now={START} phase={phaseOf(c, START)} travelMin={null} onTravel={() => undefined} marks={null} marksError={null} onRetryMarks={() => undefined}
      onHere={() => undefined} hereBusy={false} onHomeSafe={() => undefined} homeSafeBusy={false} tapError={null} savedNote={null} />);
    expect(text(html).split("Who's coming")[1]).toContain("3 going, with Akinyi and Baraka");
  });
  it("keeps a long guest list short, a maybe apart, and the head count set by hand", async () => {
    expect(whoLine(await card(coming(["Akinyi"], { maybe: 2 })))).toBe("2 going, with Akinyi · 2 maybe");
    expect(whoLine(await card(coming(["Akinyi", "Baraka", "Chebet", "Dalila"])))).toBe("5 going, with Akinyi, Baraka and 2 more guests");
    expect(whoLine(await card(coming([], { count: 8, setByHand: true })))).toBe("8 going");
  });
  it("counts the members when an older API or a saved card has no count", async () => {
    const c = await card(undefined, [ME, WANJIRU]);
    expect(whoLine(c)).toBe("2 going");
    expect(whoLine({ people: c.people })).toBe("2 going");
  });
  it("puts each guest in the bill split once", async () => {
    const c = await card(coming(["Akinyi", "Baraka"]));
    expect(c.people.map((p) => p.id)).toEqual([ME]);
    const html = renderToStaticMarkup(<SetupView card={c} guests={[{ id: "g1", name: "Akinyi", state: "in" }, { id: "g2", name: "Baraka", state: "in" }]} busy={false} error={null} onShare={() => undefined} />);
    expect(text(html)).toContain("Who's in the split · 3");
    expect(html.match(/Akinyi \(guest\)/g)!.length).toBe(1);
  });
  it("tells a member who is missing from their split and who can add them, and says nothing to the organiser", async () => {
    const said = "Akinyi and Baraka joined by the link and aren't in this split. Only Amani can add guests: ask them to share the split.";
    const setup = async (myId: string) => {
      const { plan } = await makeWorld({ members: [ME, WANJIRU] }).api(myId).call("getPlan", { params: { planId: PLAN } });
      const c = buildCard({ plan: { ...plan, coming: coming(["Akinyi", "Baraka"], { count: 4 }) } as Plan, winner: null, place: null, myId });
      return text(renderToStaticMarkup(<SetupView card={c} busy={false} error={null} onShare={() => undefined} />));
    };
    expect(await setup(WANJIRU)).toContain(said);
    expect(await setup(ME)).not.toContain("joined by the link");
  });
  it("the loader keeps the count", async () => {
    const r = await loadNight(makeWorld({ members: [ME, WANJIRU] }).api(ME), PLAN, ME);
    expect(r.kind === "ready" && r.card.coming).toEqual({ count: 2, maybe: 0, guests: [] });
  });
});
