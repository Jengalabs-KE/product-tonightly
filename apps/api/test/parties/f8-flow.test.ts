/**
 * Flow F-8 (docs/product/11), host a party, end to end through the API, checked against the shapes
 * B19's party page (apps/web/app/(guest)/_lib/party.ts) already uses, so swapping its local mock
 * for these routes is a drop-in change: the page's own types accept every answer, and its own
 * `rsvpProblem` check agrees with the API.
 *
 * 1. Plan tab, Host a party (37): type, name, date, place, options.
 * 2. Share the link; a guest opens it on the web (39), signs in with a code, answers with questions.
 * 3. The host's party page (38): guest list and answers, accept, message guests.
 */
import { describe, expect, expectTypeOf, it, beforeAll, afterAll } from "vitest";
import type { PartyPreview as B19Preview, PartyView as B19View, RsvpBody as B19RsvpBody } from "../../../web/app/(guest)/_lib/party";
import { rsvpProblem } from "../../../web/app/(guest)/_lib/party";
import { RsvpBody, type PartyPreview, type PartyView } from "@tonightly/contracts";
import { caller, expectApiError, signIn, testEnv, type TestEnv } from "../helpers";

let env: TestEnv;
beforeAll(async () => {
  env = await testEnv({ parties: true });
});
afterAll(async () => env.close());

describe("F-8 host a party, with B19's page shapes", () => {
  it("the contract's answers fit the page's types", () => {
    expectTypeOf<PartyPreview>().toExtend<B19Preview>();
    expectTypeOf<PartyView>().toExtend<B19View>();
  });

  it("host, link, web guest RSVP, host accepts and messages", async () => {
    // 1. The host makes the party in the app.
    const host = await signIn(env);
    const d = new Date(Date.now() + 5 * 86_400_000).toISOString().slice(0, 10);
    const start = `${d}T17:00:00.000Z`;
    const made = await host.client.call("createParty", {
      body: {
        title: "Test 30th birthday", type: "birthday", planDate: d, window: { start, end: new Date(Date.parse(start) + 5 * 3600_000).toISOString() },
        address: "Test Garden House, Made-up Avenue", cover: "balloons", plusOnesAllowed: 1, maxGuests: 20,
        questions: ["Dietary needs?", "A song you want to hear?"], adultsOnly: true, approvalNeeded: true,
      },
    });
    const code = made.host!.linkCode;

    // 2. The guest opens the link signed out (the page's server render and link card).
    const visitor = caller(env);
    const preview: B19Preview = await visitor.client.call("partyPreview", { params: { linkCode: code } });
    expect(preview).toMatchObject({ title: "Test 30th birthday", adultsOnly: true, plusOnesAllowed: 1, approvalNeeded: true, joinable: true });

    // Signs in as a web guest, then answers. The page's own check and the API agree.
    const guest = await signIn(env, { guest: "Wambui" });
    const noAge: B19RsvpBody = { answer: "going", answers: { "Dietary needs?": "Vegetarian" }, plusOnes: 1, confirmed18Plus: false };
    expect(rsvpProblem(preview, noAge)).toMatch(/18\+/);
    await expectApiError(guest.client.call("rsvpParty", { params: { planId: preview.planId }, body: { linkCode: code, ...noAge } }), 400);
    const tooMany: B19RsvpBody = { ...noAge, plusOnes: 2, confirmed18Plus: true };
    expect(rsvpProblem(preview, tooMany)).not.toBeNull();
    await expectApiError(guest.client.call("rsvpParty", { params: { planId: preview.planId }, body: { linkCode: code, ...tooMany } }), 400);
    const ok: B19RsvpBody = { ...noAge, confirmed18Plus: true };
    expect(rsvpProblem(preview, ok)).toBeNull();
    // The page's body, plus the link code, is a valid request.
    expect(RsvpBody.safeParse({ ...ok, linkCode: code }).success).toBe(true);
    const waiting: B19View = await guest.client.call("rsvpParty", { params: { planId: preview.planId }, body: { ...ok, linkCode: code } });
    expect(waiting.rsvp).toMatchObject({ answer: "going", accepted: false });
    expect(waiting.address).toBeNull();

    // 3. The host's party page: the guest list with answers; accept; message.
    const list = await host.client.call("listPartyGuests", { params: { planId: preview.planId } });
    expect(list.guests).toEqual([expect.objectContaining({ firstName: "Wambui", kind: "guest", answer: "going", plusOnes: 1, answers: { "Dietary needs?": "Vegetarian" }, confirmed18Plus: true })]);
    await host.client.call("decidePartyGuest", { params: { planId: preview.planId, userId: guest.userId }, body: { accept: true } });
    await host.client.call("postPartyMessage", { params: { planId: preview.planId }, body: { body: "Gate code is on the invite. See you there!" } });

    // The guest's page now has the address and the host's message.
    const now: B19View = await guest.client.call("getMyParty", { params: { planId: preview.planId } });
    expect(now.address).toBe("Test Garden House, Made-up Avenue");
    expect(now.party.goingCount).toBe(2);
    expect((await guest.client.call("listPartyMessages", { params: { planId: preview.planId } })).messages[0]?.body).toBe("Gate code is on the invite. See you there!");
    const hostView = await host.client.call("getMyParty", { params: { planId: preview.planId } });
    expect(hostView.host?.counts).toMatchObject({ going: 1, plusOnes: 1, waiting: 0 });
  });
});
