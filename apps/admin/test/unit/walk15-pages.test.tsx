/**
 * The staff console's small findings of pwalk15 (N1 to N36): what each page now says and offers.
 * Made-up rows; the data layer is a stand-in.
 */
import * as React from "react";
import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { adminActions } from "../../src/contract/admin.ts";

(globalThis as { React?: unknown }).React = React;

type Row = Record<string, unknown>;
const h = vi.hoisted(() => ({
  roles: ["ops"] as string[],
  data: {} as Record<string, unknown>,
  names: {} as Record<string, string>,
  advisories: {} as Record<string, unknown>,
  week: null as unknown,
  /** When set, the next list that starts from an array starts from this one instead (unsaved ticks). */
  ticked: null as unknown[] | null,
  /** When set, a choice that starts empty starts at this one instead. */
  picked: null as string | null,
  forms: [] as Record<string, unknown>[],
}));

vi.mock("react", async (original) => {
  const real = await original<typeof React>();
  return {
    ...real,
    useState: (init: unknown) => {
      if (h.ticked && Array.isArray(init)) return [h.ticked, () => {}];
      if (h.picked && init === "") return [h.picked, () => {}];
      return real.useState(init);
    },
  };
});
vi.mock("server-only", () => ({}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push() {}, refresh() {} }), notFound: () => { throw new Error("NOT_FOUND"); } }));
vi.mock("next/link", () => ({ default: (p: { href: string; children?: React.ReactNode }) => <a href={p.href}>{p.children}</a> }));
vi.mock("@/src/server/actions.ts", () => ({ runAdminAction: vi.fn() }));
vi.mock("@/src/server/session.ts", () => ({ requireStaff: async () => ({ userId: "me", firstName: "Wairimu", roles: h.roles, accessToken: "t" }) }));
vi.mock("@/src/components/ActionForm.tsx", () => ({
  ActionForm: (p: Row & { children?: React.ReactNode }) => {
    h.forms.push(p);
    return (
      <form data-action={String(p.action)} data-fixed={JSON.stringify(p.fixed ?? {})}>
        {p.children}
        <button>{String(p.submit)}</button>
      </form>
    );
  },
}));
vi.mock("@/src/server/data.ts", () => {
  const read = (key: string) => async () => h.data[key];
  return {
    CLOSED_WORDS_PAGE: 25,
    takedownList: read("takedownList"),
    takedownDetail: read("takedownDetail"),
    listingSearch: async () => ({ places: [], events: [], activities: [], cut: h.data.cut ?? [] }),
    agentOverview: read("agentOverview"),
    placeSearch: async () => h.data.placeSearch ?? [],
    staffNames: async () => h.names,
    costOverview: read("costOverview"),
    stuckBookings: read("stuckBookings"),
    handoffOf: (b: Row) => b.booking_handoffs ?? null,
    bookingEvents: read("bookingEvents"),
    bookingReplies: async () => [],
    reportList: read("reportList"),
    closedWords: async () => ({ rows: [], total: 0 }),
    qualityOverview: read("qualityOverview"),
    handCheck: read("handCheck"),
    sourceQualityOverview: read("sourceQualityOverview"),
    staffList: async () => [],
  };
});
vi.mock("@/src/advisory/data.ts", () => ({ advisoryOverview: async () => h.advisories }));
vi.mock("@/src/server/weekly.ts", () => ({ readWeekly: async () => h.week }));

const Takedowns = (await import("../../app/(console)/takedowns/page.tsx")).default;
const Takedown = (await import("../../app/(console)/takedowns/[id]/page.tsx")).default;
const { TakedownActForm } = await import("../../app/(console)/takedowns/[id]/TakedownActForm.tsx");
const { BREAKER_STATE } = await import("../../src/lib/words.ts");
const { TargetPicker } = await import("../../app/(console)/takedowns/[id]/TargetPicker.tsx");
const Agents = (await import("../../app/(console)/agents/page.tsx")).default;
const Advisories = (await import("../../app/(console)/advisories/page.tsx")).default;
const Cost = (await import("../../app/(console)/cost/page.tsx")).default;
const Weekly = (await import("../../app/(console)/weekly/page.tsx")).default;
const Staff = (await import("../../app/(console)/staff/page.tsx")).default;
const Moderation = (await import("../../app/(console)/moderation/page.tsx")).default;
const Bookings = (await import("../../app/(console)/bookings/page.tsx")).default;
const Quality = (await import("../../app/(console)/quality/page.tsx")).default;
const Sources = (await import("../../app/(console)/quality/sources/page.tsx")).default;
const { convert } = await vi.importActual<typeof import("../../src/components/ActionForm.tsx")>("../../src/components/ActionForm.tsx");

