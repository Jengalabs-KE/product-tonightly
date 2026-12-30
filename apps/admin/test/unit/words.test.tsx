/**
 * No code word on the console's pages: every state, outcome and service the code can write has its words.
 * The lists are read from the source that writes them (migrations, the API, the agents, discovery), so a
 * new value without words fails here.
 */
import * as React from "react";
import { readFileSync, readdirSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import * as w from "../../src/lib/words.ts";
import { AGENTS, REPORT_ACTIONS, QUEUE_DECISIONS, TRENDING_STATUSES } from "../../src/contract/admin.ts";

(globalThis as { React?: unknown }).React = React;

const h = vi.hoisted(() => ({ data: {} as Record<string, unknown> }));
vi.mock("server-only", () => ({}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push() {}, refresh() {} }), notFound: () => { throw new Error("NOT_FOUND"); } }));
vi.mock("next/link", () => ({ default: (p: { href: string; children?: React.ReactNode }) => <a href={p.href}>{p.children}</a> }));
vi.mock("@/src/server/actions.ts", () => ({ runAdminAction: vi.fn() }));
vi.mock("@/src/server/session.ts", () => ({ requireStaff: async () => ({ userId: "me", firstName: "Wairimu", roles: ["founder"], accessToken: "t" }) }));
vi.mock("@/src/components/ActionForm.tsx", () => ({ ActionForm: (p: { children?: React.ReactNode }) => <form>{p.children}</form> }));
vi.mock("@/src/server/data.ts", () => ({
  agentOverview: async () => h.data.agents,
  placeSearch: async () => h.data.places ?? [],
  eventList: async () => h.data.events ?? [],
  costOverview: async () => h.data.cost,
  staffNames: async () => ({}),
}));

const root = new URL("../../../../", import.meta.url);
const file = (path: string) => readFileSync(new URL(path, root), "utf8");
const migrations = readdirSync(new URL("supabase/migrations/", root)).filter((f) => f.endsWith(".sql")).sort();
const sql = migrations.map((f) => file(`supabase/migrations/${f}`).replace(/--.*$/gm, "")).join("\n");
const quoted = (s: string) => [...s.matchAll(/["']([^"']+)["']/g)].map((m) => m[1]!);

/** The values the newest check on this column lets in. */
function allowed(table: string, column: string): string[] {
  const statements = [...sql.matchAll(new RegExp(`(?:create table public\\.${table} \\([\\s\\S]*?\\n\\);|alter table public\\.${table}\\s[^;]*;)`, "g"))];
  const lists = statements.flatMap((s) => [...s[0].matchAll(new RegExp(`check\\s*\\(\\s*${column} in\\s*\\(([^)]*)\\)`, "g"))]);
  const last = lists.at(-1);
  if (!last) throw new Error(`no list found for ${table}.${column}`);
  return quoted(last[1]!);
}
/** The list after a marker in a source file, up to the closing mark. */
function listed(path: string, from: RegExp, to: string): string[] {
  const s = file(path);
  const at = from.exec(s);
  if (!at) throw new Error(`no list found in ${path}`);
  const rest = s.slice(at.index + at[0].length);
  return quoted(rest.slice(0, rest.indexOf(to)));
}
function hasWords(words: Readonly<Record<string, string>>, values: string[]) {
  expect(values.length).toBeGreaterThan(0);
  expect(values.filter((v) => !Object.hasOwn(words, v))).toEqual([]);
  for (const v of values) expect(words[v]).not.toMatch(/[a-z]_[a-z]/);
}

