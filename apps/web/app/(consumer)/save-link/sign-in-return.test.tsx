// @vitest-environment jsdom
// Signing in from Save from a link must not lose the pasted link or the picked place (made-up data).
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SaveLink } from "./SaveLink";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const push = vi.fn<(to: string) => void>();
const call = vi.fn(async (route: string, _args?: unknown) =>
  route === "searchPlaces" ? { places: [{ id: "p1", name: "Made Up Garden", category: "bar", subcategory: null }] } : {});
let session: { status: string; me?: { kind: string } } = { status: "signed-out" };
const api = { call };

vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));
vi.mock("@/src/consumer/session/SessionProvider", () => ({ useSession: () => ({ state: session, api }), errorText: () => "" }));

const LINK = "https://vm.tiktok.com/ZMmadeUp/";
let root: Root;
let box: HTMLDivElement;

async function open(initial = "") {
  box = document.body.appendChild(document.createElement("div"));
  root = createRoot(box);
  await act(async () => root.render(<SaveLink initial={initial} />));
  await act(async () => { await vi.advanceTimersByTimeAsync(400); });
}
/** What happens between the tap and coming back: the page is gone and a new one is drawn. */
async function leave() {
  await act(async () => root.unmount());
  box.remove();
}
async function type(label: string, value: string) {
  const input = field(label);
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await act(async () => { await vi.advanceTimersByTimeAsync(400); });
}
const field = (label: string) => [...box.querySelectorAll("label")].map((l) => (l.control ?? l.querySelector("input")) as HTMLInputElement | null).find((i) => i && [...(i.labels ?? [])].some((l) => l.textContent?.startsWith(label)))!;
const button = (name: string) => [...box.querySelectorAll("button")].find((b) => b.textContent?.includes(name))!;
const tap = (name: string) => act(async () => button(name).click());
const picked = () => box.querySelector('[role="radio"][aria-checked="true"]')?.textContent ?? "";

beforeEach(() => {
  vi.useFakeTimers();
  sessionStorage.clear();
  session = { status: "signed-out" };
  push.mockClear();
  call.mockClear();
});
afterEach(async () => {
  await leave();
  vi.useRealTimers();
});

describe("save from a link: sign in on the way", () => {
  it("keeps a pasted link and the picked place, then saves them", async () => {
    await open();
    await type("Link", LINK);
    await type("Place name", "Made Up Garden");
    await tap("Made Up Garden");
    await tap("Sign in to save");
    expect(push).toHaveBeenCalledWith(`/sign-in?next=${encodeURIComponent("/save-link")}`);
    await leave();

    session = { status: "signed-in", me: { kind: "member" } };
    await open();
    expect(field("Link").value).toBe(LINK);
    expect(field("Place name").value).toBe("Made Up Garden");
    expect(picked()).toContain("Made Up Garden");
    await tap("Save to Want to go");
    expect(call).toHaveBeenCalledWith("createSave", { body: { placeId: "p1", sourceLink: LINK } });
    expect(box.textContent).toContain("Saved to Want to go.");
    await leave();
    await open();
    expect(field("Link").value).toBe("");
  });

  it("keeps the picked place of a share, and leaves the share out of the sign-in address", async () => {
    const shared = `Made Up Garden ${LINK}`;
    await open(shared);
    await tap("Made Up Garden");
    await tap("Sign in to save");
    expect(push).toHaveBeenCalledWith(`/sign-in?next=${encodeURIComponent("/save-link")}`);
    await leave();

    session = { status: "signed-in", me: { kind: "member" } };
    await open();
    expect(field("Link").value).toBe(shared);
    expect(picked()).toContain("Made Up Garden");
  });

  it("keeps the place when the way back still carries the share (the header's Sign in)", async () => {
    await open(LINK);
    await type("Place name", "Made Up Garden");
    await tap("Made Up Garden");
    await leave();
    await open(LINK);
    expect(picked()).toContain("Made Up Garden");
  });

  it("lets a new share win over what was kept", async () => {
    await open(LINK);
    await leave();
    const other = "https://vm.tiktok.com/ZMother/";
    await open(other);
    expect(field("Link").value).toBe(other);
    expect(picked()).toBe("");
  });

  it("forgets after half an hour", async () => {
    await open();
    await type("Link", LINK);
    await leave();
    vi.setSystemTime(Date.now() + 31 * 60_000);
    await open();
    expect(field("Link").value).toBe("");
  });
});