const text = (node: React.ReactNode) =>
  renderToStaticMarkup(<>{node}</>).replace(/<!-- -->/g, "").replace(/&#x27;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, "&");
const ID = "00000000-0000-4000-8000-000000000001";
const sp = <T,>(v: T) => Promise.resolve(v);

beforeEach(() => {
  h.roles = ["ops"];
  h.data = {};
  h.names = { me: "Wairimu" };
  h.ticked = null;
  h.picked = null;
  h.forms = [];
});

const request = (o: Row = {}): Row => ({
  id: ID, state: "received", subject: "Made-up Cafe", channel: "venue_page", request_type: "remove_listing", relation: "other",
  received_at: "2026-12-22T08:00:00Z", due_at: "2026-12-23T08:00:00Z", targets: [], details: "Please", ...o,
});
const detail = (t: Row) => ({ t, targets: [], places: [], events: [], activities: [], atVenue: [], rule: null, optouts: [], merges: [] });
const page = async (q?: string) => text(await Takedown({ params: sp({ id: ID }), searchParams: sp(q === undefined ? {} : { q }) }));

describe("takedowns", () => {
  /** pxwalk14 round 2, major 1. */
  it("says when the search found more listings than it shows", async () => {
    h.data.takedownDetail = detail(request());
    h.data.cut = ["places", "events"];
    expect(await page("The Bar")).toContain("There are more places and events with this name than are shown here.");
    h.data.cut = [];
    expect(await page("The Bar")).not.toContain("There are more");
  });

  it("N1: the list says what is asked in words, not codes", async () => {
    h.data.takedownList = { open: [request(), request({ id: "2", request_type: "stop_reading" })], closed: [], rule: null };
    const html = text(await Takedowns());
    expect(html).toContain("remove a listing · via the venue's page");
    expect(html).toContain("stop reading their pages");
    expect(html).toContain("<td>not decided yet</td>");
    for (const code of ["remove_listing", "venue_page", "stop_reading", ">received<"]) expect(html).not.toContain(code);
  });

  it("N2: with nothing closed, the heading says so", async () => {
    h.data.takedownList = { open: [], closed: [], rule: null };
    expect(text(await Takedowns())).toContain("No closed requests yet.");
  });

  it("N3: ticks that are not saved say so, and to press Save", () => {
    const current = [{ table: "places" as const, id: ID, label: "Made-up Cafe" }];
    const picker = () => text(<TargetPicker requestId={ID} links={[]} current={current} found={[]} closed={false} />);
    expect(picker()).not.toContain("Not saved yet");
    h.ticked = [];
    expect(picker()).toContain("Not saved yet. Press “Save the listings this covers” before you act");
  });

  it("N4: a search that finds nothing says so", async () => {
    h.data.takedownDetail = detail(request());
    expect(await page("zzz")).toContain("Nothing found for “zzz”.");
    expect(await page("z")).toContain("Type at least 2 letters");
    expect(await page()).not.toContain("Nothing found");
  });

  it("N5: plain words, and the button says what it does", async () => {
    h.data.takedownDetail = detail(request());
    const html = await page();
    expect(html).toContain("from someone else");
    expect(html).toContain("The app cannot send the reply yet");
    for (const no of ["from a other", "B09", "B24", ">Do it<"]) expect(html).not.toContain(no);
    expect(html).toContain(">Confirm</button>");
  });

  it("N6: a correction needs a reason, and an old record without one says so", async () => {
    const act = adminActions["takedown.act"].input;
    expect(act.safeParse({ requestId: ID, action: "correct" }).success).toBe(false);
    expect(act.safeParse({ requestId: ID, action: "correct", reason: "Phone fixed" }).success).toBe(true);
    h.data.takedownDetail = detail(request({ state: "corrected", decision_reason: null, reply_sent: true }));
    expect(await page()).toContain("corrected: no reason was recorded");
  });

  it("N7: a long name wraps beside its box, not under it", () => {
    const html = text(<TargetPicker requestId={ID} links={[]} current={[{ table: "events", id: ID, label: "A very long made-up event name" }]} found={[]} closed={false} />);
    expect(html).toMatch(/<label class="row" style="[^"]*flex-wrap:nowrap/);
  });
});

