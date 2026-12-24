// pt3: the "View as" page shows a demo plan only while nobody but the labelled demo people is in it, guests by the link included.
import { expect, it } from "vitest";
import { forgetDemoSession, loadDemoPlans } from "../viewas/demoPlans.server";

const id = (n: number) => `${String(n).repeat(8)}-1111-4111-8111-111111111111`;
const people: Record<string, (string | null)[]> = {
  [id(1)]: ["Plano (demo)", "Voti (demo)", "Tamu"], // a tester came in by the link
  [id(2)]: ["Plano (demo)", "Voti (demo)"],
  [id(3)]: ["Plano (demo)", null],
  [id(4)]: ["Plano (demo)", "Voti (demo)"], // a guest with no account came in by the link
  [id(5)]: ["Plano (demo)", "Voti (demo)"],
};
const guests: Record<string, unknown[]> = {
  [id(4)]: [{ guestId: id(9), kind: "light", firstName: "Tamu", state: "invited", theyKnow: false, claimed: false, approved: false }],
};

it("leaves out a plan someone else has joined, and shows the next one at that stage", async () => {
  forgetDemoSession();
  const list = [[1, "voting"], [2, "voting"], [3, "locked"], [4, "booked"], [5, "booked"], [4, "gathering"]] as const;
  const answers = (path: string): unknown => {
    if (path === "/auth/otp/start") return { sent: true, expiresInSeconds: 60, resendAfterSeconds: 0 };
    if (path === "/auth/otp/verify") return { accessToken: "t", expiresAt: new Date(Date.now() + 3_600_000).toISOString() };
    if (path === "/plans") return { plans: list.map(([n, stage]) => ({ id: id(n), title: `Demo: ${stage}`, status: stage, myRole: "organiser" })) };
    if (path.endsWith("/guests")) return { guests: guests[path.split("/")[2]!] ?? [] };
    const plan = path.split("/").pop()!;
    return { plan: { id: plan, linkCode: "AbCd1234", members: people[plan]!.map((firstName) => ({ firstName })) } };
  };
  const f = (async (url: string) => new Response(JSON.stringify(answers(new URL(url).pathname)), { headers: { "content-type": "application/json" } })) as unknown as typeof fetch;
  expect((await loadDemoPlans("http://api.test", f)).map((p) => p.id)).toEqual([id(2), id(5)]);
});

/** A made-up API with one "gathering" plan, whose guests question answers with the given refusal. */
function refusingGuests(status: number, code: string, message: string) {
  const answers = (path: string): [number, unknown] => {
    if (path === "/auth/otp/start") return [200, { sent: true, expiresInSeconds: 60, resendAfterSeconds: 0 }];
    if (path === "/auth/otp/verify") return [200, { accessToken: "t", expiresAt: new Date(Date.now() + 3_600_000).toISOString() }];
    if (path === "/plans") return [200, { plans: [{ id: id(6), title: "Demo: gathering", status: "gathering", myRole: "organiser" }] }];
    if (path.endsWith("/guests")) return [status, { error: { code, message } }];
    return [200, { plan: { id: id(6), linkCode: "AbCd1234", members: [{ firstName: "Plano (demo)" }] } }];
  };
  return (async (url: string) => {
    const [s, body] = answers(new URL(url).pathname);
    return new Response(JSON.stringify(body), { status: s, headers: { "content-type": "application/json" } });
  }) as unknown as typeof fetch;
}

it("shows a plan of the older kind, which answers 400 to the guests question", async () => {
  forgetDemoSession();
  const f = refusingGuests(400, "bad_request", "Guests are for group-loop Plans only.");
  expect((await loadDemoPlans("http://api.test", f)).map((p) => p.id)).toEqual([id(6)]);
});

it.each([
  [400, "bad_request", "That value is not allowed."],
  [404, "not_found", "We couldn't find that."],
  [503, "unavailable", "Busy. Try again."],
])("still stops on any other error from the guests question (%i %s)", async (status, code, message) => {
  forgetDemoSession();
  await expect(loadDemoPlans("http://api.test", refusingGuests(status, code, message))).rejects.toThrow(message);
});
