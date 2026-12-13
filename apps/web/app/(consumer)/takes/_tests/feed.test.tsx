/**
 * Takes as a feed on the web (prototype v3, row 3.8): the card, reactions, the 30-day rule check,
 * the page states, the calls, and the routes against the API's real contract.
 */
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import * as seenContract from "../../../../../api/src/modules/seen/contract";
import * as contract from "../../../../../api/src/modules/takes/contract";
import { toFullTake } from "../../_lib/takes";
import { ComposerView, type ComposerActions, type ComposerViewState } from "../_components/Composer";
import { takesCount } from "../_components/MeTakes";
import { TakeFeedCard } from "../_components/TakeFeedCard";
import { createBody, EMPTY } from "../_lib/compose";
import {
  ago, cardView, friendsOnPlace, friendsTakes, listState, reactionChips, recentTakeOn, tabFrom, takesCalls, takesPaths, uniqueTargets, withReaction,
} from "../_lib/feed";
import type { Take } from "../_lib/takes";

const TAKE_ID = "11111111-1111-4111-8111-111111111111";
const PLACE = "22222222-2222-4222-8222-222222222222";
const OTHER = "22222222-2222-4222-8222-999999999999";
const EVENT = "55555555-5555-4555-8555-555555555555";
const USER = "33333333-3333-4333-8333-333333333333";
const P1 = "44444444-4444-4444-8444-000000000001";
const NOW = Date.parse("2026-12-13T18:00:00.000Z");
const DAY = 86_400_000;
const iso = (msAgo: number) => new Date(NOW - msAgo).toISOString();

const TAKE: Take = {
  id: TAKE_ID,
  target: { kind: "place", placeId: PLACE },
  author: { id: USER, handle: "made_up", firstName: "Zawadi", photoPath: null, photoUrl: null },
  formerUser: false, mine: false, overall: 5, criteria: {}, text: "The benga band was so good. Get there by 9.",
  tags: ["live-music"], customTags: ["Loud in a good way"],
  photos: [{ id: P1, path: `${USER}/a.jpg`, url: "https://storage.test/object/sign/takes/a.jpg?token=r", dishTag: "Pilau" }],
  verification: { level: "v1", badge: null }, status: "live",
  reactions: { counts: { yummy: 2, helpful: 0 }, mine: [] }, reply: null, createdAt: iso(2 * DAY), editedAt: null,
};
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

describe("routes match the API's contract", () => {
  it("each path and method is the API's own", () => {
    const all = { ...(contract.takeRoutes as Record<string, { method: string; path: string }>), ...(seenContract.seenRoutes as Record<string, { method: string; path: string }>) };
    for (const [name, def] of Object.entries(takesPaths)) {
      expect(all[name], name).toBeTruthy();
      expect({ method: all[name]!.method, path: all[name]!.path }).toEqual(def);
    }
  });

  it("a full Take read from the place list parses with the real schema", () => {
    const raw = { ...TAKE, language: null, isSafetyReport: false, commentsOff: false, commentCount: 0 };
    const t = toFullTake(contract.Take.parse(raw))!;
    expect(t.photos[0]!.dishTag).toBe("Pilau");
    expect(t.reactions.counts.yummy).toBe(2);
    expect(toFullTake({ ...raw, target: null })).toBeNull();
    expect(toFullTake({ ...raw, status: "odd" })!.status).toBe("live");
  });
});

