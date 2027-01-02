import { readFileSync } from "node:fs";
import { join } from "node:path";
import { isValidElement, type ReactElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { FORBIDDEN_COLUMNS } from "../../src/lib/columns.ts";
import { canOpen } from "../../src/lib/roles.ts";
import type { StaffRole } from "../../src/contract/admin.ts";
import type { Staff } from "../../src/server/session.ts";

// ---- Test doubles: a staff member we can change, a database client that records its calls, ----
// ---- and the shared `claim.decide` door.                                                    ----

const SECRET = "SEALED-CONTACT-+254700000000-owner@secret.example.test";
const ID_A = "00000000-0000-4000-8000-0000000000a1";
const ID_B = "00000000-0000-4000-8000-0000000000b2";
const ID_C = "00000000-0000-4000-8000-0000000000c3";

const state = vi.hoisted(() => ({
  roles: ["curator"] as string[],
  calls: [] as { table: string; select?: string; count?: string; limit?: number; filters: [string, ...unknown[]][]; order: [string, unknown][] }[],
  data: {} as Record<string, unknown[]>,
  runAction: vi.fn(),
}));

class Query {
  call: (typeof state.calls)[number];
  constructor(table: string) {
    this.call = { table, filters: [], order: [] };
    state.calls.push(this.call);
  }
  select(cols: string, opts?: { count?: string }) {
    this.call.select = cols;
    this.call.count = opts?.count;
    return this;
  }
  eq(col: string, v: unknown) {
    this.call.filters.push(["eq", col, v]);
    return this;
  }
  neq(col: string, v: unknown) {
    this.call.filters.push(["neq", col, v]);
    return this;
  }
  order(col: string, o?: unknown) {
    this.call.order.push([col, o]);
    return this;
  }
  limit(n: number) {
    this.call.limit = n;
    return this;
  }
  /** Every row the filters match, before the limit (what `count: "exact"` counts). */
  matching() {
    const all = state.data[this.call.table] ?? [];
    return all.filter((r) =>
      this.call.filters.every(([op, col, v]) => {
        const cell = (r as Record<string, unknown>)[col as string];
        return op === "eq" ? cell === v : cell !== v;
      }),
    );
  }
  rows() {
    const all = this.matching();
    return this.call.limit === undefined ? all : all.slice(0, this.call.limit);
  }
  maybeSingle() {
    return Promise.resolve({ data: this.rows()[0] ?? null, error: null });
  }
  then<T = { data: unknown; count: number | null; error: null }, U = never>(
    ok?: ((v: { data: unknown; count: number | null; error: null }) => T | PromiseLike<T>) | null,
    bad?: ((e: unknown) => U | PromiseLike<U>) | null,
  ) {
    return Promise.resolve({ data: this.rows(), count: this.call.count === "exact" ? this.matching().length : null, error: null }).then(ok, bad);
  }
}

vi.mock("@/src/server/supabase.ts", () => ({ staffClient: () => ({ from: (t: string) => new Query(t) }) }));
vi.mock("@/src/server/api/index.ts", () => ({ runAction: (...a: unknown[]) => state.runAction(...a) }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
  redirect: (to: string) => {
    throw new Error(`NEXT_REDIRECT ${to}`);
  },
  useRouter: () => ({}),
}));
// The real requireStaff reads the session cookie; this one applies the same role check (canOpen).
vi.mock("@/src/server/session.ts", async () => {
  const { canOpen: open } = await import("../../src/lib/roles.ts");
  return {
    requireStaff: async (screen?: "claims") => {
      const staff = { userId: "u1", roles: state.roles, accessToken: "t", aal: "aal2" };
      if (screen && !open(screen, staff.roles as never)) throw new Error("NEXT_NOT_FOUND");
      return staff;
    },
  };
});

import { decideClaim } from "../../app/(console)/claims/actions.ts";
import { PENDING_LIMIT, claimDetail, claimQueue } from "../../app/(console)/claims/data.ts";
import { CLAIM_COLUMNS, oldestFirst, parseDecision, toClaimView } from "../../app/(console)/claims/model.ts";
import Claims from "../../app/(console)/claims/page.tsx";
import ClaimPage from "../../app/(console)/claims/[id]/page.tsx";
import { DecisionForm, DecisionView } from "../../app/(console)/claims/DecisionForm.tsx";

