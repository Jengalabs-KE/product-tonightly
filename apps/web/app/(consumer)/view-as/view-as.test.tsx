// The staging gate of /view-as and /view-as/guest/<code> (plan/19 item 1.6): a 404 unless
// TONIGHTLY_ENV is staging, read on the server at request time.
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { loadDemoPlans } from "@/src/consumer/viewas/demoPlans.server";
import { SessionProvider } from "@/src/consumer/session/SessionProvider";
import ViewAsPage, { dynamic as pageDynamic } from "./page";
import { GET, dynamic as routeDynamic } from "./guest/[code]/route";

const NOT_FOUND = "NEXT_NOT_FOUND_IN_TEST";
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error(NOT_FOUND);
  },
  useRouter: () => ({ push: () => undefined, refresh: () => undefined }),
}));
vi.mock("@/src/consumer/viewas/demoPlans.server", () => ({
  loadDemoPlans: vi.fn(async () => [
    { id: "11111111-1111-4111-8111-111111111111", title: "Demo: voting", stage: "voting", linkCode: "AbCd1234" },
    { id: "22222222-2222-4222-8222-222222222222", title: "Demo: expired", stage: "expired", linkCode: null },
  ]),
}));

afterEach(() => {
  vi.unstubAllEnvs();
  vi.mocked(loadDemoPlans).mockClear();
});

function setEnv(value: string | undefined) {
  vi.stubEnv("TONIGHTLY_ENV", value as string);
}

const guest = (code: string) => GET(new Request(`http://web.test/view-as/guest/${code}`), { params: Promise.resolve({ code }) });

describe.each([
  ["unset", undefined],
  ["production", "production"],
  ["local", "local"],
])("TONIGHTLY_ENV %s", (_name, value) => {
  it("the page is a 404 and asks the API for nothing", async () => {
    setEnv(value);
    await expect(ViewAsPage()).rejects.toThrow(NOT_FOUND);
    expect(loadDemoPlans).not.toHaveBeenCalled();
  });

  it("the guest route is a 404 and sets no cookie", async () => {
    setEnv(value);
    const res = await guest("AbCd1234");
    expect(res.status).toBe(404);
    expect(res.headers.get("set-cookie")).toBeNull();
    expect(res.headers.get("location")).toBeNull();
  });
});

describe("TONIGHTLY_ENV staging", () => {
  it("the page lists the demo plans with the three ways in", async () => {
    setEnv("staging");
    const html = renderToStaticMarkup(<SessionProvider>{await ViewAsPage()}</SessionProvider>);
    expect(loadDemoPlans).toHaveBeenCalledOnce();
    expect(html).toContain("Demo: voting");
    expect(html).toContain("Demo: expired");
    expect(html).toContain("no guest link");
    for (const label of ["Organiser", "Friend", "Open as organiser", "Open as friend", "Open as guest"]) expect(html).toContain(label);
  });

  it("the page still opens when the API cannot be reached, and says so", async () => {
    setEnv("staging");
    vi.mocked(loadDemoPlans).mockRejectedValueOnce(new Error("down"));
    const html = renderToStaticMarkup(<SessionProvider>{await ViewAsPage()}</SessionProvider>);
    expect(html).toContain("Could not load the demo plans");
  });

  it("the guest route drops that link's guest cookie and goes to /p/<code>", async () => {
    setEnv("staging");
    const res = await guest("AbCd1234");
    expect(res.status).toBe(303);
    expect(res.headers.get("location")).toBe("/p/AbCd1234");
    const cookie = res.headers.get("set-cookie")!;
    expect(cookie).toMatch(/^pgt_AbCd1234=;/);
    expect(cookie).toContain("Max-Age=0");
    expect(cookie).toContain("Path=/");
    expect(cookie).toContain("HttpOnly");
  });

  it.each(["a", "has space1", "../../x123", "toolongcode-1234567"])("refuses a bad code %j and sets no cookie", async (code) => {
    setEnv("staging");
    const res = await guest(code);
    expect(res.status).toBe(400);
    expect(res.headers.get("set-cookie")).toBeNull();
  });
});

it("both are rendered per request, never baked in at build time", () => {
  expect(pageDynamic).toBe("force-dynamic");
  expect(routeDynamic).toBe("force-dynamic");
});
