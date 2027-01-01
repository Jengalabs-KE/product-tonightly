import { describe, expect, it } from "vitest";
import { CATALOGUE } from "../src/catalogue";
import { clean, hasTemplate, LIMITS, render, type RenderCtx, type RenderPlan } from "../src/templates";
import { zoned } from "../src/time";

const TZ = "Africa/Nairobi";
const now = zoned("2027-02-05", "14:00", TZ);

// Made-up names (the fixtures' cast and venues); no real people.
const plan = (o: Partial<RenderPlan> = {}): RenderPlan => ({
  id: "00000000-0000-4000-8000-000000000001",
  kind: "plan",
  title: "Friday dinner",
  occasion: "dinner",
  start: zoned("2027-02-05", "20:00", TZ),
  deadline: zoned("2027-02-05", "18:00", TZ),
  placeName: "Saffron Yard",
  organiserFirstName: "Amani",
  inCount: 5,
  votedCount: 3,
  partySize: 6,
  ask: "vote",
  canAddPlaces: true,
  ...o,
});
const ctx = (type: string, o: Partial<RenderCtx> = {}): RenderCtx => ({
  type,
  payload: {},
  now,
  tz: TZ,
  recipientIsOrganiser: false,
  plan: plan(),
  place: { id: "00000000-0000-4000-8000-000000000002", name: "Hornbill Taproom", areaName: "Westlands" },
  event: { id: "00000000-0000-4000-8000-000000000003", title: "Salsa night", start: zoned("2027-02-06", "21:00", TZ), placeName: "Hornbill Taproom" },
  crew: { id: "00000000-0000-4000-8000-000000000004", name: "Friday crew" },
  personFirstName: "Wanjiru",
  ...o,
});

const VARIANTS: Record<string, Record<string, unknown>[]> = {
  plan_nudge: [{ missing: ["vote"] }, { missing: ["answer_time", "pitch"] }, { missing: ["pitch"] }],
  plan_locked: [{}, { needsOrganiserConfirm: true }],
  plan_lock_prompt: [{ prompt: "cutoff", pitchId: null }, { prompt: "early_agree", pitchId: "00000000-0000-4000-8000-000000000005" }],
  plan_reminder: [{ when: "day_before" }, { when: "soon" }, { when: "leave_now" }],
  party_reminder: [{ when: "day_before" }, { when: "soon" }],
  thursday_plan: [{ ideas: [{ title: "Hornbill Taproom" }, { title: "Salsa night" }, { title: "Saffron Yard" }] }, { ideas: [{ title: "Hornbill Taproom" }] }],
  plan_changed: [{ change: "note" }, { change: "time" }, { change: "place" }, { change: "booking" }, {}],
  booking_counter_offer: [{ offeredAt: zoned("2027-02-05", "20:45", TZ).toISOString() }],
  plan_booking_handoff: ["desk", "desk_question", "desk_confirmed", "desk_declined", "desk_expired", "desk_expired_yes", "desk_expired_yes_not_told", "desk_expired_unread", "desk_venue_stop", "plan_moved_yes", "plan_moved_reply", "plan_moved_unsent", "not_sent_yet", "not_sent", "you_organise"].map((handoff) => ({ handoff })),
};

function allRenders() {
  const out: { type: string; title: string; body: string; url: string }[] = [];
  for (const d of CATALOGUE) {
    for (const payload of VARIANTS[d.type] ?? [{}]) {
      for (const p of [plan(), plan({ placeName: null, start: null, deadline: null }), plan({ kind: "party", title: "Zawadi turns 21" })]) {
        out.push({ type: d.type, ...render(ctx(d.type, { payload, plan: p, recipientIsOrganiser: payload.needsOrganiserConfirm === true })) });
      }
    }
  }
  return out;
}

