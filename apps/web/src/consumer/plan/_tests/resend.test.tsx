// @vitest-environment jsdom
// A send whose answer was lost, sent again (pwalk3 M1 and M2): the page gives each message and each new plan
// an id of its own and keeps it for the second try, so the server knows it is the same one. Made-up data.
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { ApiCallError } from "@tonightly/contracts";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Chat } from "../Chat";
import { NewPlan } from "../NewPlan";
import { makePlan, ME, PLAN } from "./world";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
HTMLElement.prototype.scrollTo = () => undefined; // jsdom has no scrolling; the plan chat asks for it

type Sent = { body: { clientId?: string; body?: string; title?: string } };
const fake = vi.hoisted(() => {
  const sent: Array<{ name: string; args: unknown }> = [];
  const answers: Record<string, () => Promise<unknown>> = {};
  const api = {
    call: (name: string, args?: unknown) => {
      sent.push({ name, args });
      return (answers[name] ?? (() => new Promise(() => undefined)))();
    },
  };
  const session = { state: { status: "signed-in", me: { id: "" } }, api, getToken: async () => null };
  return { sent, answers, session };
});
vi.mock("../../session/SessionProvider", async (original) => ({
  ...(await original<typeof import("../../session/SessionProvider")>()),
  useSession: () => fake.session,
}));

const settle = () => act(async () => { for (let i = 0; i < 8; i++) await new Promise((r) => setTimeout(r, 0)); });
let root: Root | null = null;
async function mount(node: ReactNode): Promise<HTMLElement> {
  document.body.innerHTML = "<div></div>";
  const box = document.body.firstElementChild as HTMLElement;
  root = createRoot(box);
  await act(async () => root!.render(node));
  await settle();
  return box;
}
async function type(input: HTMLInputElement, value: string) {
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
}
async function submit(box: HTMLElement) {
  await act(async () => { box.querySelector("form")!.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })); });
  await settle();
}
const lost = () => Promise.reject(new ApiCallError(0, "network", "made up"));
const sentTo = (name: string) => fake.sent.filter((s) => s.name === name).map((s) => (s.args as Sent).body);

beforeEach(() => {
  fake.sent.length = 0;
  for (const k of Object.keys(fake.answers)) delete fake.answers[k];
  localStorage.clear();
});
afterEach(async () => {
  if (root) await act(async () => root!.unmount());
  root = null;
});

const message = { id: "99999999-0000-4000-8000-000000000001", authorId: ME, authorKind: "user", kind: "text", body: "See you at seven", createdAt: "2026-12-23T10:00:00.000Z" };

describe("the chat: Send tapped again after a lost answer", () => {
  const open = async () => {
    const box = await mount(<Chat plan={makePlan()} meId={ME} tick={0} initial={{ messages: [] }} />);
    return { box, words: box.querySelector("input")! };
  };
  const ids = () => sentTo("postMessage").map((b) => b.clientId);

  it("goes with the same id until it is answered; the next message has a new one", async () => {
    const { box, words } = await open();
    fake.answers.postMessage = lost;
    await type(words, "See you at seven");
    await submit(box);
    expect(words.value).toBe("See you at seven");
    fake.answers.postMessage = () => Promise.resolve({ message });
    await submit(box);
    const [first, second] = ids();
    expect(first).toMatch(/^[0-9a-f-]{36}$/);
    expect(second).toBe(first);
    expect(words.value).toBe("");
    // The same words again, meant as a new message.
    await type(words, "See you at seven");
    await submit(box);
    expect(ids()[2]).not.toBe(first);
  });

  it("changed words are a new message", async () => {
    const { box, words } = await open();
    fake.answers.postMessage = lost;
    await type(words, "See you at seven");
    await submit(box);
    await type(words, "See you at eight");
    await submit(box);
    expect(ids()[1]).not.toBe(ids()[0]);
  });

  it("is shown once when the chat had already read it back", async () => {
    fake.answers.listMessages = () => Promise.resolve({ messages: [message] });
    const { box, words } = await open();
    fake.answers.postMessage = () => Promise.resolve({ message });
    await type(words, "See you at seven");
    await submit(box);
    expect(box.querySelectorAll(".plw-msg")).toHaveLength(1);
  });
});

describe("New plan: Start tapped again after a lost answer", () => {
  const open = async () => {
    fake.answers.listCrews = () => Promise.resolve({ crews: [] });
    fake.answers.createPlan = lost;
    return mount(<NewPlan />);
  };
  const ids = () => sentTo("createPlan").map((b) => b.clientId);

  it("goes with the same id", async () => {
    const box = await open();
    await submit(box);
    fake.answers.createPlan = () => Promise.resolve({ plan: { id: PLAN } });
    await submit(box);
    expect(ids()[0]).toMatch(/^[0-9a-f-]{36}$/);
    expect(ids()[1]).toBe(ids()[0]);
  });

  it("a plan changed before the second try is a new one", async () => {
    const box = await open();
    await submit(box);
    await type(box.querySelector<HTMLInputElement>('input[placeholder="Friday dinner"]')!, "Made-up supper");
    await submit(box);
    expect(ids()[1]).not.toBe(ids()[0]);
  });
});
