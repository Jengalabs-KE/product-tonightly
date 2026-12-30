// Save from a link, signed out: the link and the picked place are still there after sign-in. Made-up data only.
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { useEffect } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { router, searchParams } from "@/src/shell/__tests__/setup";
import { harness } from "../../../onboarding/__tests__/harness";
import { useFinish } from "../../../onboarding/finish";
import { useOnboarding } from "../../../onboarding/Onboarding";
import { CodeScreen } from "../../../onboarding/screens/Code";
import { keepReturn } from "@/src/shell/arrival";
import { keepLink } from "../kept";
import { SaveLinkScreen } from "../SaveLinkScreen";

const PLACE = { id: "11111111-1111-4111-8111-111111111111", name: "Made Up Garden", category: "food", subcategory: "restaurant" };
const LINK = "https://vm.tiktok.com/ZMabc123/";

beforeEach(() => {
  vi.clearAllMocks();
  for (const k of Object.keys(searchParams)) delete searchParams[k];
});
afterEach(() => cleanup());

type H = Awaited<ReturnType<typeof harness>>;
const takeSearch = (h: H) => {
  const real = h.deps.api.call.bind(h.deps.api);
  vi.spyOn(h.deps.api, "call").mockImplementation(((route: string, opts: unknown) => (route === "searchPlaces" ? Promise.resolve({ places: [PLACE] }) : real(route as never, opts as never))) as never);
};

/** The code screen with the number already typed, as after "Send code" on Sign in. */
function Code({ phone }: { phone: string }) {
  const o = useOnboarding();
  const { setFlow, setPhone } = o;
  useEffect(() => {
    setFlow("signin");
    setPhone(phone);
  }, [phone, setFlow, setPhone]);
  return o.phone ? <CodeScreen /> : null;
}

describe("signing in from Save from a link", () => {
  it("keeps the link and the picked place, and comes back to them", async () => {
    const h = await harness({ signedIn: false, newAccount: false, firstName: "Amani" });
    takeSearch(h);
    searchParams.url = LINK;
    searchParams.text = "Made Up Garden";
    const first = render(h.wrap(<SaveLinkScreen />));
    fireEvent.click(await screen.findByRole("radio", { name: "Made Up Garden, Restaurant" }));
    fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
    await waitFor(() => expect(router.push).toHaveBeenCalledWith("/sign-in"));
    first.unmount();

    await h.deps.session.startPhone(h.api.phone);
    const code = render(h.wrap(<Code phone={h.api.phone} />));
    fireEvent.change(await screen.findByTestId("code-input"), { target: { value: "123456" } });
    await waitFor(() => expect(router.push).toHaveBeenCalledWith("/save-link"));
    code.unmount();

    for (const k of Object.keys(searchParams)) delete searchParams[k];
    render(h.wrap(<SaveLinkScreen />));
    await waitFor(() => expect((screen.getByTestId("save-link-field") as HTMLInputElement).value).toContain(LINK));
    expect((await screen.findByRole("radio", { name: "Made Up Garden, Restaurant" })).getAttribute("aria-checked")).toBe("true");
    expect(screen.getByRole("button", { name: "Save to Want to go" }).getAttribute("aria-disabled")).not.toBe("true");
    // Used once: nothing is left waiting.
    await waitFor(async () => expect(await h.kv.get("plansy.savelink")).toBeNull());
  });

  it("a new account comes back to it when sign-up ends", async () => {
    const h = await harness();
    await keepLink(h.kv, { pasted: LINK, term: "Made Up Garden", pick: PLACE as never });
    function Finish() {
      const finish = useFinish();
      return <button onClick={() => void finish()}>finish</button>;
    }
    render(h.wrap(<Finish />));
    fireEvent.click(screen.getByRole("button", { name: "finish" }));
    await waitFor(() => expect(router.push).toHaveBeenCalledWith("/save-link"));
    expect(router.dismissTo).toHaveBeenCalledWith("/tonight");
  });

  it.each([
    ["the same share, kept as a waiting link too: opened once, with the picked place", `/save-link?url=${encodeURIComponent(LINK)}`, ["/save-link"]],
    ["an invite that waits as well: its plan, with this page on top", "/plan/22222222-2222-4222-8222-222222222222", ["/plan/22222222-2222-4222-8222-222222222222", "/save-link"]],
  ])("%s", async (_name, path, pushes) => {
    const h = await harness();
    await keepLink(h.kv, { pasted: LINK, term: "Made Up Garden", pick: PLACE as never });
    await keepReturn(h.kv, path);
    function Finish() {
      const finish = useFinish();
      return <button onClick={() => void finish()}>finish</button>;
    }
    render(h.wrap(<Finish />));
    fireEvent.click(screen.getByRole("button", { name: "finish" }));
    await waitFor(() => expect(router.push).toHaveBeenCalledWith("/save-link"));
    expect(router.push.mock.calls.map((c) => c[0])).toEqual(pushes);
  });

  it("an old kept link is ignored", async () => {
    const h = await harness({ signedIn: false });
    await keepLink(h.kv, { pasted: LINK, term: "", pick: null }, Date.now() - 60 * 60_000);
    render(h.wrap(<SaveLinkScreen />));
    await waitFor(async () => expect(await h.kv.get("plansy.savelink")).toBeNull());
    expect((screen.getByTestId("save-link-field") as HTMLInputElement).value).toBe("");
  });
});