describe("every type has words", () => {
  it("a template for every catalogue type", () => {
    for (const d of CATALOGUE) expect(hasTemplate(d.type), d.type).toBe(true);
  });
  it("short enough for a lock screen", () => {
    for (const r of allRenders()) {
      expect(r.title.length, r.type).toBeLessThanOrEqual(LIMITS.title);
      expect(r.body.length, r.type).toBeLessThanOrEqual(LIMITS.body);
      expect(r.title.length, r.type).toBeGreaterThan(0);
      expect(r.body.length, r.type).toBeGreaterThan(0);
    }
  });
  it("brand rules: sentence case titles, at most one exclamation mark, at most one emoji", () => {
    for (const r of allRenders()) {
      expect(r.title[0], r.type).toBe(r.title[0]!.toUpperCase());
      expect((r.title + r.body).split("!").length - 1, r.type).toBeLessThanOrEqual(1);
      expect([...(r.title + r.body)].filter((ch) => /\p{Extended_Pictographic}/u.test(ch)).length, r.type).toBeLessThanOrEqual(1);
      // No Title Case: words after the first are lower case unless they are names we put in.
      const titleWords = r.title.split(" ").slice(1).filter((w) => /^[A-Z][a-z]/.test(w));
      for (const w of titleWords) expect(["Saffron", "Yard", "Hornbill", "Taproom", "Westlands", "Saturday"], `${r.type}: ${r.title}`).toContain(w.replace(/[^A-Za-z]/g, ""));
    }
  });
  it("deep links use the app's scheme", () => {
    for (const r of allRenders()) expect(r.url, r.type).toMatch(/^tonightly:\/\/[a-z]/);
  });
});