const pause = (o: Row): Row => ({ id: "p1", scope: "agent", target: "finder", set_by: "me", reason: "Wrong answers", until: null, created_at: "2026-12-22T08:00:00Z", ...o });
const agents = (o: Row = {}) => ({ byAgent: [], failedRuns: [], actions: [], active: [], ended: [], venueNames: {}, liftedBy: {}, ...o });
const agentPage = async (venue?: string) => text(await Agents({ searchParams: sp(venue === undefined ? {} : { venue }) }));

describe("agents", () => {
  it("N8: a failed run says which one, when and what was recorded", async () => {
    h.data.agentOverview = agents({ failedRuns: [{ id: "run-made-up-7", agent: "finder", outcome: "error: timed out", started_at: "2026-12-22T08:00:00Z" }] });
    const html = await agentPage();
    expect(html).toContain("run-made-up-7");
    expect(html).toContain("error: timed out");
  });

  it("N9: an agent paused twice says one Lift is not enough", async () => {
    h.data.agentOverview = agents({ active: [pause({}), pause({ id: "p2" })] });
    expect(await agentPage()).toContain("Paused more than once");
    h.data.agentOverview = agents({ active: [pause({}), pause({ id: "p2", target: "booking" })] });
    expect(await agentPage()).not.toContain("Paused more than once");
  });

  it("N10: pausing everything asks first", async () => {
    h.data.agentOverview = agents();
    await agentPage();
    const form = h.forms.find((f) => f.action === "pause.set")!;
    expect(form.confirmWhen).toMatchObject({ field: "scope", is: "all", ask: expect.stringContaining("Pause everything?") });
  });

  it("N11: only the founder is offered Lift on Everything", async () => {
    h.data.agentOverview = agents({ active: [pause({ scope: "all", target: null })] });
    const asOps = await agentPage();
    expect(asOps).toContain("Only the founder lifts this one.");
    expect(asOps).not.toContain('data-action="pause.lift"');
    h.roles = ["founder"];
    expect(await agentPage()).toContain('data-action="pause.lift"');
  });

  it("N12: a venue is picked by name, shown by name, and an ended pause says how it ended", async () => {
    h.names = { me: "Wairimu", other: "Rehema" };
    h.data.agentOverview = agents({
      active: [pause({ scope: "venue", target: ID })],
      ended: [pause({ id: "e1", scope: "venue", target: ID, until: "2026-12-22T09:00:00Z" }), pause({ id: "e2", until: "2026-12-22T09:00:00Z" })],
      venueNames: { [ID]: "Made-up Terrace" },
      liftedBy: { e1: "other" },
    });
    h.data.placeSearch = [{ id: ID, name: "Made-up Terrace", address: "Test Road" }];
    const html = await agentPage("terrace");
    expect(html).toContain("Made-up Terrace");
    expect(html).not.toContain(`</span> ${ID}`);
    expect(html).toContain("lifted by Rehema");
    expect(html).toContain("at its set end time");
    expect(html).toContain(`<option value="${ID}">Made-up Terrace, Test Road</option>`);
    expect(h.forms.find((f) => (f.fixed as Row | undefined)?.scope === "venue")).toBeTruthy();
    expect(html).not.toContain("venue place ID");
    h.data.placeSearch = [];
    expect(await agentPage("nowhere")).toContain("No venue found for “nowhere”.");
  });
});

const advisory = (o: Row): Row => ({
  id: "a1", area_id: "ar1", area: "Westlands", first_day: "2027-01-10", last_day: "2027-01-11", level: "warn", message: "Roads shut in Westlands",
  raised_by: "other", raised_at: "2026-12-22T08:00:00Z", lifted_at: null, ...o,
});

describe("advisories", () => {
  const show = async (active: Row[]) => {
    h.advisories = { today: "2027-01-10", active, coming: [], lifted: [], areas: [] };
    return text(await Advisories());
  };

  it("N14 and N36: the form asks for the area's name, and Explore is said to keep hidden places", async () => {
    const html = await show([]);
    expect(html).toContain("Name the area in it");
    expect(html).toContain("The plain list on\n        Explore and its search by name still show a hidden area's places, with no message.".replace(/\n\s+/, " "));
  });

  it("N15: a second advisory for the same area and day is said", async () => {
    const two = await show([advisory({}), advisory({ id: "a2", level: "hide", first_day: "2027-01-11", last_day: "2027-01-12" })]);
    expect(two).toContain("people can see both messages");
    const apart = await show([advisory({}), advisory({ id: "a2", first_day: "2027-01-12", last_day: "2027-01-12" }), advisory({ id: "a3", area_id: "ar2", area: "Karen" })]);
    expect(apart).not.toContain("both messages");
  });

  it("N16: the list says who raised it", async () => {
    h.names = { me: "Wairimu", other: "Rehema" };
    expect(await show([advisory({})])).toMatch(/raised [^<]* by Rehema/);
  });
});