const place = { id: "00000000-0000-4000-8000-0000000000f1", name: "Fixture Grill", address: "1 Test Road", locality: "Westlands", website: "https://grill.example.test", is_claimed: false };

/** A made-up claim row. The sealed fields are in it on purpose: a screen must not pass them on. */
function row(over: Record<string, unknown>) {
  return {
    id: ID_A,
    place_id: place.id,
    channel: "app",
    method: "documents",
    status: "pending",
    verified_at: null,
    ended_at: null,
    terms_version: "v1",
    venue_name: null,
    area: null,
    claimant_name: null,
    role: null,
    contact_type: null,
    venue_link: null,
    whatsapp_bookings: false,
    evidence_paths: [],
    created_at: "2026-12-01T08:00:00Z",
    places: place,
    contact: SECRET,
    contact_enc: SECRET,
    contact_hash: SECRET,
    user_id: SECRET,
    ...over,
  };
}

const form = (o: Record<string, string>) => ({ get: (k: string) => o[k] ?? null });

beforeEach(() => {
  state.roles = ["curator"];
  state.calls = [];
  state.data = {};
  state.runAction.mockReset();
  state.runAction.mockResolvedValue({ ok: true, result: { status: "verified" } });
});

describe("pending claims list, oldest first, with their proof", () => {
  it("sorts oldest first and keeps equal times in a fixed order", () => {
    const sorted = oldestFirst([
      { id: ID_C, createdAt: "2026-12-02T08:00:00Z" },
      { id: ID_B, createdAt: "2026-12-01T08:00:00Z" },
      { id: ID_A, createdAt: "2026-12-01T08:00:00Z" },
    ]);
    expect(sorted.map((c) => c.id)).toEqual([ID_A, ID_B, ID_C]);
  });

  it("asks the database for pending claims in created_at order", async () => {
    state.data.venue_claims = [row({ id: ID_A })];
    await claimQueue({ accessToken: "t" } as Staff);
    const pending = state.calls.find((c) => c.filters.some(([op, col, v]) => op === "eq" && col === "status" && v === "pending"))!;
    expect(pending.order[0]).toEqual(["created_at", { ascending: true }]);
    expect(pending.select).toContain(CLAIM_COLUMNS);
  });

  it("shows each pending claim, oldest first, with its proof", async () => {
    state.data.venue_claims = [
      row({ id: ID_C, created_at: "2026-12-02T08:00:00Z", method: "site_link", venue_link: "https://grill.example.test/about" }),
      row({ id: ID_A, created_at: "2026-12-01T08:00:00Z", method: "documents", evidence_paths: ["claims/u/licence.pdf", "claims/u/lease.png"] }),
      row({ id: ID_B, created_at: "2026-12-01T09:00:00Z", method: "code", status: "verified" }),
    ];
    const html = renderToStaticMarkup(await Claims());
    const rows = html.split('data-testid="claim-row"').slice(1);
    expect(rows).toHaveLength(2); // the verified one is not waiting
    expect(rows[0]).toContain(ID_A);
    expect(rows[0]).toContain("2 documents");
    expect(rows[0]).toContain("Documents");
    expect(rows[1]).toContain(ID_C);
    expect(rows[1]).toContain("venue link");
  });

  it("the detail shows the proof: method, venue link and document names", async () => {
    state.data.venue_claims = [row({ id: ID_A, method: "documents", venue_link: "https://grill.example.test/about", evidence_paths: ["claims/u/licence.pdf"] })];
    const html = renderToStaticMarkup(await ClaimPage({ params: Promise.resolve({ id: ID_A }) }));
    const proof = html.slice(html.indexOf('data-testid="claim-proof"'));
    expect(proof).toContain("Documents");
    expect(proof).toContain("https://grill.example.test/about");
    expect(proof).toContain("licence.pdf");
    expect(proof).not.toContain("claims/u/"); // the folder (which names the claimant) stays out
  });

  it("the listed website says whether somebody checked that it is the venue's own (pxl6r)", async () => {
    const mark = { place_id: place.id, url: place.website, checked_by_kind: "person", checked_by: "u1", how: "opened it", checked_at: "2026-12-21T08:00:00Z" };
    const words = async () => {
      const html = renderToStaticMarkup(await ClaimPage({ params: Promise.resolve({ id: ID_A }) }));
      return html.slice(html.indexOf('data-testid="claim-site"'));
    };
    state.data.venue_claims = [row({ id: ID_A, places: place })];
    expect(await words()).toContain("Nobody has opened it");
    state.data.place_website_checks = [mark];
    expect(await words()).toMatch(/^[^<]*Checked by staff, .*opened it/);
    state.data.place_website_checks = [];
  });

  it("a link that is not http(s) is never made clickable", () => {
    expect(toClaimView(row({ venue_link: "javascript:alert(1)" })).venueLink).toBeNull();
  });

  it("says whether a signed-in claimant asked as owner or manager (approving grants that role)", () => {
    expect(toClaimView(row({ method: "site_link", role: "manager", claimant_name: null })).claimant).toBe("Signed-in app user (manager)");
    expect(toClaimView(row({ role: null, claimant_name: null })).claimant).toBe("Signed-in app user");
  });
});

