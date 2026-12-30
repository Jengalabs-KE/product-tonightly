// @vitest-environment jsdom
// dsPlansy1 F2: "Does the time work?" is one line once answered. Made-up data; the API is a stub.
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Plan } from "../words";
import { makeAvailability, makePlan, ME, member } from "./world";

const calls = vi.hoisted(() => [] as string[]);
vi.mock("../../session/SessionProvider", async (original) => ({
  ...(await original<typeof import("../../session/SessionProvider")>()),
  useSession: () => ({ api: { call: (name: string) => { calls.push(name); return name === "listAvailability" ? new Promise(() => undefined) : Promise.resolve({}); } } }),
}));
vi.mock("next/link", () => ({ default: ({ href, children }: { href: string; children?: React.ReactNode }) => <a href={href}>{children}</a> }));
const { TimeAnswer } = await import("../PlanSections");
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

describe("the time, once answered, is one line", () => {
  let box: HTMLElement;
  let root: ReturnType<typeof createRoot>;
  const find = (words: string) => [...box.querySelectorAll("button")].find((b) => b.textContent === words);
  beforeEach(() => { box = document.body.appendChild(document.createElement("div")); root = createRoot(box); calls.length = 0; });
  afterEach(async () => { await act(async () => root.unmount()); box.remove(); });
  const mount = (over: Partial<Plan>, initial?: Parameters<typeof TimeAnswer>[0]["initial"]) =>
    act(async () => root.render(<TimeAnswer plan={makePlan(over)} meId={ME} tick={1} onChange={() => undefined} initial={initial} />));

  it("Change opens the question, an answer closes it, and the keyboard goes along", async () => {
    await mount({}, { list: makeAvailability(), answer: "works" });
    expect(box.textContent).toContain("You said the time works");
    expect(find("Can't do that day")).toBeUndefined();
    find("Change")!.focus();
    await act(async () => find("Change")!.click());
    expect(document.activeElement?.textContent).toBe("Works for me");
    find("Can't do that day")!.focus();
    await act(async () => find("Can't do that day")!.click());
    expect(calls).toContain("putAvailability");
    expect(box.textContent).toContain("You said you can't do that day");
    expect(document.activeElement).toBe(find("Change"));
  });
  it("keeps its size while the answer itself is still on its way", async () => {
    await mount({ members: [member(ME, { answered: true })] });
    expect(box.textContent).toContain("You answered the time");
    expect(find("Works for me")).toBeUndefined();
  });
});