describe("cost", () => {
  it("N17: a wrong amount is told in words, with the limit", () => {
    expect(() => convert("lots", "usd", "capMicroUsd")).toThrow("Enter an amount in dollars, such as 15.");
    const cap = adminActions["budget.cap"].input;
    const say = (capMicroUsd: number) => {
      const r = cap.safeParse({ day: "2027-01-01", service: "search", capMicroUsd, reason: "Big night" });
      return r.success ? "" : r.error.issues[0]!.message;
    };
    expect(say(1_000_000_001)).toBe("$1,000 is the most for one day.");
    expect(say(0)).toBe("Enter an amount above $0.");
    expect(say(1_000_000_000)).toBe("");
  });

  it("N18: services and the breaker are words", async () => {
    const today = new Date(Date.now() + 3 * 3_600_000).toISOString().slice(0, 10);
    h.data.costOverview = { budgets: [{ day: today, service: "model_large", spend_micro_usd: 8e6, cap_micro_usd: 10e6, breaker_state: "warn_70" }], spend: [], stage: "build", breaker: null };
    h.roles = ["founder"];
    const html = text(await Cost());
    expect(html).toContain(">large model<");
    expect(html).toContain(">near the cap<");
    expect(html).not.toMatch(/>(model_large|warn_70)</);
    expect(html).toContain("up to 1,000");
  });
});

describe("weekly", () => {
  const week = (monday: string) => ({
    ok: true,
    report: { summary: { week: { monday, sunday: monday, ended: false } }, sections: [], notes: [], feedback: [], file: { name: "w.md", text: "" } },
  });

  it("N20: a week still to come has not started", async () => {
    h.week = week("2099-03-02");
    expect(text(await Weekly({ searchParams: sp({}) }))).toContain("(has not started yet)");
    h.week = week("2020-03-02");
    expect(text(await Weekly({ searchParams: sp({}) }))).toContain("(not ended yet)");
  });
});

describe("weekly, a week with nothing in it", () => {
  it("N19: says there is nothing behind the held-back figures", async () => {
    const report = (started: string) => ({
      ok: true,
      report: {
        summary: { week: { monday: "2020-03-02", sunday: "2020-03-08", ended: true } },
        sections: [{ title: "Plans", head: ["", "Plans"], rows: [["Started a plan", started], ['Reached "It\'s on"', "held back"]] }],
        notes: [], feedback: [], file: { name: "w.md", text: "" },
      },
    });
    h.week = report("0");
    expect(text(await Weekly({ searchParams: sp({}) }))).toContain("there is nothing to count");
    h.week = report("12");
    expect(text(await Weekly({ searchParams: sp({}) }))).not.toContain("nothing to count");
  });
});

describe("staff", () => {
  it("N26: giving the founder role asks first", async () => {
    h.roles = ["founder"];
    await Staff().then(text);
    expect(h.forms.find((f) => f.action === "staff.add")!.confirmWhen).toMatchObject({ field: "role", is: "founder", ask: expect.stringContaining("founder role") });
  });
});

describe("moderation", () => {
  it("N28: an appeal shows why it was decided the first time", async () => {
    const appeal = (id: string) => ({ id, target_table: "takes", target_id: "t", decision: "hide" });
    h.data.reportList = { open: [], openTotal: 0, appeals: [appeal("r1"), appeal("r2")], targets: {}, reasons: { r1: "Names a waiter" } };
    const html = text(await Moderation({}));
    expect(html).toContain("Reason given: “Names a waiter”");
    expect(html).toContain("No reason is on record for it.");
  });
});