describe("the pending list says when more claims are waiting than it shows", () => {
  const many = (n: number) =>
    Array.from({ length: n }, (_, i) => row({ id: `00000000-0000-4000-8000-${String(i).padStart(12, "0")}`, created_at: new Date(Date.UTC(2026, 10, 1, 0, i)).toISOString() }));

  it("201 pending claims: 200 rows and the note 'showing the oldest 200 of 201'", async () => {
    state.data.venue_claims = many(PENDING_LIMIT + 1);
    const html = renderToStaticMarkup(await Claims());
    expect(html.split('data-testid="claim-row"').slice(1)).toHaveLength(200);
    expect(html).toContain('data-testid="claims-limit"');
    expect(html.replace(/<!-- -->/g, "")).toContain("showing the oldest 200 of 201");
    const pending = state.calls.find((c) => c.filters.some(([op, col, v]) => op === "eq" && col === "status" && v === "pending"))!;
    expect(pending.count).toBe("exact");
    expect(pending.limit).toBe(200);
  });

  it("exactly 200 pending claims: every row and no note", async () => {
    state.data.venue_claims = many(PENDING_LIMIT);
    const html = renderToStaticMarkup(await Claims());
    expect(html.split('data-testid="claim-row"').slice(1)).toHaveLength(200);
    expect(html).not.toContain("claims-limit");
    expect(html).not.toContain("showing the oldest");
  });

  it("below the limit the total is the number waiting", async () => {
    state.data.venue_claims = many(3);
    const q = await claimQueue({ accessToken: "t" } as Staff);
    expect(q.pendingTotal).toBe(3);
    expect(q.pending).toHaveLength(3);
  });
});

describe("approve and reject each need a reason", () => {
  it.each(["verify", "reject"] as const)("%s without a reason is refused before anything is sent", async (decision) => {
    for (const reason of ["", "  ", "no"]) {
      const fd = new FormData();
      fd.set("claimId", ID_A);
      fd.set("decision", decision);
      fd.set("reason", reason);
      const r = await decideClaim({}, fd);
      expect(r.ok).toBe(false);
      expect(r.message).toMatch(/reason/i);
    }
    expect(state.runAction).not.toHaveBeenCalled();
  });

  it.each([
    ["verify", "Licence matches the listing"],
    ["reject", "Documents do not match"],
  ] as const)("%s with a reason sends claim.decide with that reason", async (decision, reason) => {
    const fd = new FormData();
    fd.set("claimId", ID_A);
    fd.set("decision", decision);
    fd.set("reason", `  ${reason}  `);
    const r = await decideClaim({}, fd);
    expect(r.ok).toBe(true);
    expect(state.runAction).toHaveBeenCalledTimes(1);
    expect(state.runAction.mock.calls[0]![1]).toBe("claim.decide");
    expect(state.runAction.mock.calls[0]![2]).toEqual({ claimId: ID_A, decision, reason });
  });

  it("the form text parser checks the ID, the decision, the length and the optional place", () => {
    expect(parseDecision(form({ claimId: "x", decision: "verify", reason: "fine" }))).toMatchObject({ ok: false });
    expect(parseDecision(form({ claimId: ID_A, decision: "delete", reason: "fine" }))).toMatchObject({ ok: false });
    expect(parseDecision(form({ claimId: ID_A, decision: "reject", reason: "x".repeat(501) }))).toMatchObject({ ok: false });
    expect(parseDecision(form({ claimId: ID_A, decision: "verify", reason: "fine", placeId: "nope" }))).toMatchObject({ ok: false });
    expect(parseDecision(form({ claimId: ID_A, decision: "verify", reason: "fine", placeId: place.id }))).toEqual({
      ok: true,
      input: { claimId: ID_A, decision: "verify", reason: "fine", placeId: place.id },
    });
  });

  it("a refusal from the shared door is shown to the person, not hidden", async () => {
    state.runAction.mockResolvedValue({ ok: false, error: { code: "conflict", message: "this place already has a verified claim; end that one first" } });
    const fd = new FormData();
    fd.set("claimId", ID_A);
    fd.set("decision", "verify");
    fd.set("reason", "Licence matches");
    expect(await decideClaim({}, fd)).toMatchObject({ ok: false, message: "this place already has a verified claim; end that one first" });
  });
});