describe("the card (v3 `takes`)", () => {
  it("shows who at where, when, stars, one photo, the dish and #tags", () => {
    const v = cardView(TAKE, { where: "Sauti Lounge", now: NOW });
    expect(v.who).toBe("Zawadi");
    expect(v.where).toEqual({ name: "Sauti Lounge", href: `/places/${PLACE}` });
    expect(v.when).toBe("2 days ago");
    expect(v.dish).toBe("Pilau");
    expect(v.hashtags).toEqual(["#live-music", "#loud-in-a-good-way"]);
    expect(v.photo?.src).toBe(`/takes/${TAKE_ID}/photos/${P1}`);
    expect(v.badge).toBe("Checked in");
    expect(v.statusNote).toBeNull();
  });

  it("a hidden or removed Take shows no photo and tells its author why", () => {
    const hidden = cardView({ ...TAKE, mine: true, status: "hidden_pending" }, { now: NOW });
    expect(hidden.who).toBe("You");
    expect(hidden.photo).toBeNull();
    expect(hidden.statusNote).toMatch(/Hidden while we check it/);
    expect(cardView({ ...TAKE, mine: true, status: "removed" }).statusNote).toMatch(/^Removed/);
  });

  it("low data drops the photo; a former user has no name", () => {
    expect(cardView(TAKE, { lowData: true }).photo).toBeNull();
    expect(cardView({ ...TAKE, author: null, formerUser: true }).who).toBe("Former user");
  });

  it("time reads in words", () => {
    expect(ago(iso(30_000), NOW)).toBe("just now");
    expect(ago(iso(12 * 60_000), NOW)).toBe("12 min ago");
    expect(ago(iso(3 * 3_600_000), NOW)).toBe("3 hours ago");
    expect(ago(iso(30 * 3_600_000), NOW)).toBe("yesterday");
    expect(ago("2026-11-12T10:00:00.000Z", NOW)).toBe("12 Nov");
  });

  it("renders as a card with a place link and reaction chips", () => {
    const html = renderToStaticMarkup(<TakeFeedCard take={TAKE} where="Sauti Lounge" signedIn onReact={() => undefined} now={NOW} />);
    expect(html).toContain(`href="/places/${PLACE}"`);
    expect(html).toContain("Sauti Lounge");
    expect(html).toContain("Pilau");
    expect(html).toContain("Yummy 2");
    expect(html).toContain("Helpful");
    expect(html).not.toContain("disabled");
  });

  it("on the place page the card shows no photo (place-page photos need the author's consent)", () => {
    expect(renderToStaticMarkup(<TakeFeedCard take={TAKE} signedIn={false} now={NOW} />)).toContain("<img");
    expect(renderToStaticMarkup(<TakeFeedCard take={TAKE} signedIn={false} noPhoto now={NOW} />)).not.toContain("<img");
  });

  it("your own Take: chips count but cannot be tapped", () => {
    const html = renderToStaticMarkup(<TakeFeedCard take={{ ...TAKE, mine: true }} signedIn onReact={() => undefined} now={NOW} />);
    expect(html).toContain("disabled");
    expect(html).toContain("(your own Take)");
  });
});

describe("reactions", () => {
  it("everyday ones always; friends-only ones only once used, and then only to take back", () => {
    const chips = reactionChips({ ...TAKE, reactions: { counts: { want_to_go: 1 }, mine: [] } }, true);
    expect(chips.map((c) => c.kind)).toEqual(["yummy", "helpful", "want_to_go"]);
    expect(chips.find((c) => c.kind === "want_to_go")!.canTap).toBe(false);
    const mineOn = reactionChips({ ...TAKE, reactions: { counts: { want_to_go: 1 }, mine: ["want_to_go"] } }, true);
    expect(mineOn.find((c) => c.kind === "want_to_go")!.canTap).toBe(true);
  });

  it("nobody reacts signed out, to their own Take, or to one that is not live", () => {
    expect(reactionChips(TAKE, false).every((c) => !c.canTap)).toBe(true);
    expect(reactionChips({ ...TAKE, mine: true }, true).every((c) => !c.canTap)).toBe(true);
    expect(reactionChips({ ...TAKE, status: "hidden_pending" }, true).every((c) => !c.canTap)).toBe(true);
  });

  it("turning one on or off moves the count once", () => {
    const on = withReaction(TAKE, "helpful", true);
    expect(on.reactions).toEqual({ counts: { yummy: 2, helpful: 1 }, mine: ["helpful"] });
    expect(withReaction(on, "helpful", true)).toBe(on);
    expect(withReaction(on, "helpful", false).reactions).toEqual({ counts: { yummy: 2, helpful: 0 }, mine: [] });
  });
});

