// F6 and F7: every row of Today keeps to the chosen day, an event shows once, one clock style.
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { TodayRows, type TodayData } from "../components/TodayRows";
import { forTheDay, pageClock, reasonLeft } from "../lib/today";

/** Thu 10 Dec 2026, 6pm in Nairobi. Every row is made up. */
const NOW = new Date("2026-12-10T15:00:00Z");
const event = (n: number, startsAt: string, over: Record<string, unknown> = {}) => ({
  kind: "event", id: `00000000-0000-4000-8000-00000000000${n}`, name: `Test Night ${n}`, area: "Karen", category: "events", startsAt, priceFromKes: 1000, flags: [], match: null, facts: [], checkedAt: "2026-12-10T13:00:00Z", ...over,
});
const row = (key: string, cards: unknown[]) => ({ key, title: key, cards, empty: cards.length ? null : "Nothing.", failed: false });
const data = (chip: string, rows: unknown[]) => ({
  at: NOW.toISOString(), chip, rows, advisories: [], usedPosition: false, personal: false,
  chips: [{ key: "tonight", label: "Tonight" }, { key: "tomorrow", label: "Tomorrow" }],
}) as unknown as TodayData;
const names = (d: TodayData) => forTheDay(d).rows.map((r) => r.cards.map((c) => c.name));

const TONIGHT = event(1, "2026-12-10T17:00:00Z");
const TOMORROW = event(2, "2026-12-11T17:00:00Z");
const SATURDAY = event(3, "2026-12-12T17:00:00Z");

describe("the chosen day", () => {
  it("each row holds only that day's events", () => {
    const rows = [row("picks", [TONIGHT, TOMORROW, SATURDAY])];
    expect(names(data("tonight", rows))).toEqual([["Test Night 1"]]);
    expect(names(data("tomorrow", rows))).toEqual([["Test Night 2"]]);
    expect(names(data("weekend", rows))[0]).toContain("Test Night 3");
    expect(names(data("weekend", rows))[0]).not.toContain("Test Night 1");
  });

  it("an event shows once, in the first row that has it", () => {
    expect(names(data("tonight", [row("picks", [TONIGHT]), row("whats_on", [TONIGHT])]))).toEqual([["Test Night 1"], []]);
  });

  it("a place has no day and stays", () => {
    expect(names(data("tomorrow", [row("picks", [{ ...TONIGHT, kind: "place", startsAt: null }])]))).toEqual([["Test Night 1"]]);
  });

  it("a row left empty by it is not drawn", () => {
    const html = renderToStaticMarkup(<TodayRows now={NOW} data={data("tomorrow", [row("picks", [TOMORROW]), row("whats_on", [TONIGHT])])} />);
    expect(html).toContain('id="today-picks');
    expect(html).not.toContain('id="today-whats_on');
  });
});

/**
 * What the server lists for a chip: `tomorrowNoon` and the feeds in apps/api and the database (`ranking.weekend`,
 * `ranking.tonight_end`). Its day turns at midnight, its night ends at 5am.
 */
const HOUR = 3_600_000;
const DAY = 24 * HOUR;
function serverWindow(chip: string, at: number): [number, number] {
  const local = at + 3 * HOUR;
  const day = Math.floor(local / DAY) * DAY - 3 * HOUR;
  const nightEnd = (t: number, midnight: number) => midnight + 5 * HOUR + (t - midnight < 5 * HOUR ? 0 : DAY);
  if (chip === "tomorrow") return [day + DAY + 12 * HOUR, nightEnd(day + DAY + 12 * HOUR, day + DAY)];
  if (chip === "weekend") {
    const isodow = ((new Date(local).getUTCDay() + 6) % 7) + 1;
    return [Math.max(at, day + (5 - isodow) * DAY + 17 * HOUR), day + (8 - isodow) * DAY];
  }
  return [at, nightEnd(at, day)];
}

