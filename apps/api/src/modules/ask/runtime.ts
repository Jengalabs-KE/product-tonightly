/**
 * Tilly inside the API: built once per process, on the database.
 *
 * - Level 1 reads our places and events through B25's search (catalog.ts).
 * - Caps and breakers live in `usage_counters` and `budget_days` (store.ts).
 * - The model, speech-to-text, web search and page reader come from TILLY_* settings
 *   (services/agents/src/live/config.ts). With no keys the model is the fixture with no
 *   recordings: every parse falls back to the rules and Tilly answers from our data. Web search
 *   stays off unless it is live (or TILLY_FIXTURE_WEB=1 in tests and local runs), so made-up
 *   fixture pages can never reach a real person.
 */
import { randomUUID } from "node:crypto";
import { asksPerDayFor } from "@tonightly/contracts";
import type { Deps } from "../../deps";
import { HttpEmbeddingProvider } from "../../../../../packages/ranking/src/index";
import {
  DEFAULT_TAGS,
  MVP_LIMITS,
  NAIROBI,
  createMockTools,
  createTilly,
  liveFromEnv,
  parsePrices,
  stepEstimates,
  systemClock,
  type BudgetAlert,
  type Clock,
  type Diet,
  type FinderLimits,
  type HardLimits,
  type IdMaker,
  type LiveSetup,
  type Meter,
  type ModelProvider,
  type PageExtract,
  type SpendHold,
  type StepEstimates,
  type SpeechToText,
  type Tilly,
  type UsagePort,
  type WebSearch,
} from "./agents";
import { DbCatalog, eventsOf, linkMaps } from "./catalog";
import { AnonUsage, DbBudget, DbUsage } from "./store";
import { MemoryVoiceStore, voiceStoreFrom, type VoiceStore } from "./voice";

/** pb2b: members' daily asks come from the one tier settings file, so the screens and the refusal agree. */
export const MEMBER_LIMITS = { ...MVP_LIMITS, requestsPerDay: asksPerDayFor("free") };

export interface AskRuntime {
  tilly: Tilly;
  usage: DbUsage;
  budget: DbBudget;
  catalog: DbCatalog;
  voice: VoiceStore | null;
  stt: SpeechToText;
  setup: Pick<LiveSetup, "modes" | "liveWeb">;
  limits: FinderLimits;
  clock: Clock;
  /** Worst-case cost per step at the configured prices. */
  est: StepEstimates;
  /** US$ a minute of speech to text, as configured (TILLY_STT_PRICE_PER_MIN). */
  sttPricePerMin: number;
}

/** What tests (and a local run) may swap in. Production builds everything from the settings. */
export interface AskRuntimeOptions {
  env?: NodeJS.ProcessEnv;
  model?: ModelProvider;
  web?: WebSearch;
  pages?: PageExtract;
  stt?: SpeechToText;
  voice?: VoiceStore | null;
  clock?: Clock;
  onAlert?: (a: BudgetAlert) => void;
}

/** Request IDs are `agent_runs` IDs (uuid); others keep their prefix. */
const ids: IdMaker = { next: (prefix: string) => (prefix === "req" ? randomUUID() : `${prefix}_${randomUUID()}`) };

/** Signed-in people count in `usage_counters`; visitors ("anon:" + IP key + device) in `rate_limits`. */
class MixedUsage implements UsagePort {
  constructor(
    private readonly deps: Deps,
    private readonly db: DbUsage,
  ) {}
  private anon(userId: string): AnonUsage | null {
    if (!userId.startsWith("anon:")) return null;
    return new AnonUsage(this.deps, userId.slice(5).split("|").filter(Boolean));
  }
  take(userId: string, meter: Meter, cap: number, n?: number) {
    return this.anon(userId)?.take(userId, meter, cap) ?? this.db.take(userId, meter, cap, n);
  }
  used(userId: string, meter: Meter) {
    return this.anon(userId)?.used(userId, meter) ?? this.db.used(userId, meter);
  }
  monthSpentUsd(userId: string) {
    return this.anon(userId)?.monthSpentUsd() ?? this.db.monthSpentUsd(userId);
  }
  addSpend(userId: string, meter: Meter, usd: number) {
    return this.anon(userId)?.addSpend() ?? this.db.addSpend(userId, meter, usd);
  }
  reserveSpend(userId: string, meter: Meter, usd: number, capUsd: number) {
    return this.anon(userId)?.reserveSpend(userId, meter, usd) ?? this.db.reserveSpend(userId, meter, usd, capUsd);
  }
  settleSpend(hold: SpendHold, actualUsd: number) {
    return hold.userId.startsWith("anon:") ? Promise.resolve() : this.db.settleSpend(hold, actualUsd);
  }
}

/**
 * Takedowns and opt-outs are never read (hard rule 1, plan/03 11.5): sources switched off, the
 * takedown flow's `source_optouts` (domain and url), and discovery's `discovery_optouts`. Hosts are
 * compared without "www." and a trailing dot, and a domain opt-out covers its subdomains. Links are also
 * compared by the one shared rule (`private.optout_*`, migration optout_p1_01), however they are typed.
 */