describe("bookings desk", () => {
  const booking = (o: Row): Row => ({ id: "b1", state: "human_review", party_size: 4, state_version: 1, demo: false, places: { name: "Made-up Terrace" }, ...o });
  const desk = async (b: Row, events: Row[] = []) => {
    h.data.stuckBookings = [b];
    h.data.bookingEvents = events;
    return text(await Bookings());
  };

  it("N29: a booking with no Take over says why", async () => {
    const html = await desk(booking({}));
    expect(html).toContain("only bookings at demo venues can be taken over today");
    expect(await desk(booking({ demo: true }))).not.toContain("can be taken over today");
  });

  it("N30: says who has it", async () => {
    h.names = { me: "Wairimu", other: "Rehema" };
    expect(await desk(booking({ booking_handoffs: { holder: "other", taken_at: null } }))).toContain("Rehema has this booking.");
    expect(await desk(booking({ booking_handoffs: { holder: "gone", taken_at: null } }))).toContain("Someone else on the desk has this booking.");
  });

  it("N31: states and causes are words", async () => {
    const html = await desk(booking({}), [{ booking_id: "b1", from_state: "no_reply", to_state: "human_review", cause: "timer", created_at: "2026-12-22T08:00:00Z" }]);
    expect(html).toContain(">needs a person</span>");
    expect(html).toContain("no answer → needs a person (time ran out, ");
    expect(html).not.toMatch(/human_review|no_reply/);
  });
});

describe("data quality", () => {
  const coverage = (k: string, drawable: number) => ({ city_id: "c", area_key: k, area_name: k.toUpperCase(), area_order: 0, drawable, live_places: drawable });
  const quality = (areas: Row[], items: Row[] = [], shares: Row[] = []) => {
    h.data.qualityOverview = { coverage: areas, categories: [], sources: [], cities: [{ id: "c", slug: "nairobi", name: "Nairobi" }] };
    const run = items.length ? { id: "r1", target: 100, drawn: items.length, shares, drawn_at: "2026-12-08T09:00:00Z" } : null;
    h.data.handCheck = { runs: run ? [run] : [], run, items, places: {} };
    return Quality({}).then(text);
  };

  it("N32: a curator or ops is not offered the founder's rows", async () => {
    const item = (id: string, founder: boolean) => ({ id, place_id: id, area_key: "a", area_name: "A", position: 1, founder_pick: founder });
    for (const role of ["curator", "ops"]) {
      h.roles = [role];
      const html = await quality([coverage("a", 2)], [item("mine", false), item("theirs", true)]);
      expect(html).toContain("The founder checks this one.");
      expect(html.match(/data-action="handCheck.record"/g), role).toHaveLength(1);
      expect(html).not.toContain('{"itemId":"theirs"}');
    }
    h.roles = ["founder"];
    const html = await quality([coverage("a", 2)], [item("mine", false), item("theirs", true)]);
    expect(html.match(/data-action="handCheck.record"/g)).toHaveLength(2);
  });

  it("N33: when every area is short, no others are promised", async () => {
    h.roles = ["curator"];
    const item = { id: "i", place_id: "p", area_key: "a", area_name: "A", position: 1, founder_pick: false };
    const all = await quality([coverage("a", 1), coverage("b", 1)], [item], [{ area_name: "A", quota: 1 }, { area_name: "B", quota: 1 }]);
    expect(all).toContain("that is every area, so there is no other to take their share");
    expect(all).toContain("that was every area.");
    expect(all).not.toContain("to the other areas");
    expect(all).not.toContain("to the others");
    const one = await quality([coverage("a", 1), coverage("b", 500)]);
    expect(one).toContain("their share goes to the other areas");
  });

  it("N34: stored rows with no fetch time are not called never stored", async () => {
    h.data.qualityOverview = { coverage: [], categories: [], sources: [], cities: [] };
    h.data.sourceQualityOverview = {
      sources: [{ source_id: "s1", key: "luma:nairobi", name: "Luma", stored_rows: 18, newest_stored_at: null }],
      areas: [],
    };
    const html = text(await Sources({}));
    const row = /<tr data-source="luma:nairobi"[\s\S]*?<\/tr>/.exec(html)![0];
    expect(row).not.toContain("never");
    expect(row).toContain("rows are stored, but none says when it was fetched");
    expect(row).toContain(">no time recorded<");
  });
});

describe("light theme", () => {
  it("N35: text on the green, amber and red tints passes 4.5 to 1", () => {
    const tokens = readFileSync(new URL("../../../../packages/tokens/src/tokens.css", import.meta.url), "utf8");
    const css = readFileSync(new URL("../../app/globals.css", import.meta.url), "utf8");
    const light = /:root\s*\{([\s\S]*?)\n\}/.exec(css)![1]!;
    const value = (name: string) => {
      const used = new RegExp(`${name}:\\s*var\\((--[a-z0-9-]+)\\)`).exec(light)![1]!;
      return new RegExp(`${used}:\\s*(#[0-9A-Fa-f]{6})`).exec(tokens)![1]!;
    };
    const lum = (hex: string) => {
      const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
      return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
    };
    for (const kind of ["ok", "warn", "bad"]) {
      const [a, b] = [lum(value(`--${kind}`)), lum(value(`--${kind}-bg`))];
      expect((Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05), kind).toBeGreaterThanOrEqual(4.5);
    }
  });
});

