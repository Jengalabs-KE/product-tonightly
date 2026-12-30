/**
 * pwalk14, N12 to N15, N19 and N27: what a person typed is answered in words before anything is sent.
 * Made-up values; the API and the database are stand-ins.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ sent: [] as [string, unknown][], waiting: true, byOther: true, refreshed: [] as string[] }));
vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: (path: string) => { h.refreshed.push(path); } }));
vi.mock("next/headers", () => ({ cookies: async () => ({}) }));
vi.mock("next/navigation", () => ({ redirect: () => { throw new Error("REDIRECT"); } }));
vi.mock("../../src/server/session.ts", () => ({ requireStaff: async () => ({ userId: "me", roles: ["founder"], accessToken: "t" }), currentSession: async () => ({ kind: "none" }) }));
vi.mock("../../src/server/api/index.ts", () => ({ runAction: async (_s: unknown, name: string, input: unknown) => { h.sent.push([name, input]); return { ok: true, result: {} }; } }));
vi.mock("../../src/server/data.ts", () => ({ stillToSort: async () => h.waiting, sortedByOther: async () => h.byOther }));

const { runAdminAction } = await import("../../src/server/actions.ts");
const { coerceEdit } = await import("../../src/lib/queue.ts");
const { savedHours, specialLines, weekLines } = await import("../../src/lib/hours.ts");
const { changesOf, changeWords } = await import("../../src/lib/history.ts");

const ID = "11111111-1111-4111-8111-111111111111";
const said = async (name: string, input: unknown) => {
  const r = await runAdminAction(name, input);
  return r.ok ? "sent" : r.error.message;
};

beforeEach(() => {
  h.sent = [];
  h.waiting = true;
  h.byOther = true;
  h.refreshed = [];
});

describe("a save that cannot be right is not sent, and says what to fix", () => {
  const place = (changes: Record<string, unknown>) => said("place.edit", { placeId: ID, changes });
  it.each([
    [{ phone: "abc" }, "Phone: give a phone number, such as +254 700 000000."],
    [{ whatsapp: "12" }, "WhatsApp: give a phone number, such as +254 700 000000."],
    [{ website: "notaurl" }, "Website: give the whole link, starting with https://"],
    [{ website: "javascript:alert(1)" }, "Website: give the whole link, starting with https://"],
    [{ price_band: 7 }, "Price band: give 1, 2, 3 or 4."],
    [{ opens_on: "2027-02-30" }, "Opens on: give a date that exists, as 2027-03-05."],
    [{ price_per_head_minor: -100 }, "Price per head: a price cannot be below 0."],
    [{ group_capacity: 0 }, "Group capacity: give a whole number, 1 or more."],
    [{ age_limit: 30 }, "Age limit: give a whole number from 0 to 25."],
  ])("a place with %o", async (changes, words) => {
    expect(await place(changes)).toBe(words);
    expect(h.sent).toEqual([]);
  });

  it("a month 13 on a series, and a minus price on an event", async () => {
    expect(await said("series.save", { seriesId: null, fields: { title: "Made-up fair", usual_month: 13 } })).toBe("Usual month: give a number from 1 (January) to 12 (December).");
    expect(await said("event.edit", { eventId: ID, changes: { price_from_minor: -1 } })).toBe("Price from: a price cannot be below 0.");
    expect(h.sent).toEqual([]);
  });

  it("nothing filled in", async () => {
    expect(await said("place.edit", { placeId: ID })).toBe("Change something first.");
    expect(await said("event.edit", { eventId: ID })).toBe("Change something first.");
    expect(await said("series.save", { seriesId: ID })).toBe("Change something first.");
    expect(h.sent).toEqual([]);
  });

  it("an event called off with no reason", async () => {
    expect(await said("event.edit", { eventId: ID, changes: { status: "cancelled" } })).toBe("Calling an event off needs a reason: write how you know.");
    expect(await said("event.edit", { eventId: ID, changes: { status: "cancelled" }, reason: "The organiser said so" })).toBe("sent");
    expect(await said("event.edit", { eventId: ID, changes: { status: "sold_out" } })).toBe("sent");
  });

  it("sends what is right", async () => {
    expect(await place({ phone: "+254 700 000000", website: "https://example.com/menu", price_band: 2, opens_on: "2027-03-05", age_limit: 0 })).toBe("sent");
    expect(h.sent).toHaveLength(1);
  });

  it("names a queue box in words when what is typed is not a number or a time", () => {
    expect(() => coerceEdit("price_from_minor", "lots")).toThrow("Price from: give a number.");
    expect(() => coerceEdit("starts_at", "2027-03-05")).toThrow("Starts: write the day and the time");
  });
});

describe("a place two people sort at once", () => {
  it("does not refresh the page of the second one, as that takes the row and the message away", async () => {
    h.waiting = false;
    await said("placeKind.set", { placeId: ID, kind: "club" });
    expect(h.refreshed).toEqual([]);
    h.waiting = true;
    await said("placeKind.set", { placeId: ID, kind: "club" });
    expect(h.refreshed).toEqual(["/"]);
  });

  it("says only that the place is no longer waiting when nobody else sorted it", async () => {
    h.waiting = false;
    h.byOther = false;
    expect(await said("placeKind.set", { placeId: ID, kind: "club" })).toBe("This place is no longer waiting. Reload the page to see the list as it is now.");
    expect(h.sent).toEqual([]);
  });

  it("tells the second one, and keeps the first choice", async () => {
    h.waiting = false;
    expect(await said("placeKind.set", { placeId: ID, kind: "club" })).toBe("Someone else has sorted this place already. Reload the page to see the list as it is now.");
    expect(h.sent).toEqual([]);
    h.waiting = true;
    expect(await said("placeKind.set", { placeId: ID, kind: "club" })).toBe("sent");
  });
});

describe("opening hours typed as lines", () => {
  const every = "Mon-Thu 09:00-17:00\nFri-Sat 12:00-15:00, 18:00-02:00\nSun closed";

  it("are saved as the app reads them", () => {
    expect(savedHours(every, null)).toEqual({
      mon: [["09:00", "17:00"]], tue: [["09:00", "17:00"]], wed: [["09:00", "17:00"]], thu: [["09:00", "17:00"]],
      fri: [["12:00", "15:00"], ["18:00", "02:00"]], sat: [["12:00", "15:00"], ["18:00", "02:00"]], sun: [],
    });
  });

  it("keeps the days not typed, and the special dates", () => {
    const now = { ...savedHours(every, null), special: [{ date: "2027-01-01", ranges: [] }] };
    expect(savedHours("Sunday 10:00-24:00", now)).toMatchObject({ mon: [["09:00", "17:00"]], sun: [["10:00", "24:00"]], special: [{ date: "2027-01-01", ranges: [] }] });
    expect(weekLines({ "0": ["9:00-17:00"] })).toContain("Mon 9:00-17:00\nTue closed");
  });

  it("reads special days as lines, in both shapes they are kept in", () => {
    expect(specialLines([{ date: "2027-01-01", ranges: [] }, { date: "2027-01-02", ranges: [["10:00", "14:00"]] }, { date: "2027-01-03", ranges: ["10:00-14:00"], note: "Made-up fair" }])).toBe(
      "2027-01-01 closed\n2027-01-02 10:00-14:00\n2027-01-03 10:00-14:00 (Made-up fair)",
    );
    for (const none of [undefined, null, [], [{ day: 1 }]]) expect(specialLines(none)).toBeNull();
  });

  it("asks for every day when none are known, and says which line it cannot read", () => {
    expect(() => savedHours("Mon 09:00-17:00", null)).toThrow("give every day");
    expect(() => savedHours("Weekdays 9-5", null)).toThrow("“Weekdays 9-5” is not a day and its hours.");
    expect(() => savedHours("Mon 9 to 5", null)).toThrow("give the times as 09:00-17:00");
  });
});

describe("the history of a listing", () => {
  const version = (history_id: number, valid_to: string, row_data: Record<string, unknown>) => ({ history_id, op: "update", valid_to, changed_by: "me", row_data });

  it("reads one edit once, however many rows the database wrote for it, and says what changed", () => {
    const at = "2027-03-01T10:00:00Z";
    const current = { name: "Made-up Cafe", phone: "+254 700 000001", status: "open", updated_at: at }; // read without "location"
    const changes = changesOf(
      [
        version(2, at, { name: "Made-up Cafe", phone: "+254 700 000001", status: "open", updated_at: "x" }),
        version(1, at, { name: "Made-up Cafe", phone: "+254 700 000000", status: "unverified", updated_at: "y", location: "made-up point" }),
      ],
      current,
    );
    expect(changes).toHaveLength(1);
    expect(changeWords(changes[0]!, { status: () => "not verified" })).toBe("Changed: status (was not verified), phone");
  });

  it("leaves out the oldest edit when only part of it may have been read", () => {
    // Seven edits of three rows each: the page reads 20 rows, so the first row of the oldest edit, the one with the old address, is not there.
    const at = (edit: number) => `2027-03-0${edit}T10:00:00Z`;
    const row = (edit: number, part: number) => version(edit * 3 + part, at(edit), { phone: `+254 700 00000${part === 2 ? edit : edit - 1}`, address: edit === 1 && part === 0 ? "Old road" : "New road" });
    const all = [7, 6, 5, 4, 3, 2, 1].flatMap((edit) => [2, 1, 0].map((part) => row(edit, part)));
    const current = { phone: "+254 700 000007", address: "New road" };
    const read = changesOf(all.slice(0, 20), current);
    expect(read.map((c) => c.at)).toEqual([7, 6, 5, 4, 3, 2].map(at));
    expect(read.every((c) => changeWords(c) === "Changed: phone")).toBe(true);
    expect(changesOf(all.slice(0, 19), current)).toHaveLength(7); // fewer rows than are read: nothing is missing
  });

  it("still says there was an edit when one edit fills all that is read", () => {
    const rows = Array.from({ length: 20 }, (_, i) => version(i + 1, "2027-03-01T10:00:00Z", { phone: i < 10 ? "a" : "b" }));
    expect(changesOf(rows, { phone: "b" }).map((c) => changeWords(c))).toEqual(["Updated"]);
  });
});