export async function isOptedOut(deps: Deps, host: string, url?: string): Promise<boolean> {
  const h = host.toLowerCase().replace(/\.+$/, "").replace(/^www\./, "");
  const u = (url ?? "").toLowerCase();
  const [row] = await deps.db.service(null, (tx) => tx<{ n: number }[]>`
    with d as (
      select regexp_replace(regexp_replace(lower(s.url_or_handle), '^[a-z][a-z0-9+.-]*://', ''), '^www\\.|[/:?#].*$', '', 'g') as v
        from public.sources s
       where (s.opted_out or s.paused) and s.url_or_handle <> '' and s.type in ('site', 'feed', 'venue', 'partner')
      union all
      select regexp_replace(regexp_replace(lower(o.pattern), '^[a-z][a-z0-9+.-]*://', ''), '^www\\.|[/:?#].*$', '', 'g')
        from public.source_optouts o where o.scope = 'domain'
      union all
      select regexp_replace(regexp_replace(lower(o.value), '^[a-z][a-z0-9+.-]*://', ''), '^www\\.|[/:?#].*$', '', 'g')
        from public.discovery_optouts o where o.kind = 'domains'
    ), p as (
      -- URLs compared as host and path only: no scheme, "www.", query, fragment or trailing slash.
      select regexp_replace(regexp_replace(regexp_replace(lower(o.pattern), '^[a-z][a-z0-9+.-]*://', ''), '^www\\.', ''), '[?#].*$|/+$', '', 'g') as v
        from public.source_optouts o where o.scope = 'url'
      union all
      select regexp_replace(regexp_replace(regexp_replace(lower(o.value), '^[a-z][a-z0-9+.-]*://', ''), '^www\\.', ''), '[?#].*$|/+$', '', 'g')
        from public.discovery_optouts o where o.kind = 'urls'
    ), n as (
      select regexp_replace(regexp_replace(regexp_replace(${u}, '^[a-z][a-z0-9+.-]*://', ''), '^www\\.', ''), '[?#].*$|/+$', '', 'g') as v
    )
    select ((select count(*) from d where d.v <> '' and (${h} = d.v or ${h} like '%.' || d.v))
          + (select count(*) from p, n where p.v <> '' and n.v <> '' and (n.v = p.v or n.v like p.v || '/%'))
          + (select count(*) from (
               select o.scope, o.pattern from public.source_optouts o
               union all
               select case o.kind when 'domains' then 'domain' when 'urls' then 'url' end, o.value from public.discovery_optouts o
             ) o where (o.scope = 'domain' and private.optout_domain_covers(o.pattern, ${h}))
                    or (o.scope = 'url' and private.optout_link_covered(o.pattern, ${u}))))::int as n`);
  return (row?.n ?? 0) > 0;
}

const runtimes = new WeakMap<Deps, Promise<AskRuntime>>();

export function askRuntime(deps: Deps, opts: AskRuntimeOptions = {}): Promise<AskRuntime> {
  let r = runtimes.get(deps);
  if (!r) {
    r = build(deps, opts);
    runtimes.set(deps, r);
    r.catch(() => runtimes.delete(deps));
  }
  return r;
}

/** Tests: build a fresh runtime with these parts for these deps. */
export function setAskRuntime(deps: Deps, opts: AskRuntimeOptions): Promise<AskRuntime> {
  const r = build(deps, opts);
  runtimes.set(deps, r);
  return r;
}

