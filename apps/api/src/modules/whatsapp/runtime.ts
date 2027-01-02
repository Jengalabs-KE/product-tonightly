import { randomUUID } from "node:crypto";
import { TESTER_CODES_AND_SENDER } from "../../config";
import type { Deps } from "../../deps";
import { agentOff, ASK_CITY } from "../../lib/agent-pause";
import type { Tx } from "../../lib/db";
import { AgentOutbox, DbClaimClient, DbDiscoveryQueue, DbHuddleClient, DbMediaStore, DbTillyClient, MemoryBlobStore, SupabaseBlobStore, type BlobStore } from "./adapters";
import type { WhatsappConfig } from "./config";
import { Lease, PgSendKeys } from "./lease";
import {
  type Clock,
  diffSnapshots,
  FakeGraph,
  FetchTransport,
  Gateway,
  type GraphTransport,
  type Logger as GwLogger,
  PhoneHasher,
  type Snapshot,
  systemClock,
  TEMPLATES,
  type TemplateName,
  templateSubmission,
} from "./lib";
import { personSaysNo, type Said } from "./person";
import { noWaits } from "./waits";
import { loadSnapshot, type WriteContext, writeChanges } from "./persist";
import { DbBookingPort, diffPeople, loadPeople, writePeople } from "./people";
import { NoSuggestions, PeopleGateway } from "../../../../../services/whatsapp/src/people/index";

export interface RuntimeOptions {
  /** Meta's Graph API, or a fake. Default: the real API when `liveTransport`, else a fake that records. */
  transport?: GraphTransport;
  blobs?: BlobStore;
  clock?: Clock;
  /** Worker id that holds the lease (default: the worker id from the API config). */
  holder?: string;
}

export class NotLeader extends Error {
  constructor() {
    super("another worker holds the WhatsApp gateway");
    this.name = "NotLeader";
  }
}

/**
 * The WhatsApp gateway inside the API's worker (B22).
 *
 * One process at a time holds the gateway (the lease). It loads the gateway's rows from the database
 * once, then runs each unit of work (one webhook event, one command, one timer tick) on the
 * in-memory gateway and writes only the rows that changed, in one transaction that checks the lease.
 * Any failure drops the in-memory copy, so the next unit starts from the database again. Send keys
 * are claimed in the database before each call to Meta, so a crash or a second worker never sends
 * the same message twice.
 */
export class WhatsappRuntime {
  readonly lease: Lease;
  readonly transport: GraphTransport;
  readonly blobs: BlobStore;
  private gw: PeopleGateway | null = null;
  private saved: Snapshot | null = null;
  /** The plans of the 1:1 flow as last loaded or saved (kind peopleSession), to write only what changed. */
  private savedPeople: Map<string, unknown> | null = null;
  /** What this unit of work tells the agents: written with its save. */
  private readonly outbox = new AgentOutbox();
  private approved = new Set<string>();
  private approvedAt = 0;
  /** Staff paused Tilly's plans (console, Agents), as read at the start of this unit of work. */
  private tillyPaused = false;
  /** What the person wrote that this unit of work handles, if it handles a message. */
  private said: Said | null = null;
  private readonly clock: Clock;
  private readonly hasher: PhoneHasher;

  constructor(
    readonly deps: Deps,
    readonly cfg: WhatsappConfig,
    opts: RuntimeOptions = {},
  ) {
    // A holder id unique to this process: two containers with the same WORKER_ID (or pid 1) must not both hold it.
    this.lease = new Lease(deps.db, opts.holder ?? `${deps.config.workerId}-${randomUUID().slice(0, 8)}`, cfg.leaseSeconds);
    const g = cfg.gateway;
    this.hasher = new PhoneHasher(g.phoneHashPepper);
    this.transport =
      opts.transport ??
      (cfg.liveTransport ? new FetchTransport(g.graphBaseUrl, g.accessToken) : new FakeGraph(g.venuePhoneNumberId ? [g.phoneNumberId, g.venuePhoneNumberId] : g.phoneNumberId));
    // pt4: every WhatsApp message leaves through this transport. With testers on it must be the stand-in.
    if (deps.config.testerCodes && this.transport.simulated !== true) throw new Error(`${TESTER_CODES_AND_SENDER}the WhatsApp transport`);
    this.blobs =
      opts.blobs ??
      (deps.config.storage.url && deps.config.storage.serviceKey && cfg.liveTransport ? new SupabaseBlobStore(deps.config.storage.url, deps.config.storage.serviceKey) : new MemoryBlobStore());
    this.clock = opts.clock ?? systemClock;
  }

  /** The live gateway (tests and the simulator). Null until the first unit of work. */
  get gateway(): PeopleGateway | null {
    return this.gw;
  }

  /** The hash the gateway knows a number by. */
  hashOf(phone: string): string {
    return this.hasher.hash(phone);
  }

