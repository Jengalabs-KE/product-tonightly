// @vitest-environment jsdom
// "Send a new code" that gives no code says so under the field, and does not call the code in the field wrong.
// The network is a fixture; numbers and words are made up.
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => {
  const router = { push: vi.fn(), replace: vi.fn() };
  return { useRouter: () => router, useSearchParams: () => new URLSearchParams(""), usePathname: () => "/sign-in" };
});
const { ApiCallError } = await import("@tonightly/contracts");
const { errorText, SessionProvider } = await import("../session/SessionProvider");
const { SignIn } = await import("../session/SignIn");
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const WRONG = "That code didn't work.";
const MANY = "Too many codes asked for. Try again in an hour.";
const OFFLINE = "We can't reach Plansy right now. Check your connection and try again.";
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
const sentCode = () => json(202, { sent: true, expiresInSeconds: 300, resendAfterSeconds: 0, codeKind: "sms" });
const tooMany = () => json(429, { error: { code: "rate_limited", message: MANY } });
const offline = (): Response => { throw new TypeError("Failed to fetch"); };
const BROKE = "That didn't work on our side. Try again in a moment.";
const wrongCode = () => json(400, { error: { code: "code_wrong", message: "That code isn't right." } });
const failed = () => json(500, { error: { code: "internal", message: BROKE } });
const gateway = () => new Response("<html>Bad gateway</html>", { status: 502 });
const noWords = () => json(503, {});

let start: () => Response;
let check: () => Response;
let root: Root;
const settle = () => act(async () => { for (let i = 0; i < 8; i++) await new Promise((r) => setTimeout(r, 0)); });
const button = (words: string) => [...document.querySelectorAll("button")].find((b) => b.textContent === words)!;
const tap = async (words: string) => { await act(async () => button(words).click()); await settle(); };
/** The page counts the seconds down first, also when there are none to wait. */
const resend = async () => {
  for (let i = 0; i < 80 && !button("Send a new code"); i++) await act(async () => { await new Promise((r) => setTimeout(r, 50)); });
  await tap("Send a new code");
};
const input = (name: string) => document.querySelector<HTMLInputElement>(`input[name="${name}"]`)!;
const type = (name: string, value: string) => act(async () => {
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input(name), value);
  input(name).dispatchEvent(new Event("input", { bubbles: true }));
});
/** What stands under the code's field, as the field itself names it. */
const under = () => (input("code").getAttribute("aria-describedby") ?? "").split(" ").map((id) => document.getElementById(id)?.textContent ?? "").join("");

beforeEach(async () => {
  vi.stubEnv("NODE_ENV", "production"); // these stubs are smaller than the contract
  localStorage.clear();
  start = sentCode;
  check = wrongCode;
  vi.stubGlobal("fetch", vi.fn(async (url: string) => (new URL(url, "http://web.test").pathname.endsWith("/auth/otp/start") ? start() : check())));
  root = createRoot(document.body.appendChild(document.createElement("div")));
  await act(async () => root.render(<SessionProvider><SignIn /></SessionProvider>));
  await settle();
  await type("phone", "0700 000 001");
  await tap("Send code");
  expect(input("code")).toBeTruthy();
});
afterEach(async () => {
  await act(async () => root.unmount());
  document.body.innerHTML = "";
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

const refusals = [["too many asked for", tooMany, MANY], ["no connection", offline, OFFLINE]] as const;

it.each(refusals)("%s: the reason alone stands under the field, and the focus is there", async (_why, refused, words) => {
  start = refused;
  await resend();
  expect(under()).toBe(words);
  expect(input("code").getAttribute("aria-invalid")).toBe("true");
  expect(document.activeElement).toBe(input("code"));
  expect(document.body.textContent).not.toMatch(/account (exists|already)|no account|not registered/i);
});

it.each(refusals)("%s after a wrong code: only the new code is spoken of", async (_why, refused, words) => {
  await type("code", "123456");
  await tap("Sign in");
  expect(under()).toContain(WRONG);
  start = refused;
  await resend();
  expect(under()).toBe(words);
  expect(document.body.textContent).not.toContain(WRONG);
});

it("a wrong code still says so, and a new code that is sent takes that away", async () => {
  await type("code", "123456");
  await tap("Sign in");
  expect(under()).toContain(WRONG);
  await resend();
  expect(under()).toBe("");
  expect(input("code").getAttribute("aria-invalid")).toBeNull();
});

const notOfTheCode = [
  ["no connection", offline, OFFLINE],
  ["too many tries", tooMany, MANY],
  ["a server that fails", failed, BROKE],
  ["a gateway's own page", gateway, BROKE],
] as const;

it.each(notOfTheCode)("\"Sign in\" with %s: only the reason stands there", async (_why, answer, words) => {
  check = answer;
  await type("code", "123456");
  await tap("Sign in");
  expect(under()).toBe(words);
  expect(document.activeElement).toBe(input("code"));
  expect(document.body.textContent).not.toContain(WRONG);
});

it.each(notOfTheCode)("\"Sign in\" with %s after a wrong code: the code is not called wrong again", async (_why, answer, words) => {
  await type("code", "123456");
  await tap("Sign in");
  expect(under()).toContain(WRONG);
  check = answer;
  await tap("Sign in");
  expect(under()).toBe(words);
  expect(document.body.textContent).not.toContain(WRONG);
});

it.each(["code_used_up", "code_expired"])("no connection, then the server's other word on the code (%s): only that says it did not work", async (code) => {
  check = offline;
  await type("code", "123456");
  await tap("Sign in");
  expect(under()).toBe(OFFLINE);
  check = () => json(400, { error: { code, message: "Ask for a new one." } });
  await tap("Sign in");
  expect(under()).toContain(`${WRONG} Ask for a new one.`);
});

it.each([
  ["a gateway's own page", gateway], ["an answer with no words", noWords],
])("a new code answered with %s shows the general sentence", async (_why, answer) => {
  start = answer;
  await resend();
  expect(under()).toBe(BROKE);
});

it.each(["HTTP 502", "HTTP 502: not a JSON answer", "HTTP 200: not a JSON answer", ""])("errorText shows the general sentence for the client's note %j", (note) => {
  expect(errorText(new ApiCallError(502, "unavailable", note))).toBe(BROKE);
  // Words that an answer came with stay, also when they begin the same way.
  const words = "HTTP links are not allowed here.";
  expect(errorText(new ApiCallError(400, "bad_request", words))).toBe(words);
});