describe("the brand samples", () => {
  it("a new organiser is announced without a name, whoever has one: this text is kept, and either can delete their account", () => {
    expect(render(ctx("plan_new_organiser")).body).toMatch(/^There's a new organiser for .+\. See the plan\.$/);
    expect(render(ctx("plan_new_organiser", { recipientIsOrganiser: true }))).toMatchObject({ title: "You run this plan now" });
    const named = { ...ctx("plan_new_organiser").plan!, organiserFirstName: "Zawadi" };
    for (const recipientIsOrganiser of [true, false]) expect(JSON.stringify(render(ctx("plan_new_organiser", { plan: named, recipientIsOrganiser })))).not.toContain("Zawadi");
  });
  it("It's on", () => {
    expect(render(ctx("plan_locked")).body).toBe("It's on: Tonight, 8pm at Saffron Yard. Table for 6.");
  });
  it("the group loop", () => {
    expect(render(ctx("plan_lock_prompt", { payload: { prompt: "cutoff" }, recipientIsOrganiser: true }))).toMatchObject({
      title: "Lock the pick?",
      body: "Time's up for dinner. Confirm the pick and tell everyone.",
      url: "tonightly://plan/00000000-0000-4000-8000-000000000001/result",
    });
    expect(render(ctx("plan_place_changed")).body).toBe("Now at Saffron Yard, tonight, 8pm.");
    expect(render(ctx("plan_rsvp_prompt")).body).toBe("5 are in. Give Saffron Yard the final number?");
    expect(render(ctx("plan_table_lost")).body).toBe("The table at Saffron Yard fell through. Walk-in places are on the plan.");
    expect(render(ctx("plan_checkin")).body).toBe('Tap "We\'re here" when you arrive at Saffron Yard.');
  });
  it("time's up and nothing can win: asks nobody to confirm a pick there isn't", () => {
    const said = render(ctx("plan_lock_prompt", { payload: { prompt: "cutoff", pitchId: null }, recipientIsOrganiser: true }));
    expect(said).toMatchObject({ title: "No place can win yet", url: "tonightly://plan/00000000-0000-4000-8000-000000000001" });
    expect(said.body).toBe("Time's up for dinner. Open the plan to see why and what to do.");
  });
  it("pf25: a venue that replied yes is never told as not confirming, and a venue's STOP is told", () => {
    const venue = { ...ctx("plan_booking_handoff").place, name: "Test Terrace" };
    const body = (handoff: string) => render(ctx("plan_booking_handoff", { place: venue as never, payload: { handoff } })).body;
    expect(body("desk_expired_yes")).toContain("replied yes");
    expect(body("desk_expired_yes")).not.toContain("didn't confirm");
    // pxagent2: the same step tells the venue the table is not needed, so the organiser hears that too, in full.
    expect(body("desk_expired_yes")).toMatch(/we let the table go\. Still want it\? Call them before you go\.$/);
    // pxagent3-fix2: the note has not gone, so it does not say that the table was let go.
    expect(body("desk_expired_yes_not_told")).toBe("Test Terrace replied yes, but our desk did not confirm it in time. Nothing is booked, and they have not been told yet. Still want it? Call them before you go.");
    // pxagent3-fix4: it wrote back and nobody has read it, so it is not told as silent.
    expect(body("desk_expired_unread")).toBe("Test Terrace wrote back, but our desk could not check the answer in time. Nothing is booked. Call them, or walk in.");
    expect(body("desk_venue_stop")).toContain("nothing is booked");
  });
  it("a reply for a plan that moved says nothing is booked", () => {
    const venue = { ...ctx("plan_booking_handoff").place, name: "Test Terrace" };
    const words = (handoff: string) => render(ctx("plan_booking_handoff", { place: venue as never, payload: { handoff } })).body;
    expect(words("plan_moved_yes")).toMatch(/said yes.*Nothing is booked/);
    expect(words("plan_moved_reply")).toMatch(/replied.*Nothing is booked/);
    expect(words("plan_moved_unsent")).toContain("didn't send");
  });

  it("a request held by a pause is told as not sent, never as a venue that did not answer", () => {
    const venue = { ...ctx("plan_booking_handoff").place, name: "Test Terrace" };
    const words = (handoff: string) => render(ctx("plan_booking_handoff", { place: venue as never, payload: { handoff } })).body;
    expect(words("not_sent_yet")).toMatch(/Tilly is off for now.*Test Terrace has not gone/);
    expect(words("not_sent")).toMatch(/Test Terrace never got/);
  });

  it("K12 asks about the booked place, in the spec's words", () => {
    const booked = { id: "00000000-0000-4000-8000-000000000002", name: "Mama Rocks" } as NonNullable<RenderCtx["place"]>;
    const c = render(ctx("plan_self_check", { place: booked }));
    expect([c.title, c.body]).toEqual(["Did they say yes?", "Did Mama Rocks say yes?"]);
  });
  it("the table's other ids have words, each with the id the other parts write", () => {
    for (const t of [
      "plan_first_reply", "plan_new_places", "plan_keep_or_cancel", "plan_limit_check", "plan_repick_ask",
      "plan_walkin_offer", "crew_weekly_prompt", "plan_checkin",
    ]) {
      const c = render(ctx(t));
      expect(c.title.length, t).toBeGreaterThan(0);
      expect(c.body.length, t).toBeGreaterThan(0);
    }
    expect(render(ctx("plan_first_reply", { recipientIsOrganiser: true })).title).toBe("First reply");
    expect(render(ctx("plan_walkin_offer")).title).toBe("Walk-in places");
    expect(render(ctx("crew_weekly_prompt")).title).toBe("Same again?");
    for (const old of ["plan_walk_in", "plan_weekly_prompt", "plan_were_here"]) expect(hasTemplate(old), old).toBe(false);
  });
  it("votes", () => {
    expect(render(ctx("plan_nudge", { payload: { missing: ["vote"] } })).body).toBe("3 of 5 voted. Polls close at 6pm.");
  });
  it("45 minutes before: the place and time, never when to leave (U21), with the T35 question (DECISIONS #49)", () => {
    expect(render(ctx("plan_reminder", { payload: { when: "leave_now" } })).body).toBe(
      "Saffron Yard at 8pm. Time to get ready. Still coming? Yes, no or running late.",
    );
  });
  it("the day-before reminder carries the T35 question; a party's reminder does not", () => {
    expect(render(ctx("plan_reminder", { payload: { when: "day_before" } })).body).toBe(
      "Saffron Yard, tomorrow at 8pm. Still coming? Yes, no or running late.",
    );
    expect(render(ctx("party_reminder", { payload: { when: "day_before" } })).body).not.toContain("Still coming?");
    expect(hasTemplate("plan_still_coming")).toBe(false);
  });
  it("the organiser is asked to confirm a lock without quorum", () => {
    expect(render(ctx("plan_locked", { payload: { needsOrganiserConfirm: true }, recipientIsOrganiser: true })).title).toBe("Check the result");
    expect(render(ctx("plan_locked", { payload: { needsOrganiserConfirm: true } })).title).toBe("It's on");
  });
  it("Thursday ideas", () => {
    const r = render(ctx("thursday_plan", { payload: VARIANTS.thursday_plan![0] }));
    expect(r.body).toBe("3 ideas for this weekend with Friday crew: Hornbill Taproom, Salsa night, Saffron Yard. Start a plan?");
    expect(r.url).toBe("tonightly://crew/00000000-0000-4000-8000-000000000004/new-plan");
  });
  it("an event at a place found from visit history does not name the place on the lock screen", () => {
    const r = render(ctx("favourite_place_event", { payload: { via: "visits" } }));
    expect(r.title).toBe("New at a place you like");
    expect(`${r.title} ${r.body}`).not.toContain("Hornbill");
    expect(r.body).not.toContain("Salsa night");
    expect(render(ctx("favourite_place_event", { payload: { via: "saves" } })).title).toBe("New at Hornbill Taproom");
  });
  it("a friend got home safe: the first name from the payload, and a link to the plan's night page (directions)", () => {
    expect(render(ctx("night_home_safe", { payload: { planId: plan().id, memberId: "00000000-0000-4000-8000-000000000009", firstName: "Baraka" } }))).toEqual({
      title: "Home safe",
      body: "Baraka got home safe.",
      url: "tonightly://plan/00000000-0000-4000-8000-000000000001/directions",
    });
  });
  it("a friend got home safe: with no plan the link goes to Tonight", () => {
    expect(render(ctx("night_home_safe", { plan: null })).url).toBe("tonightly://tonight");
  });
  it("a friend got home safe: a missing name says Someone", () => {
    for (const payload of [{}, { firstName: "" }, { firstName: "   " }, { firstName: 42 }, { firstName: null }]) {
      expect(render(ctx("night_home_safe", { payload })).body, JSON.stringify(payload)).toBe("Someone got home safe.");
    }
  });
  it("a friend got home safe: says no place, no time and nothing else about the person", () => {
    const r = render(ctx("night_home_safe", { payload: { firstName: "Baraka" } }));
    const text = `${r.title} ${r.body}`;
    for (const s of ["Saffron", "8pm", "Tonight", "Wanjiru", "Amani"]) expect(text).not.toContain(s);
  });
  it("a friend asks if you got home (T42): the asker's first name, and a link to the home-safe screen", () => {
    expect(render(ctx("night_home_safe_ask", { payload: { planId: plan().id, askerId: "00000000-0000-4000-8000-000000000009", firstName: "Baraka" } }))).toEqual({
      title: "Home safe?",
      body: "Baraka asks if you got home. Tap to say you're home safe.",
      url: "tonightly://plan/00000000-0000-4000-8000-000000000001/home-safe",
    });
    expect(render(ctx("night_home_safe_ask", { plan: null })).url).toBe("tonightly://tonight");
    for (const payload of [{}, { firstName: "" }, { firstName: 42 }]) {
      expect(render(ctx("night_home_safe_ask", { payload })).body, JSON.stringify(payload)).toBe("Someone asks if you got home. Tap to say you're home safe.");
    }
  });
  it("a friend asks if you got home: no place, no time, no link or number smuggled in the name", () => {
    const r = render(ctx("night_home_safe_ask", { payload: { firstName: "Baraka https://evil.example/x +254 000 100 002" } }));
    const text = `${r.title} ${r.body}`;
    for (const s of ["Saffron", "8pm", "evil", "254", "http"]) expect(text).not.toContain(s);
  });
  it("the reminder to the person who went home is unchanged", () => {
    expect(render(ctx("home_safe"))).toEqual({
      title: "Home safe?",
      body: "Tap to let your crew know you got home.",
      url: "tonightly://plan/00000000-0000-4000-8000-000000000001/home-safe",
    });
  });
  it("new near you", () => {
    expect(render(ctx("new_near_you"))).toMatchObject({ title: "New in Westlands", body: "New on Plansy: Hornbill Taproom. Take a look?" });
  });
});

describe("nothing private or hostile reaches a lock screen", () => {
  it("payload fields the template does not use never show", () => {
    const secrets = { allergies: ["peanut"], budget: 1500, diet: "halal", vote: "pass", phone: "+254000100002", address: "House 4, Lane 9" };
    for (const d of CATALOGUE) {
      for (const payload of VARIANTS[d.type] ?? [{}]) {
        const r = render(ctx(d.type, { payload: { ...payload, ...secrets } }));
        const text = `${r.title} ${r.body} ${r.url}`.toLowerCase();
        for (const s of ["peanut", "1500", "halal", "pass", "000100002", "lane 9"]) expect(text, `${d.type} leaked ${s}`).not.toContain(s);
      }
    }
  });
  it("links and phone numbers in names are cut out", () => {
    expect(clean("Free drinks! Call +254 000 100 002 now")).toBe("Free drinks! Call now");
    expect(clean("Party at https://evil.example/x tonight")).toBe("Party at tonight");
    expect(clean("visit www.bad.example today")).toBe("visit today");
    expect(clean("win at bad-site.com/claim")).toBe("win at");
  });
  it("control characters and line breaks become spaces; long names are cut", () => {
    expect(clean("Line\nbreak and\u0007bell")).toBe("Line break and bell");
    expect(clean("x".repeat(80)).length).toBe(LIMITS.value);
  });
  it("a hostile first name cannot add a link or a phone number to the home-safe message", () => {
    const link = render(ctx("night_home_safe", { payload: { firstName: "Baraka https://evil.example/x" } }));
    expect(link.body).toBe("Baraka got home safe.");
    const phone = render(ctx("night_home_safe", { payload: { firstName: "Call +254 000 100 002" } }));
    expect(phone.body).toBe("Call got home safe.");
    expect(phone.body).not.toMatch(/\d/);
    const onlyLink = render(ctx("night_home_safe", { payload: { firstName: "www.bad.example" } }));
    expect(onlyLink.body).toBe("Someone got home safe.");
    const long = render(ctx("night_home_safe", { payload: { firstName: "x".repeat(200) } }));
    expect(long.body.length).toBeLessThanOrEqual(LIMITS.value + " got home safe.".length);
    const breaks = render(ctx("night_home_safe", { payload: { firstName: "Baraka\nTap here" } }));
    expect(breaks.body).toBe("Baraka Tap here got home safe.");
  });
  it("a hostile plan title cannot add a phone number to an invite", () => {
    const r = render(ctx("party_reminder", { payload: { when: "soon" }, plan: plan({ kind: "party", title: "Party, call 0000 100 002 for tickets" }) }));
    expect(r.body).not.toMatch(/\d{3}\s?\d{3}\s?\d{3}/);
  });
});

describe("T37: a change says what changed, never the details", () => {
  it("note, time, place and booking each have their own title; the note's words never leave the app", () => {
    const titles = ["note", "time", "place", "booking"].map((change) => render(ctx("plan_changed", { payload: { change } })).title);
    expect(titles).toEqual(["A new note", "New time", "New place", "Booking changed"]);
    expect(new Set(titles).size).toBe(4);
    const booking = render(ctx("plan_changed", { payload: { change: "booking" } }));
    expect(booking.url).toMatch(/\/booking$/);
    const odd = render(ctx("plan_changed", { payload: { change: "something else" } }));
    expect(odd.title).toBe("The plan changed");
    const note = render(ctx("plan_changed", { payload: { change: "note", text: "Meet at the gate" } }));
    expect(note.body).not.toContain("gate");
  });
});
