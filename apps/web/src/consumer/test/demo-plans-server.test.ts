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