describe("one Take per place per 30 days (#28)", () => {
  const mine = (target: Take["target"], msAgo: number): Take => ({ ...TAKE, mine: true, target, createdAt: iso(msAgo) });

  it("finds your Take on this place from the last 30 days, with the day a new one opens", () => {
    const r = recentTakeOn([mine({ kind: "place", placeId: PLACE }, 3 * DAY)], { kind: "place", id: PLACE }, NOW);
    expect(r?.on).toBe("10 Dec");
    expect(r?.nextFrom).toBe("9 Jan");
  });

  it("older than 30 days, another place, or an event at the venue does not count (#28)", () => {
    expect(recentTakeOn([mine({ kind: "place", placeId: PLACE }, 31 * DAY)], { kind: "place", id: PLACE }, NOW)).toBeNull();
    expect(recentTakeOn([mine({ kind: "place", placeId: OTHER }, DAY)], { kind: "place", id: PLACE }, NOW)).toBeNull();
    expect(recentTakeOn([mine({ kind: "place", placeId: PLACE }, DAY)], { kind: "event", id: EVENT }, NOW)).toBeNull();
    expect(recentTakeOn([mine({ kind: "event", eventId: EVENT }, DAY)], { kind: "event", id: EVENT }, NOW)).not.toBeNull();
  });

  it("the composer says so and keeps Post off", () => {
    const recent = recentTakeOn([mine({ kind: "place", placeId: PLACE }, 3 * DAY)], { kind: "place", id: PLACE }, NOW)!;
    const view: ComposerViewState = {
      recent, name: "Sauti Lounge", from: "Place", d: EMPTY, quick: [], tagLabel: new Map(), groups: [], tagsFailed: false, crit: null, critFailed: false,
      showDetails: false, showTags: false, customTag: "", posting: false, error: null, why: `You can write a new Take here from ${recent.nextFrom}.`, discardAsk: false, photosFull: false,
    };
    const noop = () => undefined;
    const on: ComposerActions = {
      stars: noop, tag: noop, removeCustom: noop, addCustom: noop, customTag: noop, criterion: noop, text: noop, addPhotos: noop, removePhoto: noop,
      consent: noop, safety: noop, toggleDetails: noop, toggleTags: noop, post: noop, close: noop, keep: noop, drop: noop,
    };
    const html = renderToStaticMarkup(<ComposerView view={view} on={on} />);
    expect(html).toContain("You wrote a Take here on 10 Dec.");
    expect(html).toContain("write a new one from 9 Jan");
    expect(html).toContain(`href="/takes/${TAKE_ID}"`);
    expect(html).toMatch(/<button[^>]*disabled[^>]*>.*Post Take/);
    expect(html).toContain("No faces without their yes");
  });
});

describe("tag a dish (v3 `take-dish`)", () => {
  it("goes on the first photo and passes the API's schema", () => {
    const ready = (id: string) => ({ id, previewUrl: "blob:x", path: `${USER}/${id}.jpg`, state: "ready" as const });
    const body = createBody({ ...EMPTY, overall: 4, dish: "  Mbuzi   choma ", photos: [ready("a"), ready("b")], photoConsent: true }, { kind: "place", id: PLACE });
    expect(body.photos).toEqual([{ path: `${USER}/a.jpg`, dishTag: "Mbuzi choma" }, { path: `${USER}/b.jpg` }]);
    expect(contract.CreateTakeBody.parse(body).photos?.[0]?.dishTag).toBe("Mbuzi choma");
    expect(createBody({ ...EMPTY, overall: 4, dish: "Pilau" }, { kind: "place", id: PLACE }).photos).toBeUndefined();
  });
});