describe("around midnight, the server's day decides", () => {
  // Fri 11, Sat 12, Sun 13 and Mon 14 Dec 2026, in Nairobi.
  const times = ["Fri 11", "Sat 12", "Sun 13", "Mon 14"].flatMap((d) => ["23:59", "00:01", "01:30", "04:59", "05:01"].map((t) => ({ d, t, at: `2026-12-${d.slice(4)}T${t}:00+03:00` })));
  // One event each half hour for ten days, half a minute before it.
  const all = Array.from({ length: 480 }, (_, i) => event(1, new Date(Date.parse("2026-12-10T21:00:00Z") + (i + 1) * HOUR / 2 - 30_000).toISOString(), { id: `e${i}` }));
  for (const chip of ["late", "tonight", "tomorrow", "weekend"]) {
    it.each(times)(`${chip}, $d at $t: every event the server lists is drawn`, ({ at }) => {
      const [from, to] = serverWindow(chip, Date.parse(at));
      const sent = all.filter((e) => Date.parse(e.startsAt) > from && Date.parse(e.startsAt) < to);
      expect(sent.length).toBeGreaterThan(0);
      const reply = { ...data(chip, [row("whats_on", sent)]), at: new Date(at).toISOString() } as TodayData;
      expect(forTheDay(reply).rows[0]!.cards).toHaveLength(sent.length);
      const html = renderToStaticMarkup(<TodayRows now={new Date(at)} data={reply} />);
      expect(html).toContain('id="today-whats_on');
      expect(html).not.toContain("Quiet around here");
    });
  }

  it("a row with every day in it still keeps to the chosen one", () => {
    const kept = (chip: string, at: string) => {
      const c = forTheDay({ ...data(chip, [row("picks", all)]), at: new Date(at).toISOString() } as TodayData).rows[0]!.cards.map((x) => new Date(Date.parse(x.startsAt!) + 3 * HOUR).toISOString().slice(5, 16));
      return [c[0], c.at(-1)];
    };
    // 1:30am on Saturday: tomorrow runs from 5am of the coming day (Saturday) to the end of Sunday's night.
    expect(kept("tomorrow", "2026-12-12T01:30:00+03:00")).toEqual(["12-12T05:29", "12-14T04:59"]);
    expect(kept("tomorrow", "2026-12-11T23:59:00+03:00")).toEqual(["12-12T05:29", "12-13T04:59"]);
    // 1am on Monday: the coming weekend. 1:30am on Saturday: the one that is on, from now.
    expect(kept("weekend", "2026-12-14T01:00:00+03:00")).toEqual(["12-18T17:29", "12-20T23:59"]);
    expect(kept("weekend", "2026-12-12T01:30:00+03:00")).toEqual(["12-12T01:59", "12-14T04:59"]);
  });

  it("the hour the server answered at counts, not the hour the page was drawn at", () => {
    const reply = { ...data("tomorrow", [row("whats_on", [event(1, "2026-12-12T17:00:00Z")])]), at: "2026-12-11T20:59:59Z" } as TodayData;
    expect(renderToStaticMarkup(<TodayRows now={new Date("2026-12-11T21:00:05Z")} data={reply} />)).toContain("Test Night 1");
  });
});