describe("only staff with the claims role can decide", () => {
  const fd = () => {
    const f = new FormData();
    f.set("claimId", ID_A);
    f.set("decision", "reject");
    f.set("reason", "Not the owner");
    return f;
  };

  it("curator, ops and founder may open claims; moderator and a member may not", () => {
    for (const r of ["curator", "ops", "founder"] as StaffRole[]) expect(canOpen("claims", [r])).toBe(true);
    expect(canOpen("claims", ["moderator"])).toBe(false);
    expect(canOpen("claims", [])).toBe(false);
  });

  it.each([[["moderator"]], [[]]])("the decision action does nothing for roles %j", async (roles) => {
    state.roles = roles;
    await expect(decideClaim({}, fd())).rejects.toThrow("NEXT_NOT_FOUND");
    expect(state.runAction).not.toHaveBeenCalled();
  });

  it("the list and the detail are closed to them too", async () => {
    state.roles = ["moderator"];
    await expect(Claims()).rejects.toThrow("NEXT_NOT_FOUND");
    await expect(ClaimPage({ params: Promise.resolve({ id: ID_A }) })).rejects.toThrow("NEXT_NOT_FOUND");
    expect(state.calls).toHaveLength(0); // nothing was read
  });

  it("every claims entry point asks for the claims screen", () => {
    for (const f of ["page.tsx", "[id]/page.tsx", "actions.ts"]) {
      expect(readFileSync(join(import.meta.dirname, "../../app/(console)/claims", f), "utf8"), f).toContain('requireStaff("claims")');
    }
  });

  it("the shared door refuses a role without the claim action (moderator)", async () => {
    vi.resetModules();
    vi.doUnmock("@/src/server/api/index.ts");
    const { runAction } = await import("../../src/server/api/index.ts");
    const r = await runAction({ userId: "u", roles: ["moderator"], accessToken: "t", aal: "aal2" } as unknown as Staff, "claim.decide", {
      claimId: ID_A,
      decision: "reject",
      reason: "No",
    });
    expect(r).toEqual({ ok: false, error: { code: "forbidden", message: "Your role cannot do that." } });
  });
});

