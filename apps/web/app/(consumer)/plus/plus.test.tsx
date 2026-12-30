// pb2b free and paid limits on the web. Saved markup per screen (the web layout takes light and dark
// from CSS, so one markup per screen), the decided variants with no Example tag, the journeys ending at
// "Payment is not open yet", never a guessed number, and no payment call.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { TIERS, type MyPlan, type TierSettings } from "@tonightly/contracts";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }), usePathname: () => "/" }));
vi.mock("@/src/consumer/session/SessionProvider", () => ({
  useSession: () => ({ state: { status: "signed-in", me: { kind: "member" } }, api: { call: vi.fn() } }),
  errorText: () => "Something went wrong.",
}));

const { MePlanView, PlanRow, PlusCompareView, PlusNotOpenView, PlusUpgradeView, TillyLimitPanel, asksToday, plusHref } = await import("@/src/consumer/plus/Plus");

const DECIDED: TierSettings = { ...TIERS, decided: true };
const PLAN: MyPlan = { tier: "free", asksUsedToday: 8, asksPerDay: 20, remindPerPlan: 15, resetsAt: "2027-02-05T21:00:00.000Z", notifyWhenOpenAt: null };
const html = (el: React.ReactElement) => renderToStaticMarkup(el);
const tagged = (h: string) => h.includes(">Example<");

const SCREENS: Array<[string, () => React.ReactElement, boolean]> = [
  ["tilly-limit-visitor", () => <TillyLimitPanel />, false],
  ["tilly-limit-member", () => <TillyLimitPanel member perDay={20} />, true],
  ["plus-compare", () => <PlusCompareView />, true],
  ["plus-upgrade-monthly", () => <PlusUpgradeView />, true],
  ["plus-upgrade-yearly", () => <PlusUpgradeView initial="year" />, true],
  ["plus-not-open", () => <PlusNotOpenView />, false],
  ["me-plan-row", () => <PlanRow />, false],
  ["me-plus", () => <MePlanView plan={PLAN} />, true],
  ["plus-compare-decided", () => <PlusCompareView t={DECIDED} />, false],
  ["me-plus-decided", () => <MePlanView plan={PLAN} t={DECIDED} />, false],
];

describe("each B2 screen on the web", () => {
  for (const [name, el, tag] of SCREENS) {
    it(`${name}: saved markup, Example tag ${tag ? "shown" : "absent"}`, async () => {
      const h = html(el());
      await expect(h).toMatchFileSnapshot(`./__snapshots__/${name}.html`);
      expect(tagged(h)).toBe(tag);
    });
  }
});

describe("the journeys", () => {
  it("compare → upgrade → not open, and the limit offers the comparison", () => {
    expect(html(<PlusCompareView />)).toContain(`href="${plusHref.upgrade}"`);
    expect(html(<PlusUpgradeView />)).toContain(`href="${plusHref.notOpen}"`);
    expect(html(<TillyLimitPanel member perDay={20} t={{ ...TIERS, plusOnSale: true }} />)).toContain(`href="${plusHref.compare}"`);
    // U64: not offered while it is not on sale. U65: no renewal term.
    expect(html(<TillyLimitPanel member perDay={20} />)).not.toContain("with Plus");
    expect(html(<PlusUpgradeView />)).not.toMatch(/renew/i);
    // A visitor: no Plus offer and no number, a sign-up instead.
    expect(html(<TillyLimitPanel />)).not.toContain(`href="${plusHref.compare}"`);
    expect(html(<TillyLimitPanel />)).toContain("Create a free account for more asks");
    expect(html(<PlanRow />)).toContain(`href="${plusHref.plan}"`);
    expect(html(<MePlanView plan={PLAN} />)).toContain(`href="${plusHref.compare}"`);
  });

  it("the plan page says their interest is noted, with no message promised (U63)", () => {
    expect(html(<MePlanView plan={{ ...PLAN, notifyWhenOpenAt: "2027-02-05T10:00:00.000Z" }} />)).toContain("noted your interest");
  });
});

describe("never a guessed number", () => {
  it("shows a dash when the count did not load", () => {
    expect(asksToday(null)).toBe("–");
    expect(asksToday({ ...PLAN, asksUsedToday: null })).toBe("–");
    expect(html(<MePlanView plan={null} failed />)).toContain(">–<");
    expect(asksToday(PLAN)).toBe("8 of 20");
  });
});

describe("one settings file", () => {
  it("a changed figure shows on the screens; undecided rows stay hidden", () => {
    const t: TierSettings = { ...TIERS, free: { asksPerDay: 7, remindPerPlan: 9 }, plus: { ...TIERS.plus, priceMonthKes: 350 } };
    const h = html(<PlusCompareView t={t} />);
    expect(h).toContain("KES 350");
    expect(h).toMatch(/Tilly asks a day<\/th><td[^>]*>7</);
    expect(html(<TillyLimitPanel t={t} member perDay={7} />)).toContain("You&#x27;ve used today&#x27;s 7 asks");
    expect(html(<PlusCompareView />)).not.toContain("Promoted cards");
    expect(html(<PlusUpgradeView />)).toContain("Save KES 1,088 a year");
  });
});

describe("no payment", () => {
  it("the feature has no payment call and asks for no phone number", () => {
    for (const f of ["Plus.tsx", "PlanRow.tsx"]) {
      const src = readFileSync(join(__dirname, "../../../src/consumer/plus", f), "utf8");
      expect(src, f).not.toMatch(/mpesa|stkpush|payment_intent|createPayment|checkout|TextField|type="tel"/i);
    }
  });
});