async function build(deps: Deps, o: AskRuntimeOptions): Promise<AskRuntime> {
  const env = o.env ?? process.env;
  const clock = o.clock ?? systemClock;
  const catalog = new DbCatalog(deps, { embedder: HttpEmbeddingProvider.fromEnv(env) ?? undefined, clock });
  const live = liveFromEnv(env, { isOptedOut: (host, url) => isOptedOut(deps, host, url) });
  const usage = new DbUsage(deps, clock);
  const budget = new DbBudget(deps, clock, o.onAlert);
  const mock = createMockTools(clock, ids);
  const fixtureWeb = env.TILLY_FIXTURE_WEB === "1";
  const web = o.web ?? live.web ?? (fixtureWeb ? mock.web : undefined);
  const pages = o.pages ?? live.pages ?? (fixtureWeb ? mock.pages : undefined);
  // Level 2 runs only with a real (or, in tests, fixture) search and page reader together.
  const liveWeb = !!web && !!pages;
  const areaRows = await catalog.areaRows();
  const near = new Map<string, string[]>();
  for (const a of areaRows) near.set(a.name.toLowerCase(), await catalog.nearAreas(a.name));
  const stt = o.stt ?? live.stt;
  const prices = parsePrices(env.TILLY_MODEL_PRICES);
  const searchPrice = Number(env.TILLY_SEARCH_PRICE_PER_CALL ?? "0.005");
  const est = stepEstimates({
    inPerM: prices.small.inputPerM,
    outPerM: prices.small.outputPerM,
    searchPerCall: Number.isFinite(searchPrice) && searchPrice >= 0 ? searchPrice : 0.005,
    pagesPerRequest: MVP_LIMITS.pagesPerRequest,
  });
  const tilly = createTilly({
    estimates: est,
    // Takedowns win over the finder's caches too (hard rule 1).
    sourceAllowed: async (url) => {
      try {
        return !(await isOptedOut(deps, new URL(url).hostname, url));
      } catch {
        return false;
      }
    },
    model: o.model ?? live.model,
    tools: {
      ...mock,
      places: catalog,
      events: eventsOf(catalog),
      // find_things answers from our own places and events, never from the made-up fixture list.
      things: catalog,
      queue: catalog,
      maps: linkMaps,
      web: web ?? mock.web,
      pages: pages ?? mock.pages,
      // "Message the venue" opens the venue's own listed WhatsApp number (catalog.ts puts it in venueRef).
      // Tilly in the API never messages a venue itself (bookings are B29's, through the gateway).
      whatsapp: {
        send: async () => {
          throw new Error("WhatsApp sends go through the gateway (B22, B29), not the Ask runtime");
        },
        canMessage: async () => false,
        recordStop: async () => undefined,
        deepLink: (venueRef: string, text: string) => `https://wa.me/${venueRef.replace(/\D/g, "")}?text=${encodeURIComponent(text)}`,
      },
    },
    clock,
    ids,
    tz: NAIROBI,
    limits: MEMBER_LIMITS,
    usage: new MixedUsage(deps, usage),
    budget,
    stt,
    vocabulary: { areas: areaRows.flatMap((a) => [a.name, ...a.aliases]), tags: DEFAULT_TAGS },
    nearAreas: (area) => near.get(area.toLowerCase()) ?? [area],
    liveWeb,
    // The lasting record is agent_runs; the in-memory audit keeps only the latest entries.
    auditMax: 2_000,
  });
  // Without Storage, only tests and local runs get a pretend store; staging and production say voice is off.
  const voice = o.voice !== undefined ? o.voice : (voiceStoreFrom(deps) ?? (deps.config.env === "test" || deps.config.env === "local" ? new MemoryVoiceStore() : null));
  const sttPrice = Number(env.TILLY_STT_PRICE_PER_MIN ?? "0.0007");
  const sttPricePerMin = Number.isFinite(sttPrice) && sttPrice > 0 ? sttPrice : 0.0007;
  return { tilly, usage, budget, catalog, voice, stt: tilly.stt, setup: { modes: live.modes, liveWeb }, limits: MEMBER_LIMITS, clock, est, sttPricePerMin };
}

const DIET_WORDS: Record<string, Diet> = {
  vegetarian: "vegetarian",
  vegan: "vegan",
  halal: "halal",
  kosher: "kosher",
  gluten_free: "gluten_free",
  "gluten-free": "gluten_free",
  coeliac: "gluten_free",
};

/**
 * A signed-in person's hard limits for the finder, from their sensitive profile, counted only while
 * its consent is a yes (as the Huddle engine reads it, plans/engine.ts). Never sent to a model.
 */
export async function limitsOf(deps: Deps, userId: string): Promise<{ limits: HardLimits; member: boolean }> {
  const [row] = await deps.db.service(userId, (tx) => tx<{
    kind: string; diet: string[] | null; faithRules: string[] | null; allergies: string[] | null; intolerances: string[] | null; age: number | null;
    maxSpendMinor: number | null; currency: string | null; cantTravelAreas: string[] | null;
  }[]>`
    select u.kind, s.cant_travel_areas, s.diet, s.faith_rules, s.allergies, s.intolerances, s.max_spend_minor, s.currency,
           case when s.date_of_birth is not null then extract(year from age(s.date_of_birth))::int end as age
      from public.users u
      left join lateral (select c.granted from public.consents c where c.user_id = u.id and c.type = 'sensitive_profile'
                          order by c.at desc, c.created_at desc limit 1) sc on true
      left join public.user_sensitive s on s.user_id = u.id and sc.granted
     where u.id = ${userId}`);
  const words = [...(row?.diet ?? []), ...(row?.faithRules ?? [])].map((w) => w.toLowerCase());
  const diet = [...new Set(words.map((w) => DIET_WORDS[w]).filter((d): d is Diet => !!d))];
  return {
    member: row?.kind === "member",
    limits: {
      diet,
      allergies: [...new Set([...(row?.allergies ?? []), ...(row?.intolerances ?? [])].map((a) => a.toLowerCase()))],
      noAlcohol: words.some((w) => /alcohol|pombe/.test(w)),
      ageYears: row?.age ?? undefined,
      // pt38: the person's max spend (shillings), a hard cap. A spend in another currency is not read as shillings.
      cantTravelAreaIds: [...new Set(row?.cantTravelAreas ?? [])],
      budgetMaxKes: row?.maxSpendMinor != null && (row.currency ?? "KES") === "KES" ? Math.floor(row.maxSpendMinor / 100) : undefined,
    },
  };
}
