import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ApiCallError, TEST_NO_BOOKING } from "@tonightly/contracts";
import { buildCard, leaveState, morningAfter, phaseLine, phaseOf, whoLine, type NightCard, type NightPhase } from "../_night/card";
import { directionsUrl, googleCalendarUrl, rideLinks, sharePlanMessage, telUrl, whatsappToUrl } from "../_night/links";
import { loadMarks, loadNight, loadTravel, readSavedCard, saveCard, saveTravel, savedAgo, sendHere, sendHomeSafe } from "../_night/load";
import { EmptyBlock, LoadingState, NoAccess, ProblemBlock } from "../_night/parts";
import { NightView, type NightViewProps } from "../_night/NightView";
import { createTapGuard } from "../_night/tapGuard";
import { ACHIENG, END, ME, NAMES, OTIENO, PLAN, STRANGER, START, WANJIRU, makeWorld } from "./world";

const html = (el: React.ReactElement) => renderToStaticMarkup(el);
const text = (s: string) => s.replace(/<[^>]+>/g, " ").replace(/&#x27;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, "&").replace(/\s+/g, " ");

async function card(o: Parameters<typeof makeWorld>[0] = {}, as = ME): Promise<{ card: NightCard; world: ReturnType<typeof makeWorld> }> {
  const world = makeWorld(o);
  const r = await loadNight(world.api(as), PLAN, as);
  if (r.kind !== "ready") throw new Error(`expected a card, got ${r.kind}`);
  return { card: r.card, world };
}

function props(c: NightCard, now: number, over: Partial<NightViewProps> = {}): NightViewProps {
  return {
    card: c, now, phase: phaseOf(c, now), travelMin: null, onTravel: () => undefined, marks: null, marksError: null, onRetryMarks: () => undefined,
    onHere: () => undefined, hereBusy: false, onHomeSafe: () => undefined, homeSafeBusy: false, tapError: null, savedNote: null, ...over,
  };
}

describe("the night page shows the plan from the real route", () => {
  it("builds the card from the plan, the winning pitch and the place routes", async () => {
    const { card: c, world } = await card();
    expect(world.callsTo("getPlan")).toHaveLength(1);
    expect(world.callsTo("getResult")).toHaveLength(1);
    expect(world.callsTo("getPlace")).toHaveLength(1);
    expect(c.venue?.name).toBe("Saffron Yard");
    expect(c.venue?.address).toBe("12 Riverside Lane, Westlands");
    expect(c.title).toBe("Saturday dinner");
    expect(c.startMs).toBe(START);
    expect(c.endMs).toBe(END);
    expect(c.people.map((p) => p.name)).toEqual(["Amani", "Wanjiru", "Otieno", "Achieng"]);
    expect(c.people.find((p) => p.me)?.id).toBe(ME);
    expect(c.organiserName).toBe("Amani");
  });

  it("a real venue in the friends' test says it can't be booked, in place of asking you to call it", async () => {
    const { card: c, world } = await card({ status: "locked" });
    expect(text(html(<NightView {...props(c, START - 3 * 3600_000)} />))).toContain("message or call the venue yourself");
    // The API sends the note with the place or the event, and no number.
    const base = world.api(ME);
    for (const kind of ["place", "event"]) {
      const api = { ...base, call: async (name: string, req: unknown) => {
        if (name === "getEvent") return { event: { bookingNote: TEST_NO_BOOKING } };
        const r = (await base.call(name as "getPlace", req as never)) as unknown as { place: object; pitches: object[] };
        if (name === "getPlace") return { place: { ...r.place, phone: null, whatsapp: null, bookingNote: TEST_NO_BOOKING } };
        if (name === "listPitches" && kind === "event") return { pitches: r.pitches.map((p) => ({ ...p, placeId: null, eventId: "e1" })) };
        return r;
      } } as unknown as typeof base;
      const r = await loadNight(api, PLAN, ME);
      if (r.kind !== "ready") throw new Error(r.kind);
      const t = text(html(<NightView {...props(r.card, START - 3 * 3600_000)} />));
      expect(t, kind).toContain(TEST_NO_BOOKING);
      expect(t, kind).not.toMatch(/call the venue|message the venue/i);
      // A clash settled by hand: the note stays beside the booking words, and goes when the plan is off.
      const booked = text(html(<NightView {...props({ ...r.card, status: "booked" }, START - 3 * 3600_000)} />));
      expect(booked, kind).toContain("The table is booked");
      expect(booked, kind).toContain(TEST_NO_BOOKING);
      const off = text(html(<NightView {...props(r.card, START - 3 * 3600_000, { phase: "called_off" })} />));
      expect(off, kind).not.toContain(TEST_NO_BOOKING);
    }
  });

  it("draws where, when and who, with directions, ride links and Square up as plain links", async () => {
    const { card: c } = await card();
    const out = html(<NightView {...props(c, START - 3 * 3600_000)} />);
    const t = text(out);
    expect(t).toContain("Saffron Yard");
    expect(t).toContain("7pm");
    expect(t).toContain("3 going · 1 maybe");
    expect(t).toContain("12 Riverside Lane, Westlands");
    expect(out).toContain('href="/night/' + PLAN + '/square-up"');
    expect(out).toContain("https://www.google.com/maps/dir/?api=1&amp;destination=-1.2641%2C36.8029");
    expect(out).toContain("https://m.uber.com/ul/?action=setPickup");
    expect(out).toContain("tel:+254000000111");
    expect(out).toContain("https://wa.me/254000000222");
    // Every outside link opens in a new tab without handing over the opener.
    for (const m of out.matchAll(/<a [^>]*href="https?:\/\/[^"]*"[^>]*>/g)) expect(m[0]).toContain('rel="noopener noreferrer"');
  });

  it("a person who is not in the plan gets no plan data", async () => {
    const world = makeWorld();
    const r = await loadNight(world.api(STRANGER), PLAN, STRANGER);
    expect(r).toEqual({ kind: "no_access" });
    // Nothing about the plan was asked for after the 404, and the answer carries nothing from it.
    expect(world.log.map((l) => l.name)).toEqual(["getPlan"]);
    const shown = html(<NoAccess />);
    for (const secret of ["Saffron", "Saturday dinner", "Amani", "Wanjiru", "Riverside", "7pm"]) {
      expect(JSON.stringify(r)).not.toContain(secret);
      expect(shown).not.toContain(secret);
    }
    expect(text(shown)).toContain("We can't find that plan");
  });

  it("a plan that comes back without the person in it is dropped too (never shown from a stale or wrong answer)", async () => {
    const world = makeWorld();
    // The API says yes to the stranger's call (a bug upstream), but the plan lists no such member.
    const api = world.api(ME);
    const r = await loadNight({ call: ((n: string, q: never) => api.call(n as never, q)) as never }, PLAN, STRANGER);
    expect(r).toEqual({ kind: "no_access" });
  });

  it("a plan someone has left (403) is no access as well", async () => {
    const world = makeWorld();
    world.failNext("getPlan", new ApiCallError(403, "forbidden", "Not yours."));
    expect(await loadNight(world.api(ME), PLAN, ME)).toEqual({ kind: "no_access" });
  });
});

describe("each page has loading, empty, offline and error states", () => {
  it("loading", () => {
    const out = html(<LoadingState label="Opening your night…" />);
    expect(out).toContain('data-state="loading"');
    expect(out).toContain('aria-busy="true"');
    expect(text(out)).toContain("Opening your night");
    // M9-11: drawn in the page's own shape, not a spinner in the middle that the page then replaces.
    expect(out).toContain('class="nt-grid"');
    expect(out).toContain("tn-skel");
    expect(out).not.toContain("tn-spinner");
  });

  it("empty: the crew is still deciding, so there is no venue and no night yet", async () => {
    const { card: c, world } = await card({ status: "voting", noWinner: true });
    expect(c.venue).toBeNull();
    // No winner is asked for until the plan is decided, and the night routes are never called.
    expect(world.callsTo("getResult")).toHaveLength(0);
    const out = html(<NightView {...props(c, START - 86400_000)} />);
    expect(out).toContain('data-state="empty"');
    expect(text(out)).toContain("The crew is still deciding");
    expect(out).not.toContain("night-card");
    expect(out).not.toContain("Getting there");
  });

  it("empty block says what is missing and offers a way on", () => {
    const out = html(<EmptyBlock title="Nothing here yet" body="No night to show." />);
    expect(out).toContain('data-state="empty"');
  });

  it("offline: no connection is told apart from a broken server", async () => {
    const world = makeWorld();
    world.setOffline(true);
    const r = await loadNight(world.api(ME), PLAN, ME);
    expect(r).toMatchObject({ kind: "error", offline: true });
    const out = html(<ProblemBlock offline message={(r as { message: string }).message} onRetry={() => undefined} />);
    expect(out).toContain('data-state="offline"');
    expect(text(out)).toContain("You're offline");
    expect(text(out)).toContain("Check your connection");
    expect(out).toContain('role="alert"');
  });

  it("offline with a saved copy: the card still opens, says it is a saved copy and offers no live taps", async () => {
    const { card: c } = await card();
    const store = memoryStore();
    saveCard(c, START - 7200_000, store);
    const saved = readSavedCard(ME, PLAN, START - 3600_000, store);
    expect(saved?.card.venue?.name).toBe("Saffron Yard");
    expect(savedAgo(saved!.savedAt, START - 3600_000)).toBe("Saved 1 h ago");
    const now = START + 3600_000; // during the night
    const out = html(<NightView {...props(c, now, { savedNote: "Saved 1 h ago" })} />);
    expect(text(out)).toContain("No connection. This is the copy saved on this browser. Saved 1 h ago.");
    expect(out).not.toContain("We&#x27;re here");
    expect(out).not.toContain("home safe</span>");
    expect(text(out)).toContain("Saffron Yard");
  });

  it("a saved copy belongs to one person and one plan, and is dropped after a week", async () => {
    const { card: c } = await card();
    const store = memoryStore();
    saveCard(c, START, store);
    expect(readSavedCard(WANJIRU, PLAN, START, store)).toBeNull();
    expect(readSavedCard(ME, "55555555-0000-4000-8000-000000000000", START, store)).toBeNull();
    expect(readSavedCard(ME, PLAN, START + 8 * 86400_000, store)).toBeNull();
    store.setItem("tn.night.v1", "not json");
    expect(readSavedCard(ME, PLAN, START, store)).toBeNull();
    expect(readSavedCard(ME, PLAN, START, null)).toBeNull();
  });

  it("error: a failing server shows a plain message and one way to try again", async () => {
    const world = makeWorld();
    world.failNext("getPlan", new ApiCallError(500, "internal", "boom: stack trace here"));
    const r = await loadNight(world.api(ME), PLAN, ME);
    expect(r).toMatchObject({ kind: "error", offline: false });
    expect(JSON.stringify(r)).not.toContain("stack trace");
    const out = html(<ProblemBlock offline={false} message={(r as { message: string }).message} onRetry={() => undefined} />);
    expect(out).toContain('data-state="error"');
    expect(text(out)).toContain("We couldn't load this plan Your votes and plans are safe.");
    expect(text(out)).toContain("Try again");
  });

  it("the place page failing only costs the address and pin: the card still opens", async () => {
    const { card: c } = await card({ placeFails: true });
    expect(c.venue?.name).toBe("Saffron Yard");
    expect(c.venue?.address).toBeNull();
    const out = html(<NightView {...props(c, START - 3 * 3600_000)} />);
    expect(text(out)).toContain("No address listed yet");
  });

  it("who is here: a failed read says so and offers a retry, without hiding the card", async () => {
    const { card: c, world } = await card();
    world.failNext("getNight");
    const r = await loadMarks(world.api(ME), PLAN);
    expect(r.kind).toBe("error");
    const out = html(<NightView {...props(c, START + 1800_000, { marksError: (r as { message: string }).message })} />);
    expect(out).toContain('data-testid="marks-error"');
    expect(text(out)).toContain("Can't check who's here right now");
    expect(text(out)).toContain("Saffron Yard");
  });
});

describe("on the night: We're here and home safe, words only", () => {
  it("We're here sends one night route call and the crew sees it", async () => {
    const { world } = await card();
    const mine = await sendHere(world.api(ME), PLAN);
    expect(mine.ok).toBe(true);
    expect(world.callsTo("nightHere")).toHaveLength(1);
    // No place, coordinates or body go with the tap.
    expect(world.callsTo("nightHere")[0]!.req).toEqual({ params: { planId: PLAN } });
    const theirs = await loadMarks(world.api(WANJIRU), PLAN);
    expect(theirs.kind === "ok" && theirs.view.here.map((x) => x.userId)).toEqual([ME]);
    const out = html(<NightView {...props((await card()).card, START + 1800_000, { marks: theirs.kind === "ok" ? theirs.view : null })} />);
    // Amani is looking, so the crew list says "You".
    expect(text(out)).toContain("Here now: You");
  });

  it("the tap is offered only from two hours before, and not from a saved copy", async () => {
    const { card: c } = await card();
    const early = text(html(<NightView {...props(c, START - 5 * 3600_000)} />));
    expect(early).not.toContain("We're here");
    const soon = text(html(<NightView {...props(c, START - 3600_000)} />));
    expect(soon).toContain("We're here");
    const marked = text(html(<NightView {...props(c, START + 600_000, { marks: { planId: PLAN, here: [{ userId: ME, at: new Date(START).toISOString() }], homeSafe: [], went: { yes: 0, no: 0 }, me: { hereAt: new Date(START).toISOString(), homeSafeAt: null, went: null } } })} />));
    expect(marked).toContain("You're here. Your crew can see it.");
  });

  it("a failed tap says why and the same button tries again", async () => {
    const { world } = await card();
    world.failNext("nightHere");
    const bad = await sendHere(world.api(ME), PLAN);
    expect(bad).toEqual({ ok: false, message: "That didn't work on our side. Try again in a moment." });
    expect((await sendHere(world.api(ME), PLAN)).ok).toBe(true);
    world.setOffline(true);
    const off = await sendHere(world.api(ME), PLAN);
    expect(off.ok === false && off.message).toContain("Check your connection");
  });

  it("I'm home safe sends words only; the crew then sees it", async () => {
    const { card: c, world } = await card();
    expect((await sendHomeSafe(world.api(WANJIRU), PLAN)).ok).toBe(true);
    expect(world.callsTo("nightHomeSafe")[0]!.req).toEqual({ params: { planId: PLAN } });
    const view = await loadMarks(world.api(ME), PLAN);
    const out = html(<NightView {...props(c, END + 3600_000, { marks: view.kind === "ok" ? view.view : null })} />);
    expect(text(out)).toContain("Home safe: Wanjiru");
    expect(text(out)).toContain("I'm home safe");
  });

  it("a double click on We're here sends one call", async () => {
    const { world } = await card();
    const guard = createTapGuard();
    const send = () => guard.run("here", () => sendHere(world.api(ME), PLAN));
    // Two clicks in the same moment, before the first answer is back.
    const [first, second] = await Promise.all([send(), send()]);
    expect(first?.ok).toBe(true);
    expect(second).toBeNull();
    expect(world.callsTo("nightHere")).toHaveLength(1);
  });

  it("a double click on I'm home safe sends one call", async () => {
    const { world } = await card();
    const guard = createTapGuard();
    const send = () => guard.run("homeSafe", () => sendHomeSafe(world.api(WANJIRU), PLAN));
    const [first, second] = await Promise.all([send(), send()]);
    expect(first?.ok).toBe(true);
    expect(second).toBeNull();
    expect(world.callsTo("nightHomeSafe")).toHaveLength(1);
  });

  it("after a failed call the button can be tapped again", async () => {
    const { world } = await card();
    const guard = createTapGuard();
    world.failNext("nightHere");
    const bad = await guard.run("here", () => sendHere(world.api(ME), PLAN));
    expect(bad?.ok).toBe(false);
    expect(guard.busy("here")).toBe(false);
    const again = await guard.run("here", () => sendHere(world.api(ME), PLAN));
    expect(again?.ok).toBe(true);
    expect(world.callsTo("nightHere")).toHaveLength(2);
    // A send that throws also frees the button.
    await expect(guard.run("here", () => Promise.reject(new Error("boom")))).rejects.toThrow("boom");
    expect(guard.busy("here")).toBe(false);
  });

  it("the two buttons do not block each other", async () => {
    const { world } = await card();
    const guard = createTapGuard();
    const [a, b] = await Promise.all([
      guard.run("here", () => sendHere(world.api(ME), PLAN)),
      guard.run("homeSafe", () => sendHomeSafe(world.api(ME), PLAN)),
    ]);
    expect(a?.ok && b?.ok).toBe(true);
    expect(world.callsTo("nightHere")).toHaveLength(1);
    expect(world.callsTo("nightHomeSafe")).toHaveLength(1);
  });

  it("an error from the tap shows in the card and the page is still there", async () => {
    const { card: c } = await card();
    const out = html(<NightView {...props(c, START + 600_000, { tapError: "That didn't work on our side. Try again in a moment." })} />);
    expect(text(out)).toContain("That didn't work on our side");
    expect(text(out)).toContain("We're here");
  });
});

describe("phases and leave now, at a set time", () => {
  const phaseAt = async (now: number) => { const { card: c } = await card(); return phaseOf(c, now); };
  const cases: Array<[string, number, NightPhase]> = [
    ["three days before", START - 3 * 86400_000, "ahead"],
    ["the morning of", Date.parse("2026-12-05T08:00:00+03:00"), "today"],
    ["90 minutes before", START - 90 * 60_000, "soon"],
    ["at the start", START, "on"],
    ["one minute before the end", END - 60_000, "on"],
    ["right after the end", END + 60_000, "after"],
    ["5am the next morning", Date.parse("2026-12-06T05:00:00+03:00"), "after"],
    ["6am the next morning", Date.parse("2026-12-06T06:00:00+03:00"), "morning"],
    ["midnight after that", Date.parse("2026-12-07T00:00:00+03:00"), "past"],
  ];
  for (const [label, at, phase] of cases) it(`${label}: ${phase}`, async () => expect(await phaseAt(at)).toBe(phase));

  it("called off and not decided", async () => {
    expect(phaseOf((await card({ status: "cancelled" })).card, START)).toBe("called_off");
    expect(phaseOf((await card({ status: "expired" })).card, START)).toBe("called_off");
    expect(phaseOf((await card({ status: "voting", noWinner: true })).card, START)).toBe("not_decided");
  });

  it("a night that ends after midnight has its morning after the same day", () => {
    const end = Date.parse("2026-12-06T02:00:00+03:00");
    expect(morningAfter(end).morning).toBe(Date.parse("2026-12-06T06:00:00+03:00"));
  });

  it("leave now follows the trip time the person picked (45 minutes until they do)", async () => {
    const { card: c } = await card();
    // 30 min before the start: with the default 45 it is already time to go.
    const at = START - 30 * 60_000;
    expect(leaveState(c, null, at)).toMatchObject({ kind: "now", startsInMs: 30 * 60_000 });
    expect(phaseLine(c, "soon", at, null)).toEqual({ text: "Leave now. Starts in 30 min.", leaveNow: true });
    // With a 20 minute trip the same moment is still ten minutes early.
    expect(leaveState(c, 20, at)).toMatchObject({ kind: "later", inMs: 10 * 60_000 });
    expect(phaseLine(c, "soon", at, 20)?.text).toBe("Leave in about 10 min, at 6:40pm, to be there on time");
    // With a 90 minute trip, 100 minutes out, it is still later; at 60 minutes out it is time.
    expect(leaveState(c, 90, START - 100 * 60_000)).toMatchObject({ kind: "later" });
    expect(leaveState(c, 90, START - 60 * 60_000)).toMatchObject({ kind: "now" });
    expect(leaveState(c, 20, START)).toEqual({ kind: "started" });
    expect(leaveState({ startMs: null }, null, at)).toBeNull();
  });

  it("the Leave now button shows only when it is time, and goes to the venue's directions", async () => {
    const { card: c } = await card();
    const early = html(<NightView {...props(c, START - 100 * 60_000)} />);
    expect(text(early)).toContain("Leave in about");
    expect(text(early)).not.toContain("Leave now: directions");
    const out = html(<NightView {...props(c, START - 30 * 60_000)} />);
    expect(text(out)).toContain("Leave now: directions");
    expect(out).toContain("https://www.google.com/maps/dir/");
  });

  it("the trip time picked is kept for this person and plan", () => {
    const store = memoryStore();
    saveTravel(ME, PLAN, 20, store);
    expect(loadTravel(ME, PLAN, store)).toBe(20);
    expect(loadTravel(WANJIRU, PLAN, store)).toBeNull();
    store.setItem("tn.night.travel.v1", "{{");
    expect(loadTravel(ME, PLAN, store)).toBeNull();
  });

  it("the phase line names who is asked for what", async () => {
    const { card: c } = await card();
    expect(phaseLine(c, "ahead", START - 2 * 86400_000, null)?.text).toBe("Starts in 2 days");
    expect(phaseLine(c, "on", START, null)?.text).toBe("It's on now. Have a good one.");
    // The night is on until 6am: only then is it a wrap. A guessed end is never said.
    expect(phaseLine(c, "after", END + 1, null)?.text).toBe("The planned end has passed. Get home safe.");
    expect(phaseLine({ ...c, endKnown: false }, "after", END + 1, null)?.text).toBe("It's on now. Have a good one.");
    expect(phaseLine(c, "morning", END + 10 * 3600_000, null)?.text).toBe("That's a wrap.");
    expect(phaseLine(c, "called_off", START, null)?.text).toBe("This plan was called off.");
  });
});

describe("links are plain links to other apps, never a paid service", () => {
  const v = { name: "Saffron Yard", address: "12 Riverside Lane, Westlands", lat: -1.2641, lng: 36.8029 };
  it("directions", () => {
    expect(directionsUrl(v)).toBe("https://www.google.com/maps/dir/?api=1&destination=-1.2641%2C36.8029");
    expect(directionsUrl(v, "apple")).toBe("https://maps.apple.com/?daddr=-1.2641%2C36.8029&q=Saffron%20Yard");
    // No pin: the map searches by name and address.
    expect(directionsUrl({ ...v, lat: null, lng: null })).toContain(encodeURIComponent("Saffron Yard, 12 Riverside Lane, Westlands"));
  });
  it("rides", () => {
    const [uber, bolt, little] = rideLinks(v);
    expect(uber!.url).toBe("https://m.uber.com/ul/?action=setPickup&pickup=my_location&dropoff[latitude]=-1.2641&dropoff[longitude]=36.8029&dropoff[nickname]=Saffron%20Yard");
    expect(uber!.fillsDropOff).toBe(true);
    expect(bolt!.fillsDropOff).toBe(false);
    expect(little!.url).toBe("https://little.africa/");
    expect(rideLinks({ ...v, lat: null, lng: null })[0]!.fillsDropOff).toBe(false);
    for (const r of rideLinks(v)) expect(new URL(r.url).protocol).toBe("https:");
  });
  it("ride links match the phone's: same links going, a plain open of each app going home", () => {
    // The phone's rideLinks (apps/mobile/src/features/night/logic/links.ts) gives these exact links.
    const going = rideLinks(v).map((r) => [r.key, r.label, r.url, r.fillsDropOff]);
    expect(going).toEqual([
      ["uber", "Uber", "https://m.uber.com/ul/?action=setPickup&pickup=my_location&dropoff[latitude]=-1.2641&dropoff[longitude]=36.8029&dropoff[nickname]=Saffron%20Yard", true],
      ["bolt", "Bolt", "https://bolt.eu/", false],
      ["little", "Little", "https://little.africa/", false],
    ]);
    const home = rideLinks(v, { home: true });
    expect(home[0]!.url).toBe("https://m.uber.com/ul/?action=setPickup&pickup=my_location");
    expect(home.map((r) => r.fillsDropOff)).toEqual([false, false, false]);
    expect(rideLinks(null).map((r) => r.key)).toEqual(["uber", "bolt", "little"]);
  });
  it("ride links match the phone's: Bolt and Little carry no unpublished parameters, and say so", () => {
    // Same pins as the phone's ride-links test: no search string, no venue pin, honest fillsDropOff.
    const [, bolt, little] = rideLinks(v);
    expect(bolt!.url).toBe("https://bolt.eu/");
    expect(little!.url).toBe("https://little.africa/");
    for (const r of [bolt!, little!]) {
      expect(new URL(r.url).search).toBe("");
      expect(r.url).not.toContain(String(v.lat));
      expect(r.url).not.toContain(encodeURIComponent(v.name));
      expect(r.fillsDropOff).toBe(false);
    }
    for (const links of [rideLinks(v), rideLinks(null), rideLinks(v, { home: true }), rideLinks({ ...v, lat: null, lng: null })]) {
      expect(links.map((r) => r.key)).toEqual(["uber", "bolt", "little"]);
    }
  });
  it("calls, WhatsApp, calendar", async () => {
    expect(telUrl("+254 (0)00 000 111")).toBe("tel:+254000000111");
    expect(whatsappToUrl("+254000000222", "Hi there")).toBe("https://wa.me/254000000222?text=Hi%20there");
    const { card: c } = await card();
    const cal = new URL(googleCalendarUrl(c)!);
    expect(cal.host).toBe("calendar.google.com");
    expect(cal.searchParams.get("dates")).toBe("20261205T160000Z/20261205T190000Z");
    expect(cal.searchParams.get("text")).toBe("Saturday dinner at Saffron Yard");
    expect(googleCalendarUrl({ ...c, startMs: null })).toBeNull();
  });
  it("share my plan has the place, time, a head count and a pin: no live location", async () => {
    const { card: c } = await card();
    const msg = sharePlanMessage(c, "Amani");
    expect(msg).toContain("Amani is at Saffron Yard, 12 Riverside Lane, Westlands on Sat 5 Dec from 7pm until about 10pm with 2 friends.");
    expect(msg).toContain("https://www.google.com/maps/search/?api=1&query=-1.2641%2C36.8029");
    expect(msg).toContain("Sent from Plansy so you know where I'll be.");
    // No end known: none is printed (U51).
    expect(sharePlanMessage({ ...c, endKnown: false }, "Amani")).toContain("from 7pm with 2 friends.");
    expect(msg).not.toMatch(/phone|\+254/i);
  });
  it("directions and ride links add no money step", async () => {
    const { card: c } = await card();
    const out = html(<NightView {...props(c, START - 3600_000)} />);
    expect(out).not.toMatch(/mpesa|stk|daraja|card number|\bpin\b/i);
  });
});

describe("the card carries nothing private", () => {
  it("holds names the group already sees, and only the venue's own public numbers", async () => {
    const { card: c } = await card();
    expect(Object.keys(c.people[0]!).sort()).toEqual(["guest", "id", "me", "name", "organiser", "state"]);
    expect(Object.keys(c.venue!).sort()).toEqual(["address", "credits", "eventId", "lat", "lng", "name", "phone", "placeId", "whatsapp"]);
    // The only numbers in it are the venue's.
    expect([...JSON.stringify(c).matchAll(/\+254\d+/g)].map((m) => m[0]).sort()).toEqual(["+254000000111", "+254000000222"]);
  });
});

function memoryStore() {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
}
void OTIENO; void ACHIENG; void NAMES;

describe("pf20-fix2: an event that is off, and guests in the count", () => {
  const at = START - 40 * 60_000;

  it("an event shows its status, and nobody is told to leave for one that is off", async () => {
    const { card: c } = await card();
    for (const [eventStatus, word] of [["cancelled", "Cancelled"], ["postponed", "Postponed"]] as const) {
      const out = text(html(<NightView {...props({ ...c, eventStatus }, at)} />));
      expect(out).toContain(`${word}. The event page says so now.`);
      expect(out).not.toMatch(/Leave now|Leave in about|How long to get there/);
      expect(phaseLine({ ...c, eventStatus }, "on", START + 1, null)).toBeNull();
    }
    expect(text(html(<NightView {...props({ ...c, eventStatus: "scheduled" }, at)} />))).toContain("Leave now");
  });

  it("the card takes the event's status from the winning pitch, and the coming count from the plan", async () => {
    const world = makeWorld();
    const api = world.api(ME);
    const plan = (await api.call("getPlan", { params: { planId: PLAN } })).plan;
    const [pitch] = (await api.call("listPitches", { params: { planId: PLAN } })).pitches;
    const winner = { ...pitch!, eventId: "77777777-7777-4777-8777-777777777777", placeId: null, target: { ...pitch!.target!, eventStatus: "cancelled" } };
    const c = buildCard({ plan: { ...plan, coming: { count: 9, maybe: 0, setByHand: false, names: [] } }, winner, place: null, myId: ME });
    expect(c.eventStatus).toBe("cancelled");
    expect(whoLine(c)).toContain("9 going");
  });
});

describe("walk 4: the table's time, and a place that closes after the decision", () => {
  const at = START - 40 * 60_000;

  it("a booked plan gives the table's time and says it is booked, with no word about booking it yourself", async () => {
    const { card: c } = await card({ status: "booked" });
    expect(c.timeFrom).toBe("booking");
    const page = html(<NightView {...props(c, at)} />);
    expect(text(page)).toContain("Booked for");
    expect(text(page)).toContain("The table is booked for 7pm.");
    expect(text(page)).not.toMatch(/From 7pm|To book from here/);
    expect(page).toContain(`href="/plans/${PLAN}/booking"`);
  });

  it("a plan still being booked says no table is confirmed yet; one with no booking says how", async () => {
    const asked = text(html(<NightView {...props((await card({ status: "booking" })).card, at)} />));
    expect(asked).toContain("No table is confirmed yet.");
    expect(asked).toContain("From 7pm");
    expect(text(html(<NightView {...props((await card({ status: "locked" })).card, at)} />))).toContain("No table is booked.");
  });

  it("a closed place is said in words, and nobody is told to leave for it", async () => {
    for (const [placeStatus, word] of [["closed_temporarily", "closed for now"], ["closed_permanently", "closed for good"]] as const) {
      const { card: c } = await card({ placeStatus });
      expect(c.placeStatus).toBe(placeStatus);
      const out = text(html(<NightView {...props(c, at)} />));
      expect(out).toContain(`We have Saffron Yard as ${word}.`);
      expect(out).not.toMatch(/Leave now|Leave in about|How long to get there|Uber to/);
    }
    const open = text(html(<NightView {...props((await card()).card, at)} />));
    expect(open).not.toMatch(/closed for/);
    expect(open).toContain("Leave now");
  });

  it("the closed word stays when the place page can't be read, and goes once the night is over", async () => {
    const { card: c } = await card({ placeStatus: "closed_permanently", placeFails: true });
    expect(text(html(<NightView {...props(c, at)} />))).toContain("closed for good");
    expect(text(html(<NightView {...props(c, END + 60_000)} />))).not.toContain("closed for good");
  });
});
