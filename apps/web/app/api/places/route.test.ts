// pwalk1 m9: the map-pin address answers a failure in plain words, naming no setting, command or cause.
import { afterEach, describe, expect, it, vi } from "vitest";
import { GET } from "./route";

const rows = vi.hoisted(() => ({ fail: false }));
vi.mock("@tonightly/core", () => ({
  NAIROBI_BBOX: {},
  createApi: () => ({
    placePinRows: async () => {
      if (rows.fail) throw new Error("relation places_secret does not exist");
      return [];
    },
  }),
}));

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("GET /api/places when it cannot answer", () => {
  it("without its settings", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    for (const name of ["SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_URL", "SUPABASE_ANON_KEY", "NEXT_PUBLIC_SUPABASE_ANON_KEY"]) vi.stubEnv(name, "");
    const res = await GET();
    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ error: "Places cannot be loaded right now." });
  });
  it("when the database fails", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    vi.stubEnv("SUPABASE_URL", "http://db.test");
    vi.stubEnv("SUPABASE_ANON_KEY", "made-up");
    rows.fail = true;
    const res = await GET();
    expect(res.status).toBe(502);
    expect(await res.json()).toEqual({ error: "Places cannot be loaded right now." });
    expect(log).toHaveBeenCalled();
  });
});