  /**
   * Runs one unit of work on the gateway and saves what changed. `after` runs in the same
   * transaction as the save (for example: mark the inbox row handled). `said`: the message it handles, so a
   * no in the app is weighed against what the person wrote (person.ts).
   */
  async run<T>(fn: (gw: PeopleGateway) => Promise<T>, after?: (tx: Tx, result: T) => Promise<void>, said: Said | null = null): Promise<T> {
    const got = await this.lease.acquire();
    if (!got) {
      this.drop();
      throw new NotLeader();
    }
    try {
      if (got === "new" || !this.gw) await this.load();
      await this.refreshTemplates();
      this.tillyPaused = await agentOff(this.deps, "plan_manager", ASK_CITY);
      this.said = said;
      const result = await fn(this.gw!);
      await this.save(result, after);
      return result;
    } catch (e) {
      this.drop();
      throw e;
    } finally {
      this.said = null;
    }
  }

  /** Forget the in-memory copy (after a failure, or when the lease moved). */
  drop(): void {
    this.gw = null;
    this.saved = null;
    this.savedPeople = null;
    this.outbox.clear();
  }

  /** The places the gateway sends booking requests for to this number, and those that were asked there for a night still to come. */
  private venuesOn(hash: string): string[] {
    if (!this.gw) return [];
    const { venues, bookings, clock } = this.gw.ctx;
    const asked = bookings.all().filter((b) => b.venueHash === hash && b.slot >= clock.now());
    return [...new Set([...venues.all().filter((v) => v.phoneHash === hash && v.optedIn), ...asked].map((v) => v.venueId))];
  }

  private build(): PeopleGateway {
    const deps = this.deps;
    const access = { phoneOf: (h: string) => this.gw?.ctx.vault.get(h as never) };
    return new PeopleGateway(this.cfg.gateway, {
      clock: this.clock,
      logger: gatewayLogger(deps),
      transport: this.transport,
      huddle: new DbHuddleClient(deps, access),
      tilly: new DbTillyClient(this.outbox),
      discovery: new DbDiscoveryQueue(deps),
      claims: new DbClaimClient(deps),
      media: new DbMediaStore(deps, this.blobs, this.cfg.posterBucket),
      sendKeys: new PgSendKeys(deps.db, this.lease, (tx, id) => this.saveSent(tx, id)),
      ...(this.cfg.requireApprovedTemplates ? { templateApproved: (n: TemplateName) => this.approved.has(n) } : {}),
      personSaysNo: (to, kind, plain) => personSaysNo(deps.db, to, access.phoneOf(to), kind, plain ? this.said : null),
      noWaits: (to, line, plain, venueId) => noWaits(deps.db, to, access.phoneOf(to), line, plain, this.said, line === "venue" ? this.venuesOn(to) : [], venueId),
      onBudgetAlert: (level, report) => deps.log.warn("whatsapp budget", { level, spentUsd: report.spentUsd, budgetUsd: report.budgetUsd }),
      // The 1:1 plan flow. Tilly's words are fixed copy and rules; in local and test runs over the
      // in-memory fake the suggestions are the fixture ones. On a real site, and over any transport that can reach a phone,
      // Tilly offers no place (the gateway drops made-up ones itself) until the real list is joined.
      // "Book" hands over through one agent-event row and never reaches a venue.
      people: { enabled: this.cfg.peopleFlow, paused: () => this.tillyPaused, booking: new DbBookingPort(this.outbox), ...(deps.config.env === "local" || deps.config.env === "test" ? {} : { suggestions: new NoSuggestions() }) },
    });
  }

  /** Loads the gateway from the database. Only a gateway that loaded completely is ever used. */
  private async load(): Promise<void> {
    this.drop();
    const { snap, people } = await this.deps.db.service(null, async (tx) => {
      await syncTemplates(tx);
      return { snap: await loadSnapshot(tx), people: await loadPeople(tx) };
    });
    const gw = this.build();
    // The adapters read the vault through this.gw while loading; point it at the new one first,
    // but keep `saved` empty until the import is whole, so a failed load can never be saved.
    this.gw = gw;
    try {
      gw.importState(snap);
      gw.people.store.importRows(people);
      this.saved = gw.exportState();
      this.savedPeople = gw.people.store.exportRows();
    } catch (e) {
      this.drop();
      throw e;
    }
    this.approvedAt = 0;
  }

  private writeContext(gw: PeopleGateway, skipped: string[]): WriteContext {
    const saved = this.saved;
    return {
      phoneOf: (h) => gw.ctx.vault.get(h as never),
      venueHashBefore: (id) => (saved?.venue.get(id) as { phoneHash?: string } | undefined)?.phoneHash,
      said: this.said,
      skipped,
    };
  }