describe("Our picks between midnight and 5am: no event goes without a word", () => {
  const named = (name: string, at: string, over: Record<string, unknown> = {}) => event(1, new Date(at).toISOString(), { id: name, name, ...over });
  // Fri 11 to Wed 16 Dec 2026, in Nairobi. The server sends the same picks under every button.
  const picks = [
    named("Alpha", "2026-12-12T18:30:00+03:00"),
    named("Bravo", "2026-12-14T18:30:00+03:00"),
    named("Charlie", "2026-12-14T21:00:00+03:00"),
    named("Delta", "2026-12-15T19:00:00+03:00"),
    named("Echo", "2026-12-16T19:00:00+03:00", { flags: ["sold_out"] }),
  ];
  const draw = (chip: string, at: string, cards: unknown[] = picks) => renderToStaticMarkup(<TodayRows now={new Date(at)} data={{ ...data(chip, [row("picks", cards)]), at: new Date(at).toISOString() } as TodayData} />);
  const line = (html: string) => html.match(/data-state="today-other-days".*?<\/p>/)?.[0] ?? "";
  const under = (html: string, name: string) => html.replace(line(html), "").includes(name);
  const CHIPS = ["late", "tonight", "tomorrow", "weekend"];

  it.each([
    ["1am on a Monday", "2026-12-14T01:00:00+03:00", "tomorrow", "Bravo"],
    ["1:30am on a Saturday", "2026-12-12T01:30:00+03:00", "tomorrow", "Alpha"],
    ["4:59am", "2026-12-14T04:59:00+03:00", "tomorrow", "Bravo"],
    ["5:01am", "2026-12-14T05:01:00+03:00", "tonight", "Bravo"],
  ])("at %s the coming day is under a button, and the rest are named", (_, at, chip, coming) => {
    expect(under(draw(chip, at), coming)).toBe(true);
    for (const c of CHIPS) {
      const html = draw(c, at);
      for (const e of picks) expect(under(html, e.name) || line(html).includes(e.name), `${e.name} under ${c}`).toBe(true);
    }
  });

  it("the line names what was left out, with its warning, and links to the week", () => {
    const html = draw("tonight", "2026-12-14T12:00:00+03:00");
    expect(line(html)).toContain("Echo, Wed 16 Dec, 7pm, Sold out");
    expect(line(html)).not.toContain("Bravo");
    expect(line(html)).toContain('href="/events?when=week"');
    // With nothing left out there is no line.
    expect(draw("tonight", "2026-12-14T12:00:00+03:00", [picks[1]])).not.toContain("today-other-days");
  });

  it("two events with one name are told apart by their day", () => {
    const html = draw("tonight", "2026-12-14T12:00:00+03:00", [named("Foxtrot", "2026-12-16T19:00:00+03:00"), named("Foxtrot", "2026-12-17T19:00:00+03:00", { id: "Foxtrot again" })]);
    expect(line(html)).toContain("Foxtrot, Wed 16 Dec, 7pm · Foxtrot, Thu 17 Dec, 7pm.");
  });

  it.each([
    ["0:30 by day", "2026-12-14T12:00:00+03:00", "2026-12-15T00:30:00+03:00", "12:30am"],
    ["0:30 in the evening", "2026-12-14T18:00:00+03:00", "2026-12-15T00:30:00+03:00", "12:30am"],
    ["0:00 by day", "2026-12-14T12:00:00+03:00", "2026-12-15T00:00:00+03:00", "12am"],
    ["0:00 in the evening", "2026-12-14T18:00:00+03:00", "2026-12-15T00:00:00+03:00", "12am"],
    ["0:30 by day on 31 December", "2026-12-31T12:00:00+03:00", "2027-01-01T00:30:00+03:00", "12:30am"],
    ["0:30 in the evening of 31 December", "2026-12-31T18:00:00+03:00", "2027-01-01T00:30:00+03:00", "12:30am"],
    ["0:00 by day on 31 December", "2026-12-31T12:00:00+03:00", "2027-01-01T00:00:00+03:00", "12am"],
    ["0:00 in the evening of 31 December", "2026-12-31T18:00:00+03:00", "2027-01-01T00:00:00+03:00", "12am"],
  ])('under "Tomorrow", an event on tomorrow\'s date at %s is named as tonight\'s, as its card says', (_, at, startsAt, time) => {
    const html = draw("tomorrow", at, [named("Hotel", startsAt)]);
    expect(line(html)).toContain(`Hotel, Tonight, ${time}`);
    expect(line(html)).not.toMatch(/(15 Dec|1 Jan)/);
  });

  it('at 1:30am under "Tonight", this evening\'s event is at another time, not on another day', () => {
    const html = draw("tonight", "2026-12-14T01:30:00+03:00", [named("India", "2026-12-14T18:30:00+03:00")]);
    expect(line(html).replaceAll("<!-- -->", "")).toContain("At other times: India, Mon 14 Dec, 6:30pm.");
    expect(html).not.toContain("On other days");
  });

  it("two events with one name on one day are told apart by their hour", () => {
    const html = draw("tonight", "2026-12-14T12:00:00+03:00", [named("Juliett", "2026-12-16T18:00:00+03:00"), named("Juliett", "2026-12-16T21:00:00+03:00", { id: "Juliett again" })]);
    expect(line(html)).toContain("Juliett, Wed 16 Dec, 6pm · Juliett, Wed 16 Dec, 9pm.");
  });

  it.each(CHIPS)("%s, an area whose only events are on days no button covers: they are named above the sentence, and no other button is promised", (chip) => {
    const at = "2026-12-14T12:00:00+03:00";
    const reply = { ...data(chip, [row("picks", [named("Golf", "2026-12-16T18:30:00+03:00")])]), at: new Date(at).toISOString() } as TodayData;
    const html = renderToStaticMarkup(<TodayRows now={new Date(at)} data={reply} areaId="karen" areaName="Karen" />);
    expect(line(html)).toContain("Golf");
    expect(html).toContain("The events at other times are named above. You can also ask Tilly.");
    expect(html).not.toContain("Pick another day");
    expect(html.indexOf("today-other-days")).toBeLessThan(html.indexOf("today-quiet"));
  });

  it("an event sent in two rows is named once", () => {
    const html = renderToStaticMarkup(<TodayRows now={NOW} data={data("tonight", [row("picks", [TOMORROW]), row("whats_on", [TOMORROW])])} />);
    expect(line(html).match(/Test Night 2/g)).toHaveLength(1);
  });
});

