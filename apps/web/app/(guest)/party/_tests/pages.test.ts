/**
 * The party routes as Next renders them: /party/<code> picks the guest page, the expired page or
 * the outage page from the real preview route; /party/new asks for sign-in before the form.
 */
import * as React from "react";
import { createElement, isValidElement, type ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LinkGone } from "../../_components/LinkGone";
import GuestPartyPage, { generateMetadata } from "../[code]/page";
import NewPartyPage from "../new/page";
import { PartyGone } from "../_components/PartyGone";
import { GuestParty } from "../_components/GuestParty";
import { _clearPartyPreviewCache } from "../_lib/server";

// /party/new can open sign-in, so it asks for the app's router; nothing here moves.
vi.mock("next/navigation", async (real) => ({ ...(await real<typeof import("next/navigation")>()), useRouter: () => ({ replace: vi.fn() }) }));

const preview = {
  planId: "0b8f2b5e-3c1d-4a2b-9c8d-7e6f5a4b3c2d", title: "Amani's 30th", type: "birthday", hostFirstName: "Amani", planDate: "2030-01-05",
  window: { start: "2030-01-05T19:00:00+03:00", end: "2030-01-05T23:00:00+03:00" }, areaName: "Kilimani", cover: null, adultsOnly: true,
  plusOnesAllowed: 1, rsvpDeadline: null, questions: [], approvalNeeded: true, joinable: true, rsvpOpen: true, goingCount: 3, status: "open",
};
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
const open = (code: string) => GuestPartyPage({ params: Promise.resolve({ code }) }) as Promise<ReactElement<Record<string, unknown>>>;

// This package's test setup compiles JSX to React.createElement; the pages are rendered here, so
// React must be in scope for them (Next compiles them its own way).
(globalThis as { React?: typeof React }).React = React;

// Everything here is with parties on; switched off, see off.test.ts.
beforeEach(() => {
  _clearPartyPreviewCache();
  vi.stubEnv("PARTIES", "on");
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("/party/<code>", () => {
  it("a live link opens the guest page with that party's preview (no address)", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => json(200, preview)));
    const el = await open("PARTY7AB");
    expect(isValidElement(el) && el.type).toBe(GuestParty);
    expect(el.props).toMatchObject({ code: "PARTY7AB", preview: { planId: preview.planId, title: "Amani's 30th" } });
    // The first paint, before sign-in: the area, the 18+ badge, the RSVP sign-in. Never an address.
    const html = renderToStaticMarkup(el);
    expect(html).toContain("Kilimani");
    expect(html).toContain("18+");
    expect(html).toContain("RSVP with your number");
    const meta = await generateMetadata({ params: Promise.resolve({ code: "PARTY7AB" }) });
    // A host-typed title stays as typed; the host's own first name is never added.
    expect(meta.title).toBe("A friend invited you: Amani's 30th");
  });

  it("the link card never carries the host's first name (title without the name in it)", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => json(200, { ...preview, title: "Garden party" })));
    const meta = await generateMetadata({ params: Promise.resolve({ code: "PARTY7AB" }) });
    expect(meta.title).toBe("A friend invited you: Garden party");
    expect(JSON.stringify(meta)).not.toContain("Amani");
    expect(JSON.stringify(meta)).toContain("A friend invited you: Garden party");
  });

  it("an expired or unreachable party link keeps its earlier link card", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => json(404, { error: { code: "not_found", message: "This link has expired." } })));
    const gone = await generateMetadata({ params: Promise.resolve({ code: "GONE1234" }) });
    expect(gone.title).toBe("Plansy");
    expect(gone.description).toBe("This link has expired. Ask whoever sent it for a new one.");
    vi.stubGlobal("fetch", vi.fn(async () => json(503, { error: { code: "unavailable", message: "Down." } })));
    const down = await generateMetadata({ params: Promise.resolve({ code: "DOWN1234" }) });
    expect(down.title).toBe("Plansy");
    expect(down.description).toBe("Party invite.");
  });

  it("a called-off party says so and asks for nothing", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => json(200, { ...preview, status: "cancelled", joinable: false, rsvpOpen: false })));
    const html = renderToStaticMarkup(await open("PARTY7AB"));
    expect(html).toContain("called this party off");
    expect(html).not.toContain("RSVP with your number");
  });

  it("a full or closed party offers sign-in only to people who already answered", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => json(200, { ...preview, joinable: false })));
    const html = renderToStaticMarkup(await open("PARTY7AB"));
    expect(html).toContain("This party is full");
    expect(html).toContain("I already RSVP");
  });

  it("an ended link and an outage each get their own page", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => json(404, { error: { code: "not_found", message: "This link has expired." } })));
    const gone = await open("GONE1234");
    // The real route answers 404 for a link that is off or a party called off: guests who already answered get a way back in.
    expect(gone.type).toBe(PartyGone);
    expect(renderToStaticMarkup(gone)).toContain("I&#x27;m already in this party");
    vi.stubGlobal("fetch", vi.fn(async () => json(503, { error: { code: "unavailable", message: "Down." } })));
    const down = await open("DOWN1234");
    expect(down.type).toBe(LinkGone);
    expect(down.props).toMatchObject({ reason: "unavailable" });
    expect((await open("../x")).type).toBe(PartyGone);
  });
});

describe("/party/new", () => {
  it("renders inside the member session, behind sign-in (loading until the session is read)", () => {
    const html = renderToStaticMarkup(createElement(NewPartyPage));
    expect(html).toContain('aria-busy="true"');
    expect(html).not.toContain("Create party");
  });
});