describe("the repairs after the first check of pxwalk15", () => {
  const two = "00000000-0000-4000-8000-000000000002";
  const record = (id: string) => ({ table: "places" as const, id, label: `Made-up Cafe ${id.slice(-1)}` });
  const picker = (current: ReturnType<typeof record>[]) =>
    text(<TargetPicker requestId={ID} links={[]} current={current} found={[]} merges={[[ID, two]]} closed={false} />);

  it("major 1: a listing saved as two merged records is saved, and a real unsaved tick still says so", () => {
    // Ticked: one record. Stored by the save: both records of that listing.
    h.ticked = [record(ID)];
    expect(picker([record(ID), record(two)])).not.toContain("Not saved yet");
    expect(picker([])).toContain("Not saved yet");
    h.ticked = [];
    expect(picker([record(ID), record(two)])).toContain("Not saved yet");
    // The same id in another table is another listing.
    h.ticked = [{ ...record(ID), table: "events" }];
    expect(picker([record(ID)])).toContain("Not saved yet");
  });

  it("major 2: an appeal with more than one fitting decision and no link says the reason is not certain", async () => {
    h.data.reportList = { open: [], openTotal: 0, appeals: [{ id: "r1", target_table: "takes", target_id: "t", decision: "hide" }], targets: {}, reasons: {}, unsure: ["r1"] };
    const html = text(await Moderation({}));
    expect(html).toContain("The reason is not certain: more than one decision on record fits this one.");
    expect(html).not.toContain("Reason given");
  });

  it("minor 1: events at the venue do not count as found by the search", async () => {
    h.data.takedownDetail = { ...detail(request()), atVenue: [{ id: two, title: "Made-up Night", starts_at: "2027-01-02T18:00:00Z" }] };
    expect(await page("zzz")).toContain("Nothing found for “zzz”.");
  });

  it("minor 5: a stopped service is not said to be at its cap", () => {
    expect(BREAKER_STATE.tripped).toBe("stopped");
  });

  it("minor 6: marking for the founder is not called sending, and says to tell them", () => {
    h.picked = "escalate";
    const html = text(<TakedownActForm requestId={ID} canHide legalNotice={false} />);
    expect(html).toContain(">Mark for the founder</button>");
    expect(html).toContain("No message goes out. Mark it, and tell them today.");
    expect(html).not.toContain("Send to the founder");
  });

  it("minor 7: pausing everything says who stops", async () => {
    h.data.agentOverview = agents();
    await agentPage();
    const form = h.forms.find((f) => f.action === "pause.set")!;
    expect((form.confirmWhen as { ask: string }).ask).toContain("Tilly stops for everybody");
  });

  it("minor 9: an appeal against an automatic hold says why it was held", async () => {
    const auto = (id: string, reason: string) => ({ id, target_table: "takes", target_id: "t", decision: null, reason, moderation_action_id: null });
    h.data.reportList = { open: [], openTotal: 0, appeals: [auto("r1", "auto_phone_number"), auto("r2", "auto_abusive_text")], targets: {}, reasons: {}, unsure: [] };
    const html = text(await Moderation({}));
    expect(html).toContain("Hidden automatically: it seems to include a phone number.");
    expect(html).toContain("Hidden automatically: it holds listed abusive or sexual words.");
    expect(html).not.toContain("No reason is on record");
  });

  it("minor 10: a venue list cut at 50 says so", async () => {
    h.data.agentOverview = agents();
    const venues = (n: number) => Array.from({ length: n }, (_, i) => ({ id: `v${i}`, name: `Made-up ${i}` }));
    h.data.placeSearch = venues(50);
    expect(await agentPage("made")).toContain("These are the first 50; type more of the name");
    h.data.placeSearch = venues(60); // more than 50 carry the whole name
    expect(await agentPage("made")).toContain("These are the first 60; type more of the name");
    h.data.placeSearch = venues(49);
    expect(await agentPage("made")).not.toContain("first 50");
  });
});
