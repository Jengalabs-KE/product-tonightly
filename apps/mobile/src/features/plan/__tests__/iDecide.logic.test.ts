import { IDECIDE_WALLPAPERS, type IDecideFacts } from "@tonightly/contracts";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { memoryKv } from "@/src/shell/kv.web";
import { dropPlace, heldPlace, keepPlace, linkKey } from "../data/guestLink";
import { clockWords, monthAfter, monthWeeks, partOf, sendNow, sendText, timesOf, whoLine } from "../logic/iDecide";
import { planPathIn } from "../ui/OpenLink";
import { WALLPAPERS } from "../ui/wallpapers";

const facts: IDecideFacts = { phase: "asking", rev: 3, place: { name: "Mlima Rooftop", area: "Westlands", kind: "place" }, start: "2027-02-05T16:00:00.000Z", end: "2027-02-05T19:00:00.000Z", timeZone: "Africa/Nairobi", timeFixed: false, wallpaper: "dusk-rooftop", inCount: 1, inBeforeChange: 0, changed: null };

describe("I decide: what is sent", () => {
  it("asks with the plan's own link, and gives each update its own", () => {
    expect(sendText("Abc12345", facts, "ask")).toMatch(/^Who wants to go to Mlima Rooftop, Fri 5 Feb at 7pm\? .*\/p\/Abc12345$/);
    expect(sendText("Abc12345", { ...facts, phase: "on" }, "on")).toMatch(/^It's on: .*\/p\/Abc12345\/u\/3$/);
  });
  it("sends how the plan stands now", () => {
    expect([sendNow(facts), sendNow({ ...facts, changed: "time" }), sendNow({ ...facts, phase: "on" }), sendNow({ ...facts, phase: "off" })]).toEqual(["ask", "changed", "on", "off"]);
  });
  it("names who is in, and counts who it can't name", () => {
    expect(whoLine(["Amani", "Baraka"], { inCount: 2, inBeforeChange: 0 })).toBe("Amani and Baraka");
    expect(whoLine(["Amani"], { inCount: 3, inBeforeChange: 0 })).toBe("Amani and 2 more");
    expect(whoLine(["Amani"], { inCount: 1, inBeforeChange: 1 })).toBeNull();
  });
});

describe("I decide: the day and the time", () => {
  it("lays a month out from Monday", () => {
    const w = monthWeeks("2027-02"); // 1 Feb 2027 is a Monday
    expect(w).toHaveLength(4);
    expect([w[0]![0], w[3]![6]]).toEqual(["2027-02-01", "2027-02-28"]);
    expect(monthWeeks("2027-01")[0]).toEqual([null, null, null, null, "2027-01-01", "2027-01-02", "2027-01-03"]);
    expect([monthAfter("2026-12", 1), monthAfter("2027-01", -1)]).toEqual(["2027-01", "2026-12"]);
  });
  it("offers every half hour of the day once, and keeps a time that is not one", () => {
    const all = (["small", "morning", "afternoon", "evening"] as const).flatMap((p) => timesOf(p, "19:00"));
    expect(new Set(all).size).toBe(48);
    expect(timesOf("evening", "19:15")).toContain("19:15");
    expect([partOf("00:30"), partOf("05:00"), partOf("12:00"), partOf("23:30")]).toEqual(["small", "morning", "afternoon", "evening"]);
    expect([clockWords("00:00"), clockWords("12:30"), clockWords("19:00")]).toEqual(["12am", "12:30pm", "7pm"]);
  });
});

it("draws the same pictures as the web page and the link preview", () => {
  for (const w of IDECIDE_WALLPAPERS) expect(WALLPAPERS[w].trim(), w).toBe(readFileSync(join(__dirname, "../../../../../web/public/i-decide", `${w}.svg`), "utf8").trim());
});

it("finds our link in a pasted message, and nobody else's", () => {
  expect(planPathIn(sendText("Abc12345", facts, "ask").replace(/https?:\S+\/p/, "http://127.0.0.1:5180/p"))).toBe("/p/Abc12345");
  expect(planPathIn("see https://elsewhere.example/p/Abc12345")).toBeNull();
  expect(planPathIn("hello")).toBeNull();
});

describe("the place this phone holds", () => {
  it("is each person's own; one made signed out is offered, not assumed", async () => {
    const kv = memoryKv();
    await keepPlace(kv, null, "Abc12345", "t-out");
    expect(await heldPlace(kv, null, "Abc12345")).toEqual({ token: "t-out", mine: true });
    expect(await heldPlace(kv, "u1", "Abc12345")).toEqual({ token: "t-out", mine: false });
    await keepPlace(kv, "u1", "Abc12345", "t-1");
    expect(await heldPlace(kv, "u1", "Abc12345")).toEqual({ token: "t-1", mine: true });
    expect(await heldPlace(kv, "u1", "Zzz12345")).toBeNull();
    await dropPlace(kv, "u1", "Abc12345");
    expect(await heldPlace(kv, null, "Abc12345")).toBeNull();
    expect(await kv.get(linkKey("u1"))).toBeNull();
  });
  it("keeps the newest dozen, and reads a broken value as none", async () => {
    const kv = memoryKv();
    for (let i = 0; i < 14; i++) await keepPlace(kv, null, `Code00${i}`, `t${i}`);
    expect(await heldPlace(kv, null, "Code000")).toBeNull();
    expect((await heldPlace(kv, null, "Code0013"))?.token).toBe("t13");
    await kv.set(linkKey("out"), "{nope");
    expect(await heldPlace(kv, null, "Code0013")).toBeNull();
  });
});
