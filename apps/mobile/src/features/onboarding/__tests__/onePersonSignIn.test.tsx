/**
 * Signing in runs to its end on the code page as the app's navigators draw it: what was kept on the phone moves into the
 * account, and the next page opens. Made-up people only.
 */
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ReactElement } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { onePersonPage } from "@/src/shell/onePerson";
import { router } from "@/src/shell/__tests__/setup";
import { useOnboarding } from "../Onboarding";
import { readPhoneSaves, togglePhoneSave } from "../phoneKept";
import { keepPhonePlan, readPhonePlans } from "../phonePlans";
import { CodeScreen } from "../screens/Code";
import { harness } from "./harness";

vi.setConfig({ testTimeout: 30_000 });
beforeEach(() => vi.clearAllMocks());
afterEach(() => cleanup());

type H = Awaited<ReturnType<typeof harness>>;

function Code({ phone: number }: { phone: string }): ReactElement | null {
  const { phone, setPhone, setFlow } = useOnboarding();
  if (!phone) {
    setFlow("signin");
    setPhone(number);
  }
  return phone ? onePersonPage({ route: { name: "code" }, children: <CodeScreen /> }) : null;
}

async function open(h: H) {
  await h.deps.session.startPhone(h.api.phone);
  render(h.wrap(<Code phone={h.api.phone} />));
  return screen.findByTestId("code");
}
const enter = () => fireEvent.change(screen.getByTestId("code-input"), { target: { value: "123456" } });

it("moves the saves and plans kept on the phone, then shows what moved", async () => {
  const h = await harness({ signedIn: false, newAccount: false, firstName: "Amani" });
  const create = vi.fn();
  const real = h.deps.api.call.bind(h.deps.api);
  vi.spyOn(h.deps.api, "call").mockImplementation(((route: string, opts: { body?: unknown }) => {
    if (route !== "createPlan") return real(route as never, opts as never);
    create(opts.body);
    return Promise.resolve({ plan: { id: "33333333-3333-4333-8333-333333333333" } });
  }) as never);
  const soon = new Date(Date.now() + 5 * 86_400_000);
  await togglePhoneSave(h.kv, { placeId: "aaaaaaaa-bbbb-4ccc-8ddd-000000000002" }, "A made-up place");
  expect(await keepPhonePlan(h.kv, {
    id: "k-1111", title: "Made-up Friday", occasion: "dinner", mode: "open", tillyPicks: true, planDate: soon.toISOString().slice(0, 10),
    window: { start: soon.toISOString(), end: new Date(soon.getTime() + 3 * 3_600_000).toISOString() }, cards: [], savedAt: new Date().toISOString(),
  })).toBe("kept");
  await open(h);
  enter();
  await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/moved?back=1"));
  expect(create).toHaveBeenCalledTimes(1);
  expect(h.api.callsTo("/me/saves").filter((c) => c.method === "PUT")).toHaveLength(1);
  expect([await readPhoneSaves(h.kv), await readPhonePlans(h.kv)]).toEqual([[], []]);
});

it("stays the same page to the end, also when someone else was signed in", async () => {
  const h = await harness({ newAccount: false, firstName: "Amani" });
  const page = await open(h);
  h.api.nextPerson();
  enter();
  await waitFor(() => expect(router.replace).toHaveBeenCalled());
  expect(h.deps.session.timesLeft()).toBe(1);
  expect(screen.getByTestId("code")).toBe(page);
});
