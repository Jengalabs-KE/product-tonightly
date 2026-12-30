// Every notice the server can send must open a screen, on the web and on the phone. Each template is
// rendered and its link run through the web's and the phone's own link readers.
import { describe, expect, it } from "vitest";
import { pathFromLink } from "../../../apps/mobile/src/shell/links";
import { webHref } from "../../../apps/web/src/consumer/activity/model";
import { CATALOGUE } from "../src/catalogue";
import { render, type RenderCtx, type RenderPlan } from "../src/templates";
import { zoned } from "../src/time";

const TZ = "Africa/Nairobi";
const PLAN_ID = "00000000-0000-4000-8000-000000000001";

const plan: RenderPlan = {
  id: PLAN_ID, kind: "plan", title: "Friday dinner", occasion: "dinner", start: zoned("2027-02-05", "20:00", TZ),
  deadline: zoned("2027-02-05", "18:00", TZ), placeName: "Saffron Yard", organiserFirstName: "Amani",
  inCount: 5, votedCount: 3, partySize: 6, ask: "vote", canAddPlaces: true,
};
const place = { id: "00000000-0000-4000-8000-000000000002", name: "Hornbill Taproom", areaName: "Westlands" };
const event = { id: "00000000-0000-4000-8000-000000000003", title: "Salsa night", start: zoned("2027-02-06", "21:00", TZ), placeName: "Hornbill Taproom" };
const crew = { id: "00000000-0000-4000-8000-000000000004", name: "Friday crew" };

/** Payloads that send a template down another branch. */
const VARIANTS: Record<string, Record<string, unknown>[]> = {
  plan_nudge: [{ missing: ["vote"] }, { missing: ["answer_time"] }, { missing: ["pitch"] }],
  plan_locked: [{}, { needsOrganiserConfirm: true }],
  plan_reminder: [{ when: "day_before" }, { when: "soon" }, { when: "leave_now" }],
  party_reminder: [{ when: "day_before" }, { when: "soon" }],
  plan_changed: [{ change: "booking" }, {}],
  freed_up: [{}, { kind: "ticket" }],
};

/** With everything known, and with nothing left to name (a plan, place or event that has gone). */
const contexts = (type: string, payload: Record<string, unknown>): RenderCtx[] => [
  { type, payload, now: zoned("2027-02-05", "14:00", TZ), tz: TZ, recipientIsOrganiser: true, plan, place, event, crew, personFirstName: "Wanjiru" },
  { type, payload, now: zoned("2027-02-05", "14:00", TZ), tz: TZ, recipientIsOrganiser: false, plan: null, place: null, event: null, crew: null, personFirstName: null },
];

const links = CATALOGUE.flatMap((d) =>
  (VARIANTS[d.type] ?? [{}]).flatMap((p) => contexts(d.type, p).map((c) => [d.type, render(c).url] as const)));

/**
 * A party's own page, which its guests may open (the plan's page is not theirs). The website has no party page
 * by ID yet, only by link code, so its Activity list shows these with no link. When it gets one, this goes red:
 * take the list away, and every notice is checked on the web again.
 */
const NO_WEB_PAGE_YET = ["party_accepted", "party_cancelled", "party_declined", "party_join_request", "party_message", "party_rsvp", "party_updated"];

describe("every notice leads somewhere", () => {
  it("on the web", () => {
    expect(links.filter(([type, url]) => webHref(url) === null && !NO_WEB_PAGE_YET.includes(type))).toEqual([]);
    expect([...new Set(links.filter(([, url]) => webHref(url) === null).map(([type]) => type))].sort()).toEqual(NO_WEB_PAGE_YET);
  });
  it("on the phone", () => {
    expect(links.filter(([, url]) => pathFromLink(url) === null)).toEqual([]);
  });
  it.each(NO_WEB_PAGE_YET)("%s opens the party's own page on the phone", (type) => {
    expect(pathFromLink(render(contexts(type, {})[0]!).url)).toBe(`/party/${PLAN_ID}`);
  });
  it.each([
    ["plan_walkin_offer", `/plans/${PLAN_ID}`, `/plan/${PLAN_ID}`],
    ["plan_table_lost", `/plans/${PLAN_ID}`, `/plan/${PLAN_ID}`],
    ["plan_helper_request", `/plans/${PLAN_ID}`, `/plan/${PLAN_ID}`],
    // "We're here" is on the night screen: the web's /night page, the phone's directions screen.
    ["plan_checkin", `/night/${PLAN_ID}`, `/plan/${PLAN_ID}/directions`],
  ])("%s opens the right screen", (type, web, phone) => {
    const { url } = render(contexts(type, {})[0]!);
    expect([webHref(url), pathFromLink(url)]).toEqual([web, phone]);
  });
});