describe("nothing left to draw", () => {
  const draw = (rows: unknown[]) => renderToStaticMarkup(<TodayRows now={NOW} data={data("tomorrow", rows)} />);
  it("is called quiet only when nothing was sent", () => {
    expect(draw([row("picks", [])])).toContain("Quiet around here tomorrow.");
    const html = draw([row("picks", [TONIGHT])]);
    expect(html).not.toContain("Quiet");
    expect(html).toContain("Nothing listed for tomorrow.");
    expect(html).toContain("The events at other times are named above. You can also ask Tilly.");
  });

  it("an event with no time listed is not lost", () => {
    expect(draw([row("picks", [event(1, "", { startsAt: null })])])).toContain("Time not listed");
  });

  it("each row that did not load is named", () => {
    const down = (key: string, title: string) => ({ ...row(key, []), title, empty: null, failed: true });
    const html = draw([row("whats_on", [TOMORROW]), down("picks", "Our picks"), down("reliable", "Reliable"), down("trending_near", "Trending near you")]);
    expect(html).toContain("Our picks, Reliable and Trending near you didn&#x27;t load. What you see is from 6pm.");
  });
});

describe("words on a card", () => {
  it("has one clock style", () => {
    expect(pageClock("usually open at 18:30")).toBe("usually open at 6:30pm");
  });

  it("does not repeat the area, the start or the price, and keeps what is new", () => {
    const why = (reason: string) => reasonLeft({ match: { score: 1, reason, signals: {} } as never, area: "Karen", category: "events" });
    expect(why("in Karen · starts 18:30 · from KSh 1,000")).toBeUndefined();
    expect(why("2 friends saved it · in Karen")).toBe("2 friends saved it");
  });

  it("a sold-out event says so once, with no price to buy at", () => {
    const html = renderToStaticMarkup(<TodayRows now={NOW} data={data("tonight", [row("picks", [event(1, TONIGHT.startsAt, { flags: ["sold_out"] })])])} />);
    expect(html.match(/Sold out/g)).toHaveLength(1);
    expect(html).not.toContain("KSh 1,000");
  });
});
