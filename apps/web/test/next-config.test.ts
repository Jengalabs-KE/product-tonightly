import { afterEach, describe, expect, it, vi } from "vitest";

async function csp(env: Record<string, string | undefined>): Promise<string> {
  vi.resetModules();
  vi.unstubAllEnvs();
  for (const k of ["NEXT_PUBLIC_STORAGE_ORIGIN", "NEXT_PUBLIC_SUPABASE_URL"]) vi.stubEnv(k, env[k] ?? "");
  const mod = (await import("../next.config")).default;
  const rules = await mod.headers!();
  return rules[0]!.headers.find((h) => h.key === "Content-Security-Policy")!.value;
}
const part = (policy: string, name: string) => policy.split("; ").find((p) => p.startsWith(name))!;

afterEach(() => vi.unstubAllEnvs());

describe("Content-Security-Policy and the Storage origin", () => {
  it("names the Storage origin in connect-src and img-src", async () => {
    const p = await csp({ NEXT_PUBLIC_STORAGE_ORIGIN: "https://files.example.test/bucket" });
    expect(part(p, "connect-src")).toContain("https://files.example.test");
    expect(part(p, "img-src")).toContain("https://files.example.test");
  });

  it("falls back to the Supabase URL", async () => {
    const p = await csp({ NEXT_PUBLIC_SUPABASE_URL: "https://proj.supabase.test" });
    expect(part(p, "connect-src")).toContain("https://proj.supabase.test");
    expect(part(p, "img-src")).toContain("https://proj.supabase.test");
  });

  it("is unchanged when nothing is configured", async () => {
    const p = await csp({});
    expect(part(p, "img-src")).toBe("img-src 'self' data: blob: https://tiles.openfreemap.org");
    expect(part(p, "connect-src")).not.toContain("supabase");
  });
});