const ANSWER = "services/agents/src/finder/answer.ts";
const kinds = [...file(ANSWER).matchAll(/\(Base & \{\s*kind: '([a-z_]+)';/g)].map((m) => m[1]!);
const readBy = listed(ANSWER, /const PARSED_BY[^=]*= \[/, "]");
const paidWhy = listed("apps/api/src/modules/ask/paid.ts", /ok: false; why: /, "}");
const services = [
  ...listed("services/agents/src/finder/limits.ts", /export const SERVICES = \[/, "]"),
  ...listed("services/discovery/src/discovery/budget.py", /^SERVICE = /m, "\n"),
  ...[...file("apps/api/src/modules/whatsapp/runtime.ts").matchAll(/values \(\$\{r\.day\}, '([a-z_]+)'/g)].map((m) => m[1]!),
];

describe("every state, outcome and service the code can write has its words", () => {
  it.each<[string, Readonly<Record<string, string>>, () => string[]]>([
    ["takedown state", w.TAKEDOWN_STATE, () => allowed("takedown_requests", "state")],
    ["takedown channel", w.TAKEDOWN_CHANNEL, () => allowed("takedown_requests", "channel")],
    ["takedown ask", w.TAKEDOWN_ASK, () => [...allowed("takedown_requests", "scope"), ...allowed("takedown_requests", "request_type")]],
    ["takedown asker", w.TAKEDOWN_ASKER, () => allowed("takedown_requests", "relation")],
    ["booking state", w.BOOKING_STATE, () => allowed("bookings", "state")],
    ["booking cause", w.BOOKING_CAUSE, () => allowed("booking_events", "cause")],
    ["breaker state", w.BREAKER_STATE, () => [...sql.slice(sql.lastIndexOf("function private.b28_breaker_state")).split("$$")[1]!.matchAll(/(?:then|else) '([a-z0-9_]+)'/g)].map((m) => m[1]!)],
    ["service", w.SERVICE, () => services],
    ["agent", w.AGENT, () => [...allowed("agent_runs", "agent"), ...AGENTS, "booking_agent"]],
    ["agent step result", w.ACTION_RESULT, () => allowed("agent_actions", "result")],
    ["Ask ending", w.RUN_KIND, () => kinds],
    ["Ask reader", w.RUN_READ_BY, () => readBy],
    ["why no draft", w.DRAFT_WHY, () => ["model", ...paidWhy]],
    ["listing status", w.LISTING_STATUS, () => [...allowed("places", "listing_status"), ...allowed("events", "listing_status")]],
    ["place status", w.PLACE_STATUS, () => allowed("places", "status")],
    ["event status", w.EVENT_STATUS, () => allowed("events", "status")],
    ["claim status", w.CLAIM_STATUS, () => allowed("venue_claims", "status")],
    ["claim decision", w.CLAIM_DECISION, () => listed("apps/admin/src/contract/admin.ts", /"claim\.decide"[\s\S]*?decision: z\.enum\(\[/, "]").map((d) => `claim.${d}`)],
    ["post status", w.POST_STATUS, () => [...allowed("takes", "status"), ...allowed("take_comments", "status")]],
    ["account status", w.ACCOUNT_STATUS, () => allowed("users", "status")],
    ["report decision", w.REPORT_DECISION, () => [...REPORT_ACTIONS, "appeal_upheld", "appeal_overturned"]],
    ["queue decision", w.QUEUE_DECISION, () => [...QUEUE_DECISIONS]],
    ["source decision", w.SOURCE_ACTION, () => allowed("source_decisions", "action")],
    ["trending state", w.TRENDING_STATE, () => [...TRENDING_STATUSES]],
    ["tester state", w.TESTER_STATE, () => listed("apps/admin/src/testers/contract.ts", /\n {2}state: /, ";")],
  ])("%s", (_name, words, values) => hasWords(words, values()));

  it("a run's outcome reads as words in every shape the code writes", () => {
    const outcomes = [
      "picked:1", "picked:3", "drafted", "drafted:rules:model", ...paidWhy.map((y) => `drafted:rules:${y}`),
      ...kinds.flatMap((k) => readBy.flatMap((r) => [`${k}:${r}`, `${k}:cached:${r}`])),
    ];
    for (const o of outcomes) expect(w.runOutcomeWords(o), o).not.toMatch(/[a-z]_[a-z]|[a-z]:[a-z0-9]/);
    expect(w.runOutcomeWords("refused:rules")).toBe("refused, read by the fixed rules");
    expect(w.runOutcomeWords("picked:1")).toBe("suggested 1 place");
  });
});

/** The words on a page, without the codes its forms send. */
const seen = (node: React.ReactNode) =>
  renderToStaticMarkup(<>{node}</>).replace(/<[^>]*>/g, " ").replace(/&#x27;/g, "'");

describe("the pages use the words", () => {
  it("Agents: agents, outcomes, step results and paused agents", async () => {
    h.data.agents = {
      byAgent: [{ agent: "take_helper", runs: 1, failed: 1, cost: 0, latency: [] }],
      failedRuns: [{ id: "run1", agent: "take_helper", outcome: "refused:cached:rules", started_at: "2026-12-22T08:00:00Z" }],
      actions: [{ seq: 1, actor: "booking_agent", action: "send", target_table: "bookings", target_id: null, result: "refused", refusal_reason: "no_approval", created_at: "2026-12-22T08:00:00Z" }],
      active: [{ id: "p1", scope: "agent", target: "plan_manager", reason: "Checking", created_at: "2026-12-22T08:00:00Z" }],
      ended: [], venueNames: {}, liftedBy: {},
    };
    const Agents = (await import("../../app/(console)/agents/page.tsx")).default;
    const text = seen(await Agents({}));
    for (const said of ["Take helper", "refused, read by the fixed rules, answer saved from before", "booking agent", "plan manager", "no approval", "A run that broke part-way leaves no row here"])
      expect(text).toContain(said);
    expect(text).not.toMatch(/take_helper|booking_agent|plan_manager|no_approval|refused:/);
  });

  it("Cost: the runs table", async () => {
    const day = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Nairobi" }).format(new Date());
    h.data.cost = {
      budgets: [], stage: "build", breaker: null,
      spend: [{ day, service: "agent:plan_manager", runs: 1, failed: 0, cost_micro_usd: 1 }, { day, service: "discovery:osm_places", runs: 1, failed: 0, cost_micro_usd: 1 }],
    };
    const Cost = (await import("../../app/(console)/cost/page.tsx")).default;
    const text = seen(await Cost());
    expect(text).toContain("plan manager");
    expect(text).toContain("discovery runs: osm places");
    expect(text).not.toMatch(/agent:|discovery:|plan_manager/);
  });

  it("Places and Events lists", async () => {
    h.data.places = [{ id: "p1", name: "Made-up Grill", category: "bar", status: "closed_permanently", listing_status: "candidate" }];
    h.data.events = [{ id: "e1", title: "Made-up Night", status: "sold_out", listing_status: "candidate", starts_at: "2027-01-02T18:00:00Z" }];
    const Places = (await import("../../app/(console)/places/page.tsx")).default;
    const Events = (await import("../../app/(console)/events/page.tsx")).default;
    const text = seen(await Places({ searchParams: Promise.resolve({ q: "grill" }) })) + seen(await Events({ searchParams: Promise.resolve({}) }));
    for (const said of ["closed for good", "not published yet", "sold out"]) expect(text).toContain(said);
    expect(text).not.toMatch(/closed_permanently|sold_out/);
  });

  /** pxwalk14 round 2, major 1: a list that is cut says so. */
  it("the Events list says when it is cut", async () => {
    const Events = (await import("../../app/(console)/events/page.tsx")).default;
    const many = (n: number) => Array.from({ length: n }, (_, i) => ({ id: `e${i}`, title: "Made-up Night", status: "scheduled", listing_status: "live", starts_at: "2027-01-02T18:00:00Z" }));
    h.data.events = many(200);
    expect(seen(await Events({ searchParams: Promise.resolve({ q: "night" }) }))).toContain("These are the first 200.");
    h.data.events = many(199);
    expect(seen(await Events({ searchParams: Promise.resolve({ q: "night" }) }))).not.toContain("These are the first");
  });
});