  private async save<T>(result: T, after?: (tx: Tx, result: T) => Promise<void>): Promise<void> {
    const gw = this.gw!;
    if (!this.saved) throw new Error("the gateway did not load completely");
    if (!this.savedPeople) throw new Error("the gateway's plans did not load completely");
    const next = gw.exportState();
    const changes = diffSnapshots(this.saved!, next);
    const nextPeople = gw.people.store.exportRows();
    const peopleChanges = diffPeople(this.savedPeople, nextPeople);
    const skipped: string[] = [];
    const report = gw.costReport();
    await this.deps.db.service(null, async (tx) => {
      await this.lease.fence(tx);
      // Rows this transaction deletes are the gateway's own: the deletion triggers need not queue a forget.
      await tx`select set_config('tonightly.wa_writer', 'on', true)`;
      await writeChanges(tx, changes, this.writeContext(gw, skipped));
      await writePeople(tx, peopleChanges);
      await this.outbox.write(tx);
      await writeBudget(tx, report);
      if (after) await after(tx, result);
    });
    this.saved = next;
    this.savedPeople = nextPeople;
    this.outbox.clear();
    if (skipped.length) this.deps.log.warn("whatsapp rows not saved", { count: skipped.length, first: skipped[0] });
  }

  /**
   * A message went out: its delivery and cost rows are saved now, with its send key, not with the unit
   * of work. If the unit's save fails, the retry finds the key and sends nothing, so nothing else
   * would write them and the day's spend would be too low. The unit's own save writes the same rows again.
   */
  private async saveSent(tx: Tx, messageId: string): Promise<void> {
    const gw = this.gw;
    if (!gw) return;
    // The month's count is one shared row: only the lease holder may write it.
    const holder = await this.lease.holds(tx);
    const rows = gw.sentRows(messageId).filter((c) => holder || c.kind !== "serviceMonth");
    try {
      await tx.savepoint((sp) => writeChanges(sp, rows, this.writeContext(gw, [])));
    } catch (e) {
      // The key must still be marked sent; the unit's save tries these rows again.
      this.deps.log.warn("whatsapp sent rows not saved yet", { error: e instanceof Error ? e.message.slice(0, 120) : "unknown" });
    }
  }

  /** Which templates Meta approved (message_templates), read at most once a minute. */
  private async refreshTemplates(): Promise<void> {
    if (!this.cfg.requireApprovedTemplates) return;
    const now = Date.now();
    if (now - this.approvedAt < 60_000) return;
    const rows = await this.deps.db.service(null, (tx) => tx<{ name: string }[]>`
      select name from (select distinct on (name) name, meta_status from public.message_templates
                         where language = 'en' order by name, version desc) t
       where meta_status = 'approved'`);
    this.approved = new Set(rows.map((r) => r.name));
    this.approvedAt = now;
  }

  /** Marks the cached approvals stale (a staff change). */
  templatesChanged(): void {
    this.approvedAt = 0;
  }

  /** Holds the lease (takes it if free). The worker claims WhatsApp jobs only while this is true. */
  async hold(): Promise<boolean> {
    const got = await this.lease.acquire();
    if (got === "new") this.drop();
    if (!got) this.drop();
    return Boolean(got);
  }

  /** Extends the lease during long work, at the same epoch only. */
  renew(): Promise<boolean> {
    return this.lease.renew();
  }

  async stop(): Promise<void> {
    this.drop();
    await this.lease.release();
  }
}

/** The day's WhatsApp spend into budget_days (plan/03 section 7), in the same transaction as the sends' rows. */
async function writeBudget(tx: Tx, r: ReturnType<Gateway["costReport"]>): Promise<void> {
  const breaker = r.level === "ok" ? "ok" : r.level === "warn" ? "warn_70" : "tripped";
  await tx`
    insert into public.budget_days (day, service, spend_micro_usd, cap_micro_usd, breaker_state)
    values (${r.day}, 'whatsapp', ${Math.round(r.spentUsd * 1e6)}, ${Math.round(r.budgetUsd * 1e6)}, ${breaker})
    on conflict (day, service) do update set spend_micro_usd = excluded.spend_micro_usd, cap_micro_usd = excluded.cap_micro_usd,
      breaker_state = excluded.breaker_state, updated_at = now()`;
}

/**
 * Every catalogue template has a row in message_templates (B08), as a draft until the founder
 * submits it and staff mark it approved. A changed wording is a new version, back to draft.
 */
export async function syncTemplates(tx: Tx): Promise<void> {
  for (const t of Object.values(TEMPLATES)) {
    const body = [t.header, t.body, t.footer].filter(Boolean).join("\n");
    const [latest] = await tx<{ version: number; body: string }[]>`
      select version, body from public.message_templates where name = ${t.name} and language = ${t.language} order by version desc limit 1`;
    if (latest && latest.body === body) continue;
    await tx`insert into public.message_templates (name, language, category, body, meta_status, version)
             values (${t.name}, ${t.language}, ${t.category}, ${body}, 'draft', ${(latest?.version ?? 0) + 1})`;
  }
}

/** The submission body for one template, for the staff page and the founder's script. */
export function submissionFor(name: TemplateName): unknown {
  return templateSubmission(TEMPLATES[name]);
}

function gatewayLogger(deps: Deps): GwLogger {
  return {
    debug: () => {},
    info: (e, d) => deps.log.info(`whatsapp ${e}`, d),
    warn: (e, d) => deps.log.warn(`whatsapp ${e}`, d),
    error: (e, d) => deps.log.error(`whatsapp ${e}`, d),
  };
}
