import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { fullAddress } from "../src/public-address";

const asked = vi.hoisted(() => ({ headers: {} as Record<string, string> }));
vi.mock("next/headers", () => ({ headers: async () => new Headers(asked.headers) }));

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.resetModules();
  asked.headers = {};
});

describe("the API address", () => {
  it("a path is for the browser only: the web server never calls it", async () => {
    vi.stubEnv("NEXT_PUBLIC_API_URL", "/_api");
    vi.stubEnv("NEXT_PUBLIC_TONIGHTLY_API_URL", "/_api");
    vi.stubEnv("API_URL", "");
    vi.stubEnv("TONIGHTLY_API_URL", "");
    const config = await import("../src/consumer/lib/config");
    expect([config.API_URL, config.API_URL_SERVER]).toEqual(["/_api", "http://127.0.0.1:5185"]);
    expect([fullAddress("/_api"), fullAddress(""), fullAddress("http://api.test")]).toEqual([undefined, undefined, "http://api.test"]);
    const guest = await import("../app/(guest)/_lib/guest/backend");
    expect(guest.apiBase()).toBe("http://127.0.0.1:5185");
    vi.stubEnv("TONIGHTLY_ENV", "staging");
    expect(guest.apiBase()).toBeNull();
    vi.stubEnv("API_URL", "http://api.test");
    expect(guest.apiBase()).toBe("http://api.test");
  });
});

describe("the site address in links", () => {
  const origin = async () => (await import("../src/site-origin")).siteOrigin();

  it("follows the request when the build names none", async () => {
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", "");
    asked.headers = { host: "first.example.test", "x-forwarded-proto": "https" };
    expect(await origin()).toBe("https://first.example.test");
    asked.headers = { host: "127.0.0.1:5188", "x-forwarded-proto": "http" };
    expect(await origin()).toBe("http://127.0.0.1:5188");
    asked.headers = { host: "[::1]:5188" };
    expect(await origin()).toBe("http://[::1]:5188");
  });

  it("takes nothing but a host from the request", async () => {
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", "");
    for (const host of ["", "a.test/path", "user@a.test", "a.test, b.test", "a.test?x=1"]) {
      asked.headers = { host };
      expect(await origin()).toBe("http://127.0.0.1:5180");
    }
  });

  it("keeps a fixed address when the build names one", async () => {
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", "https://fixed.example.test/");
    asked.headers = { host: "other.example.test" };
    expect(await origin()).toBe("https://fixed.example.test");
  });

  it("in the browser is the address the page was opened from", async () => {
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", "");
    vi.stubGlobal("window", { location: { origin: "https://second.example.test" } });
    const { browserSiteUrl } = await import("../src/consumer/lib/useSiteUrl");
    expect(browserSiteUrl()).toBe("https://second.example.test");
    const { sendText } = await import("../src/consumer/plan/SendToGroup");
    const facts = { phase: "asking", rev: 1, changed: null, place: { name: "Made-up Grill", area: null, kind: "place" }, start: "2027-01-08T16:00:00Z", timeZone: "Africa/Nairobi", inCount: 1 };
    expect(sendText("abc12345", facts as never, "ask")).toContain("https://second.example.test/");
  });
});

it("the staging build names no site address", () => {
  const read = (f: string) => readFileSync(join(import.meta.dirname, "../../../infra/staging", f), "utf8");
  const build = read("web.Dockerfile");
  expect(build).toContain("NEXT_PUBLIC_API_URL=/_api");
  expect(build).toContain("NEXT_PUBLIC_TONIGHTLY_API_URL=/_api");
  expect(build).not.toMatch(/NEXT_PUBLIC_SITE_URL|PUBLIC_API_URL\b.*\$|127\.0\.0\.1|https?:\/\//);
  expect(read("compose.yaml")).not.toMatch(/PUBLIC_API_URL:|PUBLIC_SITE_URL:/);
});