describe("feed pages", () => {
  it("Friends first; ?tab=yours opens yours", () => {
    expect(tabFrom(null)).toBe("friends");
    expect(tabFrom("yours")).toBe("yours");
    expect(tabFrom("near")).toBe("friends");
  });

  it("Friends shows only Takes from Seen; a place shows friends' live Takes, not yours", () => {
    const items = [
      { kind: "take", id: "a", take: TAKE, name: "Sauti Lounge", why: null },
      { kind: "visit", id: "b", name: "Kilele Grill" },
    ];
    expect(friendsTakes(items)).toEqual([{ id: "a", take: TAKE, where: "Sauti Lounge", why: null }]);
    expect(friendsOnPlace([TAKE, { ...TAKE, id: "x", mine: true }, { ...TAKE, id: "y", status: "removed" }]).map((t) => t.id)).toEqual([TAKE_ID]);
    expect(uniqueTargets([TAKE, TAKE, { ...TAKE, target: { kind: "event", eventId: EVENT } }])).toHaveLength(2);
  });

  it("each state has words and a way on (v3 `takes-empty`)", () => {
    expect(listState("friends", null, null)).toEqual({ kind: "loading" });
    expect(listState("friends", null, "We can't reach Plansy right now.").kind).toBe("error");
    const empty = listState("friends", [], null);
    expect(empty.kind === "empty" && empty.title).toBe("No Takes from friends yet");
    const cold = listState("friends", [], null, { coldStart: true });
    expect(cold.kind === "empty" && cold.action.href).toBe("/seen/find");
    const yours = listState("yours", [], null);
    expect(yours.kind === "empty" && yours.action.href).toBe("/search");
    const list = listState("yours", [{ id: "a", take: TAKE, where: null, why: null }], null, { more: true });
    expect(list.kind === "list" && list.more).toBe(true);
  });

  it("Me counts your Takes", () => {
    expect(takesCount(0, false)).toBe("0 Takes");
    expect(takesCount(1, false)).toBe("1 Take");
    expect(takesCount(50, true)).toBe("50+ Takes");
  });
});

describe("calls", () => {
  it("react sends PUT, take back sends DELETE, with the sign-in", async () => {
    const f = vi.fn(async (_url: string, _init?: RequestInit) => json(200, { counts: { helpful: 1 }, mine: ["helpful"] }));
    const c = takesCalls("http://api.test/", async () => "tok", "dev-1", f as unknown as typeof fetch);
    await c.react(TAKE_ID, "helpful", true);
    await c.react(TAKE_ID, "helpful", false);
    expect(f.mock.calls[0]![0]).toBe(`http://api.test/takes/${TAKE_ID}/reactions/helpful`);
    expect(f.mock.calls[0]![1]!.method).toBe("PUT");
    expect(f.mock.calls[1]![1]!.method).toBe("DELETE");
    expect((f.mock.calls[0]![1]!.headers as Record<string, string>).authorization).toBe("Bearer tok");
  });

  it("signed out, nothing is sent; a bad id never reaches the network", async () => {
    const f = vi.fn();
    const c = takesCalls("http://api.test", async () => null, "dev-1", f as unknown as typeof fetch);
    await expect(c.mine()).rejects.toMatchObject({ status: 401 });
    const signed = takesCalls("http://api.test", async () => "tok", "dev-1", f as unknown as typeof fetch);
    await expect(signed.react("not-an-id", "yummy", true)).rejects.toMatchObject({ status: 400 });
    expect(f).not.toHaveBeenCalled();
  });

  it("the server's words come through (the 30-day 409, say)", async () => {
    const f = vi.fn(async () => json(409, { error: { message: "Edit that one, or post a new one from 9 Jan." } }));
    const c = takesCalls("http://api.test", async () => "tok", "dev-1", f as unknown as typeof fetch);
    await expect(c.mine()).rejects.toThrow("Edit that one, or post a new one from 9 Jan.");
  });

  it("the Friends row is read only when it is a real number", async () => {
    const f = vi.fn(async () => json(200, { friends: { rating: 4.5, count: 3 } }));
    const c = takesCalls("http://api.test", async () => "tok", "dev-1", f as unknown as typeof fetch);
    expect(await c.friendsRow(PLACE)).toEqual({ rating: 4.5, count: 3 });
    const g = vi.fn(async () => json(200, { friends: null }));
    expect(await takesCalls("http://api.test", async () => "tok", "d", g as unknown as typeof fetch).friendsRow(PLACE)).toBeNull();
  });

  it("a card's place name is null when the place is gone or hidden", async () => {
    const f = vi.fn(async () => json(404, { error: { message: "Not found" } }));
    const c = takesCalls("http://api.test", async () => null, "d", f as unknown as typeof fetch);
    expect(await c.targetName({ kind: "place", placeId: PLACE })).toBeNull();
  });
});
