import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Staff } from "../../src/server/session.ts";

const state = vi.hoisted(() => ({
  evidence: ["claims/a/licence.pdf", "claims/a/utility.png"] as unknown,
  rpc: vi.fn(),
  signed: vi.fn(),
  serviceKey: "service-key-for-test" as string | null,
  adminKeys: [] as string[],
}));

vi.mock("@/src/server/env.ts", () => ({ env: () => ({ supabaseUrl: "http://127.0.0.1:1", serviceKey: state.serviceKey }) }));
vi.mock("../../src/server/env.ts", () => ({ env: () => ({ supabaseUrl: "http://127.0.0.1:1", serviceKey: state.serviceKey }) }));
vi.mock("../../src/server/supabase.ts", () => ({
  staffClient: () => ({
    from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: state.evidence === null ? null : { evidence_paths: state.evidence }, error: null }) }) }) }),
  }),
}));
vi.mock("@supabase/supabase-js", () => ({
  createClient: (_url: string, key: string) => {
    state.adminKeys.push(key);
    return { rpc: (...a: unknown[]) => state.rpc(...a), storage: { from: (b: string) => ({ createSignedUrl: (p: string, s: number) => state.signed(b, p, s) }) } };
  },
}));

import { DOCUMENT_LINK_SECONDS, openClaimDocument } from "../../src/server/claim-documents.ts";

const staff = { userId: "u", firstName: "A", roles: ["curator"], accessToken: "tok", aal: "aal2" } as Staff;
const CLAIM = "00000000-0000-4000-8000-0000000000a1";

beforeEach(() => {
  state.evidence = ["claims/a/licence.pdf", "claims/a/utility.png"];
  state.serviceKey = "service-key-for-test";
  state.adminKeys = [];
  state.rpc.mockReset().mockResolvedValue({ data: {}, error: null });
  state.signed.mockReset().mockResolvedValue({ data: { signedUrl: "http://x/signed?token=t" }, error: null });
});

describe("opening a claim document", () => {
  it("checks and logs through the database first, then signs a short link for the claim's own path", async () => {
    const r = await openClaimDocument(staff, CLAIM, 1);
    expect(r).toEqual({ ok: true, url: "http://x/signed?token=t" });
    expect(state.rpc).toHaveBeenCalledWith("staff_claim_document_open", { p_actor: "u", p_claim: CLAIM, p_path: "claims/a/utility.png" });
    expect(state.signed).toHaveBeenCalledWith("venue-claims", "claims/a/utility.png", DOCUMENT_LINK_SECONDS);
    expect(DOCUMENT_LINK_SECONDS).toBeLessThanOrEqual(300);
  });

  it("no link when the database refuses (wrong role): nothing is signed", async () => {
    state.rpc.mockResolvedValue({ data: null, error: { message: "not allowed for this staff role" } });
    const r = await openClaimDocument(staff, CLAIM, 0);
    expect(r.ok).toBe(false);
    expect(state.signed).not.toHaveBeenCalled();
  });

  it("an index outside the claim's list is refused before the database or storage is touched", async () => {
    for (const i of [2, -1, 1.5, Number.NaN]) expect((await openClaimDocument(staff, CLAIM, i)).ok, String(i)).toBe(false);
    expect(state.rpc).not.toHaveBeenCalled();
    expect(state.signed).not.toHaveBeenCalled();
  });

  it("without a service key it says so and signs nothing", async () => {
    state.serviceKey = null;
    const r = await openClaimDocument(staff, CLAIM, 0);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.message).toMatch(/SUPABASE_SERVICE_ROLE_KEY/);
    expect(state.rpc).not.toHaveBeenCalled();
    expect(state.signed).not.toHaveBeenCalled();
  });
});