describe("the claimant's contact is never shown", () => {
  it("no column the claims screens read is a sealed one", () => {
    const names = CLAIM_COLUMNS.split(",").map((c) => c.trim());
    for (const bad of FORBIDDEN_COLUMNS) expect(names).not.toContain(bad);
    expect(names).not.toContain("contact");
    expect(names).not.toContain("user_id");
    expect(names).not.toContain("*");
  });

  it("the view copies named fields only, so a contact on the row goes no further", () => {
    expect(JSON.stringify(toClaimView(row({ claimant_name: "Test Owner", channel: "site", contact_type: "email" })))).not.toContain("SEALED");
  });

  it("the list and the detail pages never print a contact, even when the row carries one", async () => {
    state.data.venue_claims = [row({ id: ID_A, channel: "site", claimant_name: "Test Owner", role: "owner", contact_type: "phone", whatsapp_bookings: true })];
    const list = renderToStaticMarkup(await Claims());
    const detail = renderToStaticMarkup(await ClaimPage({ params: Promise.resolve({ id: ID_A }) }));
    for (const html of [list, detail]) {
      expect(html).not.toContain("SEALED");
      expect(html).not.toContain("254700000000");
      expect(html).not.toContain("secret.example");
    }
    expect(detail).toContain("Sealed");
    expect(detail).toContain("Test Owner");
  });

  it("the reads send the named columns and never ask for every column", async () => {
    state.data.venue_claims = [row({ id: ID_A })];
    await claimQueue({ accessToken: "t" } as Staff);
    await claimDetail({ accessToken: "t" } as Staff, ID_A);
    for (const c of state.calls) if (c.table === "venue_claims") expect(c.select).not.toMatch(/(^|[ ,(])\*/);
    const src = ["data.ts", "actions.ts", "model.ts"].map((f) => readFileSync(join(import.meta.dirname, "../../app/(console)/claims", f), "utf8")).join("\n");
    expect(src).not.toMatch(/\.select\(\s*["'`]\*/);
  });
});

describe("the decision view keeps the confirmation after the claim is decided", () => {
  const view = (status: string, st: { ok?: boolean; message?: string }) =>
    renderToStaticMarkup(
      <DecisionView claimId={ID_A} needsPlace={false} needsCheck={false} status={status} state={st} pending={false} action={() => {}} />,
    );
  const noForm = (html: string) => {
    expect(html).not.toContain("<form");
    expect(html).not.toContain("<button");
    expect(html).not.toContain("<textarea");
    expect(html).not.toContain('data-testid="claim-decision"');
    expect(html).toContain("It cannot be decided again.");
  };

  it.each([
    ["rejected", "Claim rejected."],
    ["verified", "Claim approved."],
  ])("a %s claim whose action state is ok shows %s with role=status and no form", (status, message) => {
    const html = view(status, { ok: true, message });
    expect(html).toContain(message);
    expect(html).toContain('role="status"');
    noForm(html);
  });

  it("a decided claim after a reload (empty action state) shows no confirmation", () => {
    for (const status of ["rejected", "verified"]) {
      const html = view(status, {});
      expect(html).not.toContain("Claim rejected.");
      expect(html).not.toContain("Claim approved.");
      expect(html).not.toContain('role="status"');
      noForm(html);
    }
  });

  it("a pending claim still shows the form, and a refused decision shows role=alert", () => {
    const html = view("pending", { ok: false, message: "Give a reason." });
    expect(html).toContain('data-testid="claim-decision"');
    expect(html).toContain("Approve");
    expect(html).toContain("Reject");
    expect(html).toContain("Give a reason.");
    expect(html).toContain('role="alert"');
  });

  it("the page renders a decided claim through DecisionForm's view", async () => {
    state.data.venue_claims = [row({ id: ID_A, status: "rejected", ended_at: "2026-12-02T09:00:00Z" })];
    const tree = (await ClaimPage({ params: Promise.resolve({ id: ID_A }) })) as ReactElement<{ children: ReactNode }>;
    const found: Array<{ status?: string }> = [];
    const walk = (n: ReactNode): void => {
      if (Array.isArray(n)) return n.forEach(walk);
      if (!isValidElement(n)) return;
      const el = n as ReactElement<{ children?: ReactNode; status?: string }>;
      if (el.type === DecisionForm) found.push(el.props);
      walk(el.props.children);
    };
    walk(tree);
    expect(found).toHaveLength(1); // always mounted, so its state survives the refresh
    expect(found[0]!.status).toBe("rejected");
    const html = renderToStaticMarkup(tree);
    expect(html).toContain("This claim is rejected. It cannot be decided again.");
    expect(html).not.toContain('data-testid="claim-decision"');
  });
});

describe("the audit trail on the detail", () => {
  // Shaped like a real row: the column actor_role is always "service_role" (the decision runs over
  // a service connection); the staff member's role is in detail.staff_role.
  const audit = (detail: Record<string, unknown>) => ({
    target_table: "venue_claims",
    target_id: ID_A,
    seq: 1,
    action: "admin.claim.reject",
    actor_role: "service_role",
    detail,
    created_at: "2026-12-02T09:00:00Z",
  });

  it("shows the decision, the staff role and the reason, never service_role", async () => {
    state.data.venue_claims = [row({ id: ID_A, status: "rejected", ended_at: "2026-12-02T09:00:00Z" })];
    state.data.audit_log = [audit({ reason: "Documents do not match", staff_role: "curator" })];
    const html = renderToStaticMarkup(await ClaimPage({ params: Promise.resolve({ id: ID_A }) }));
    expect(html).toContain("<td>rejected</td>");
    expect(html).not.toContain("admin.claim");
    expect(html).toContain("<td>curator</td>");
    expect(html).toContain("Documents do not match");
    expect(html).not.toContain("service_role");
    expect(html).not.toContain('data-testid="claim-decision"'); // decided: no form
  });

  it("a row with no staff role shows a dash, not service_role", async () => {
    state.data.venue_claims = [row({ id: ID_A, status: "rejected", ended_at: "2026-12-02T09:00:00Z" })];
    state.data.audit_log = [audit({ reason: "Documents do not match" })];
    const html = renderToStaticMarkup(await ClaimPage({ params: Promise.resolve({ id: ID_A }) }));
    expect(html).toContain("<td>—</td>");
    expect(html).not.toContain("service_role");
  });

  it("reads only this claim's rows from the audit log", async () => {
    state.data.venue_claims = [row({ id: ID_A, status: "rejected" })];
    await claimDetail({ accessToken: "t" } as Staff, ID_A);
    const log = state.calls.find((c) => c.table === "audit_log")!;
    expect(log.filters).toEqual(
      expect.arrayContaining([
        ["eq", "target_table", "venue_claims"],
        ["eq", "target_id", ID_A],
      ]),
    );
  });
});

describe("a code claim says whether the code came back", () => {
  const NOT_BACK = "Not proven: the code has not come back from the listed number. Check this one another way.";
  const detail = async (id = ID_A) => renderToStaticMarkup(await ClaimPage({ params: Promise.resolve({ id }) }));
  const back = (over: Record<string, unknown> = {}) => ({ claim_id: ID_A, status: "pending", code_came_back: true, ...over });

  it("the list says not proven until the code came back", async () => {
    state.data.venue_claims = [row({ id: ID_A, method: "code" }), row({ id: ID_B, method: "code", created_at: "2026-12-02T08:00:00Z" })];
    state.data.admin_claim_codes = [back({ code_came_back: false }), back({ claim_id: ID_B })];
    const rows = renderToStaticMarkup(await Claims()).split('data-testid="claim-row"').slice(1);
    expect(rows[0]).toContain("WhatsApp code, not proven");
    expect(rows[0]).not.toContain("code to the listed number");
    expect(rows[1]).toContain("WhatsApp code, came back from the listed number");
    expect(rows[1]).not.toContain("not proven");
  });

  it("the claim says not proven, asks for another check, and offers the tick", async () => {
    state.data.venue_claims = [row({ id: ID_A, method: "code" })];
    state.data.admin_claim_codes = [back({ code_came_back: false })];
    const html = await detail();
    expect(html).toContain(NOT_BACK);
    expect(html).toContain("I checked this another way");
    expect(html).not.toContain("How they proved it");
  });

  it("with no answer from the server it is not proven", async () => {
    state.data.venue_claims = [row({ id: ID_A, method: "code" })];
    expect(await detail()).toContain(NOT_BACK);
    expect(renderToStaticMarkup(await Claims())).toContain("WhatsApp code, not proven");
  });

  it("a code that came back says so and needs no tick", async () => {
    state.data.venue_claims = [row({ id: ID_A, method: "code" })];
    state.data.admin_claim_codes = [back()];
    const html = await detail();
    expect(html).toContain("came back from the listed number");
    expect(html).not.toContain("Not proven");
    expect(html).not.toContain("I checked this another way");
  });

  it("other kinds of claim show no tick, and a decided claim does not ask for a check", async () => {
    state.data.venue_claims = [row({ id: ID_A, method: "site_link", venue_link: "https://grill.example.test" }), row({ id: ID_B, method: "code", status: "verified" })];
    expect(await detail(ID_A)).not.toContain("I checked this another way");
    const decided = await detail(ID_B);
    expect(decided).not.toContain("Check this one another way");
    expect(decided).toContain("No record here that the code came back");
  });

  it("asks the server for a yes or no only", async () => {
    state.data.venue_claims = [row({ id: ID_A, method: "code" })];
    await Claims();
    await detail();
    const asked = state.calls.filter((c) => c.table === "admin_claim_codes");
    expect(asked).toHaveLength(2);
    for (const c of asked) expect(["claim_id", "code_came_back"]).toContain(c.select);
    expect(state.calls.map((c) => c.table)).not.toContain("whatsapp_claim_codes");
  });

  const send = (o: Record<string, string>) => {
    const fd = new FormData();
    for (const [k, v] of Object.entries({ claimId: ID_A, decision: "verify", reason: "Phoned the number on its website", ...o })) fd.set(k, v);
    return decideClaim({}, fd);
  };

  it("sends the tick with an approval, and never without it or with a reject", async () => {
    await send({ checkedAnotherWay: "yes" });
    await send({});
    await send({ checkedAnotherWay: "yes", decision: "reject" });
    const sent = state.runAction.mock.calls.map((c) => c[2] as Record<string, unknown>);
    expect(sent[0]).toEqual({ claimId: ID_A, decision: "verify", reason: "Phoned the number on its website", checkedAnotherWay: true });
    expect(sent[1]).not.toHaveProperty("checkedAnotherWay");
    expect(sent[2]).not.toHaveProperty("checkedAnotherWay");
  });

  it("a refusal keeps what was typed", async () => {
    state.runAction.mockResolvedValue({ ok: false, error: { code: "conflict", message: "Not yet" } });
    const st = await send({ checkedAnotherWay: "yes", placeId: place.id });
    const html = renderToStaticMarkup(<DecisionView claimId={ID_A} needsPlace needsCheck status="pending" state={st} pending={false} action={() => {}} />);
    expect(html).toContain("Phoned the number on its website</textarea>");
    expect(html).toContain(`value="${place.id}"`);
    expect(html).toMatch(/<input[^>]*name="checkedAnotherWay"[^>]*checked=""/);
  });

  it("the trail says when a claim was checked another way", async () => {
    state.data.venue_claims = [row({ id: ID_A, method: "code", status: "verified" })];
    state.data.audit_log = [
      { target_table: "venue_claims", target_id: ID_A, action: "admin.claim.verify", detail: { reason: "Phoned them", staff_role: "curator", checked_another_way: true }, created_at: "2026-12-02T09:00:00Z" },
    ];
    expect((await detail()).replace(/<!-- -->/g, "")).toContain("Checked another way: Phoned them");
  });
});

describe("the contract takes the tick only with a reason", () => {
  it("claim.decide", async () => {
    const { adminActions } = await import("../../src/contract/admin.ts");
    const { input, sql } = adminActions["claim.decide"];
    const base = { claimId: ID_A, decision: "verify" };
    expect(input.safeParse({ ...base, checkedAnotherWay: true }).success).toBe(false);
    expect(input.safeParse({ ...base, checkedAnotherWay: true, reason: "Phoned them" }).data).toMatchObject({ checkedAnotherWay: true });
    expect(input.safeParse(base).success).toBe(true);
    expect(sql.args).toContain("checkedAnotherWay");
  });
});

describe("documents that cannot be opened here", () => {
  it("the claim says so, and what to do", async () => {
    state.data.venue_claims = [row({ id: ID_A, method: "documents", evidence_paths: ["claims/u/licence.pdf"] })];
    const html = renderToStaticMarkup(await ClaimPage({ params: Promise.resolve({ id: ID_A }) }));
    expect(html).toContain("cannot be opened here");
    expect(html).toContain("before you approve");
    expect(renderToStaticMarkup(await Claims())).toContain("1 document (cannot be opened here)");
  });

  it("a claim with no documents does not", async () => {
    state.data.venue_claims = [row({ id: ID_A, method: "site_link" })];
    expect(renderToStaticMarkup(await ClaimPage({ params: Promise.resolve({ id: ID_A }) }))).not.toContain("cannot be opened here");
  });
});
