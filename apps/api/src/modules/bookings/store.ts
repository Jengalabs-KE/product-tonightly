/**
 * The booking store (B29 part 3; services/agents/src/booking/DESIGN.md, "Write order" and "Part 3").
 *
 * The booking machine (`next`) and its executor are pure code in services/agents. This file puts the
 * executor's ports on Postgres. One input (a route, a fired timer, a gateway status or a venue message)
 * is one database transaction: load the booking, run the executor, write everything it asks for, commit.
 * The executor may run more than one machine step for one input (the tap and then "send started"); they
 * share the transaction, so they commit together or not at all.
 *
 * - **The version check.** `save` updates `bookings ... where state_version = <loaded>`. Two inputs for
 *   the same booking at once: the second finds the version moved, the transaction rolls back and the
 *   input runs again on the new version (up to 5 times).
 * - **Messages leave after the commit.** Inside the transaction the gateway port only collects the
 *   messages; they are handed to the real gateway after the commit, and its answer comes back as the
 *   next input. A message is never sent for a step that rolled back.
 * - **Audit chains in one order.** `booking_events`, `agent_actions` and `audit_log` rows are held until
 *   the end of the transaction and written in that order (supabase/README, "History and audit"), so two
 *   writers can never wait on each other's chain heads.
 * - **`agent_memory`** holds the machine's state without the request details (they live in their columns),
 *   the key each approval was spent for, the outbound messages' meta, the desk items and the last notices.
 *   Plan members can read the row, so it holds no message text and no names; the words of a message still
 *   going out sit in `booking_messages.body` (organiser and staff only) and are cleared once delivered.
 *   Every write to it is a merge on the stored value, never a whole-object overwrite from memory.
 * - **Another writer** (B21's desk function, G4's self routes) may change `state` without the machine. The
 *   loader takes the column as the truth: a `confirmed` row with no `confirmed` in memory is rebuilt from
 *   `confirmed_slot` and gets its `complete` timer (DESIGN "Two more writers and one index").
 * - **The one-active-attempt index** treats `no_reply` as finished. A `no_reply` booking is not woken (keep
 *   waiting, a late venue yes, "they said yes") while a newer attempt of the Plan is open: the step is
 *   refused (`WakeRefused`), and a late venue message is kept and shown to the organiser instead.
 */
import { randomUUID } from "node:crypto";
import type { Deps } from "../../deps";
import type { Tx } from "../../lib/db";
import { ApiError } from "../../lib/errors";
// Aliased: the gate functions are not React hooks, whatever their names say to the linter.
import { useApproval as gateApproval, useStandingApproval as gateStandingApproval, type ApprovalAction as GateAction, type StandingAction } from "../approvals/gate";
import {
  BookingExecutor,
  VersionConflict,
  type AgentActionRow,
  type ApprovalPort,
  type BookingEventRow,
  type BookingStorePort,
  type EffectAction,
  type EffectsPort,
  type ExecutorPorts,
  type FactsPort,
  type InboundRow,
  type OutboundRow,
  type OutboundStatus,
  type ReaderPort,
  type StepReport,
  type StoredApproval,
  type TimerPort,
} from "../../../../../services/agents/src/booking/executor";
import type { GatewayEvent, GatewayPort, GatewaySendResult, OutboundRequest, VenueMessage } from "../../../../../services/agents/src/booking/gateway-port";
import { PLAN03_RULES, type ApprovalAction, type BookingRulesConfig, type Pauses, type PlanAttempt, type SendContext, type VenueOptIn } from "../../../../../services/agents/src/booking/rules";
import { TERMINAL_STATES, TIMERS, type Booking, type BookingEvent, type BookingState, type ConfirmedBy, type EventType, type TimerKind, type TimerRow } from "../../../../../services/agents/src/booking/state-machine";
import { isOpenAt } from "../../../../../services/trust/src/location";

// ---------- runtime: the gateway, the reader, the rules and the clock ----------

export interface BookingAgentRuntime {
  /** The WhatsApp gateway's send layer. Until B22's switch is in, nothing is connected (README). */
  gateway: GatewayPort;
  /** Reads a venue's message into one of the eight answers (`read-reply.ts`). Null: not connected. */
  reader: ReaderPort | null;
  rules: BookingRulesConfig;
  now: () => Date;
  /** Tests only: called in `save` before the version-checked update. */
  beforeSave?: (bookingId: string) => Promise<void>;
}

/** No gateway yet: every message fails for good, so the organiser gets the do-it-yourself options. */
export const NOT_CONNECTED: GatewayPort = {
  async send() {
    return { status: "failed_perm", reason: "gateway_not_connected" };
  },
};

let runtime: BookingAgentRuntime = { gateway: NOT_CONNECTED, reader: null, rules: PLAN03_RULES, now: () => new Date() };

/** Sets the gateway, reader, rules or clock. Returns a function that puts the previous ones back. */
export function configureBookingAgent(over: Partial<BookingAgentRuntime>): () => void {
  const before = runtime;
  runtime = { ...runtime, ...over };
  return () => {
    runtime = before;
  };
}

export function bookingAgentRuntime(): BookingAgentRuntime {
  return runtime;
}

/** Counters for tests and logs. */
export const bookingStoreStats = { conflicts: 0, wakeRefused: 0 };

// ---------- what agent_memory holds ----------

export type MachineState = Omit<Booking, "details">;

interface OutboundMeta {
  step: OutboundRow["step"];
  sequence: number;
  approvalId: string;
  coveredBy: OutboundRow["coveredBy"];
  status: OutboundStatus;
  waMessageId: string | null;
  at: string;
}

export interface DeskItemMemory {
  id: string;
  reason: string;
  at: string;
  state: BookingState;
  closedAt: string | null;
  closedBy: string | null;
  outcome: string | null;
}

export interface NoticeMemory {
  notice: string;
  options: string[];
  at: string;
  quoteMessageId: string | null;
}

export interface AgentMemory {
  v: 1;
  machine: MachineState;
  /** Approval ID -> the message key it was spent for. */
  spent: Record<string, string>;
  outbound: Record<string, OutboundMeta>;
  inbound: Record<string, { by: string; flagged: boolean; note: string | null }>;
  desk: DeskItemMemory[];
  notices: NoticeMemory[];
}

export function newMemory(b: Booking): AgentMemory {
  return { v: 1, machine: machineOf(b), spent: {}, outbound: {}, inbound: {}, desk: [], notices: [] };
}

function machineOf(b: Booking): MachineState {
  const { details: _d, ...rest } = b;
  void _d;
  return rest;
}

// ---------- the bookings row ----------

export interface BookingRow {
  id: string;
  planId: string | null;
  placeId: string;
  organiserId: string | null;
  state: BookingState;
  stateVersion: number;
  requestedSlot: Date;
  windowFrom: Date | null;
  windowTo: Date | null;
  partySize: number;
  tableName: string | null;
  notes: string | null;
  confirmedSlot: Date | null;
  confirmedBy: string | null;
  attempt: number;
  code: string;
  createdAt: Date;
  updatedAt: Date;
  agentMemory: AgentMemory | null;
}

export const ROW_COLUMNS = (tx: Tx) => tx`id, plan_id, place_id, organiser_id, state, state_version, requested_slot,
  lower(acceptable_window) as window_from, upper(acceptable_window) as window_to, party_size, table_name, notes,
  confirmed_slot, confirmed_by, attempt, code, created_at, updated_at, agent_memory`;

export async function readRow(tx: Tx, id: string, forUpdate = false): Promise<BookingRow | null> {
  const [row] = await tx<BookingRow[]>`select ${ROW_COLUMNS(tx)} from public.bookings where id = ${id} ${forUpdate ? tx`for update` : tx``}`;
  return row ?? null;
}

const iso = (d: Date | string) => new Date(d).toISOString();

/** The machine's booking: its memory, with the request details and the state from the columns. */
export function bookingOf(row: BookingRow): Booking | null {
  const mem = row.agentMemory;
  if (!mem?.machine) return null;
  return {
    ...mem.machine,
    details: {
      placeId: row.placeId,
      slot: iso(row.requestedSlot),
      windowFrom: iso(row.windowFrom ?? row.requestedSlot),
      windowTo: iso(row.windowTo ?? row.requestedSlot),
      partySize: row.partySize,
      tableName: row.tableName ?? "",
      notes: row.notes,
    },
    state: row.state,
    version: row.stateVersion,
  };
}

/** States after which nothing is at a venue any more (rules.ts `DONE_STATES`). */
const DONE: readonly string[] = ["declined", "expired", "withdrawn", "cancelled_by_user", "cancelled_by_venue", "venue_opted_out", "completed", "no_show", "released", "send_failed"];

/** Where a `no_reply` booking may still go while a newer attempt is open: an end, never awake again. */
const NO_WAKE_OK: readonly BookingState[] = [...TERMINAL_STATES, "no_reply", "send_failed"];

export class WakeRefused extends Error {
  constructor(readonly bookingId: string) {
    super("a newer attempt for this Plan is open");
  }
}

/** booking_messages.status allows sent, delivered, read and failed only. */
function dbStatus(s: OutboundStatus): string | null {
  switch (s) {
    case "accepted":
      return "sent";
    case "delivered":
    case "read":
      return s;
    case "failed":
    case "refused":
      return "failed";
    default:
      return null;
  }
}

/** booking_events.cause: who caused the step. */
function causeOf(ev: EventType): "user" | "venue" | "timer" | "agent" | "staff" {
  switch (ev) {
    case "venue_reply":
    case "venue_cancelled":
    case "venue_reports_no_show":
      return "venue";
    case "timer_fired":
    case "still_on_lapsed":
    case "plan_expired":
      return "timer";
    case "send_started":
    case "send_accepted":
    case "send_failed_temp":
    case "send_failed_perm":
    case "message_status":
      return "agent";
    case "desk_confirm":
    case "desk_decline":
    case "desk_resume":
      return "staff";
    default:
      return "user";
  }
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const asUuid = (v: string | null | undefined) => (v && UUID_RE.test(v) ? v : null);

/** Minutes east of UTC in a time zone at a moment (Nairobi: 180). */
export function utcOffsetMinutes(zone: string | null | undefined, at: Date): number {
  try {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone: zone ?? "Africa/Nairobi", hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit",
    }).formatToParts(at);
    const get = (t: string) => Number(parts.find((p) => p.type === t)?.value);
    const asUtc = Date.UTC(get("year"), get("month") - 1, get("day"), get("hour"), get("minute"));
    return Math.round((asUtc - Math.floor(at.getTime() / 60_000) * 60_000) / 60_000);
  } catch {
    return 180;
  }
}

// ---------- one transaction ----------

type ChainRow =
  | { table: "booking_events"; bookingId: string; from: string | null; to: string; cause: string; detail: Record<string, unknown> }
  | { table: "agent_actions"; row: AgentActionRow }
  | { table: "audit_log"; action: string; targetId: string; detail: Record<string, unknown> };

/**
 * The executor's ports on one transaction. Build one per input with `runBooking`; never keep it after.
 */
export class BookingTx implements ExecutorPorts {
  readonly outbox: OutboundRequest[] = [];
  /** State of each booking when first loaded in this transaction, and where it ended. */
  readonly touched = new Map<string, { before: BookingState; after: BookingState; planId: string | null; replan: boolean }>();
  private readonly chain: ChainRow[] = [];
  private readonly loadedAt = new Map<string, { state: BookingState; createdAt: Date; planId: string | null }>();
  readonly executor: BookingExecutor;
  readonly rt: BookingAgentRuntime;

  constructor(readonly tx: Tx, rt: BookingAgentRuntime = runtime) {
    this.rt = rt;
    this.executor = new BookingExecutor(this, rt.rules);
  }

  get gateway(): GatewayPort {
    return { send: async (req) => (this.outbox.push(req), { status: "in_flight" as const }) };
  }

  get reader(): ReaderPort {
    const r = this.rt.reader;
    return async (input) => {
      if (!r) throw new ApiError(503, "unavailable", "Venue replies cannot be read yet.");
      return r(input);
    };
  }

  // ----- store -----

  readonly store: BookingStorePort = {
    load: (id) => this.load(id),
    save: (next, expected) => this.save(next, expected),
    forPlace: async (placeId) => {
      const rows = await this.tx<{ id: string }[]>`
        select id from public.bookings where place_id = ${placeId} and agent_memory is not null order by created_at desc, id limit 20`;
      const out: Booking[] = [];
      for (const r of rows) {
        const b = await this.load(r.id);
        if (b) out.push(b);
      }
      return out;
    },
    addEvent: (row: BookingEventRow) => {
      this.chain.push({
        table: "booking_events",
        bookingId: row.bookingId,
        from: row.fromState,
        to: row.toState,
        cause: causeOf(row.cause),
        detail: { event: row.cause, outcome: row.outcome, version: row.version },
      });
    },
    addOutbound: async (row: OutboundRow) => {
      const template = row.message.type === "template" ? row.message.name : "freeform";
      const pending = row.status !== "refused" && !(row.message.type === "text" && row.message.body === "");
      await this.tx`
        insert into public.booking_messages (booking_id, direction, template_name, dedupe_key, status, body)
        values (${row.bookingId}, 'outbound', ${template}, ${row.key}, ${dbStatus(row.status)},
                ${pending ? JSON.stringify(row.message) : null})`;
      const meta: OutboundMeta = { step: row.step, sequence: row.sequence, approvalId: row.approvalId, coveredBy: row.coveredBy, status: row.status, waMessageId: row.waMessageId, at: row.at };
      await this.mergeMemory(row.bookingId, ["outbound", row.key], meta);
    },
    updateOutbound: async (key, patch) => {
      const [m] = await this.tx<{ bookingId: string }[]>`
        select booking_id from public.booking_messages where dedupe_key = ${key} and direction = 'outbound'`;
      if (!m) return;
      // The words are dropped once the venue has the message: nothing can send it again after that.
      const done = patch.status === "delivered" || patch.status === "read";
      await this.tx`
        update public.booking_messages set
          wa_message_id = coalesce(${patch.waMessageId ?? null}, wa_message_id),
          status = case when ${patch.status !== undefined} then ${patch.status ? dbStatus(patch.status) : null}::text else status end,
          body = case when ${done} then null else body end
         where dedupe_key = ${key} and direction = 'outbound'`;
      await this.mergeMemory(m.bookingId, ["outbound", key], { ...(patch.status ? { status: patch.status } : {}), ...(patch.waMessageId ? { waMessageId: patch.waMessageId } : {}) });
    },
    outbound: (key) => this.outbound(key),
    outboundByWaId: async (waMessageId) => {
      const [m] = await this.tx<{ dedupeKey: string | null }[]>`
        select dedupe_key from public.booking_messages where wa_message_id = ${waMessageId} and direction = 'outbound'`;
      return m?.dedupeKey ? this.outbound(m.dedupeKey) : null;
    },
    addInbound: async (row: InboundRow) => {
      await this.tx`
        insert into public.booking_messages (booking_id, direction, template_name, wa_message_id, parsed_answer, parse_confidence, body)
        values (${row.bookingId}, 'inbound', 'freeform', ${row.waMessageId}, ${row.parsedAnswer.toLowerCase()}, ${row.parseConfidence}, ${row.body || null})
        on conflict (wa_message_id) do nothing`;
      await this.mergeMemory(row.bookingId, ["inbound", row.waMessageId], { by: row.by, flagged: row.flagged, note: row.note ?? null });
    },
    inbound: async (waMessageId) => {
      const [m] = await this.tx<{ bookingId: string; parsedAnswer: string | null; parseConfidence: number | null; createdAt: Date }[]>`
        select booking_id, parsed_answer, parse_confidence, created_at from public.booking_messages
         where wa_message_id = ${waMessageId} and direction = 'inbound'`;
      if (!m) return null;
      return {
        bookingId: m.bookingId,
        waMessageId,
        body: "",
        parsedAnswer: (m.parsedAnswer ?? "unclear").toUpperCase() as InboundRow["parsedAnswer"],
        parseConfidence: m.parseConfidence ?? 0,
        by: "none",
        flagged: false,
        at: iso(m.createdAt),
      };
    },
    addAgentAction: (row: AgentActionRow) => {
      this.chain.push({ table: "agent_actions", row });
    },
  };

  private async load(id: string): Promise<Booking | null> {
    const row = await readRow(this.tx, id);
    if (!row) return null;
    const b = bookingOf(row);
    if (!b) return null;
    if (!this.loadedAt.has(id)) this.loadedAt.set(id, { state: row.state, createdAt: row.createdAt, planId: row.planId });
    if (row.agentMemory && row.agentMemory.machine.state !== row.state) return this.reconcile(row, b);
    return b;
  }

  /**
   * Another writer moved the state without the machine (B21's desk, G4's self routes). The column wins.
   * A `confirmed` row is given its `confirmed` facts from `confirmed_slot` and its `complete` timer, so
   * `next` never meets a confirmed booking with nothing confirmed. Timers that can no longer do anything
   * are closed. Saved at once, at the same version.
   */
  private async reconcile(row: BookingRow, b: Booking): Promise<Booking> {
    const now = this.rt.now();
    const keep = (t: TimerRow) => TIMERS[t.kind].liveIn.includes(b.state);
    if (b.state === "confirmed" && !b.confirmed) {
      const by: ConfirmedBy = row.confirmedBy === "venue" || row.confirmedBy === "human" ? row.confirmedBy : row.confirmedBy ? "user_reported" : "human";
      const slot = iso(row.confirmedSlot ?? row.requestedSlot);
      b.confirmed = { slot, partySize: row.partySize, by, at: iso(row.updatedAt) };
      b.tappedPartySize = row.partySize;
    }
    for (const t of b.timers.filter((x) => !keep(x) || (b.state === "confirmed" && x.kind !== "complete"))) await this.timers.cancel(t.id, now);
    b.timers = b.timers.filter((x) => keep(x) && !(b.state === "confirmed" && x.kind !== "complete"));
    if (b.state === "confirmed" && b.confirmed && !b.timers.some((t) => t.kind === "complete")) {
      b.timerSeq += 1;
      const t: TimerRow = { id: `${b.id}:complete:${b.timerSeq}`, kind: "complete", dueAt: new Date(new Date(b.confirmed.slot).getTime() + 3 * 3_600_000).toISOString(), expectedVersion: b.timerSeq };
      b.timers.push(t);
      await this.timers.schedule(b.id, t);
    }
    await this.tx`
      update public.bookings set agent_memory = jsonb_set(agent_memory, '{machine}', ${this.tx.json(machineOf(b) as never)}::jsonb)
       where id = ${b.id} and state_version = ${row.stateVersion}`;
    return b;
  }

  private async save(next: Booking, expectedVersion: number): Promise<void> {
    await this.rt.beforeSave?.(next.id);
    const seen = this.loadedAt.get(next.id);
    if (seen?.state === "no_reply" && !NO_WAKE_OK.includes(next.state) && (await this.newerAttemptOpen(next.id))) {
      bookingStoreStats.wakeRefused += 1;
      throw new WakeRefused(next.id);
    }
    const d = next.deposit;
    const rows = await this.tx`
      update public.bookings set
        state = ${next.state},
        state_version = ${next.version},
        party_size = ${next.details.partySize},
        confirmed_slot = ${next.confirmed ? new Date(next.confirmed.slot) : null},
        confirmed_by = ${next.confirmed?.by ?? null},
        deposit_asked_minor = ${d?.amountMinor ?? null},
        currency = ${d?.currency ?? null},
        deposit_paid = ${d?.paidByUser ?? false},
        auto_confirmed = ${next.hold?.autoConfirmed ?? false},
        message_count = ${Math.min(6, next.messagesSent)},
        agent_memory = jsonb_set(agent_memory, '{machine}', ${this.tx.json(machineOf(next) as never)}::jsonb),
        updated_at = now()
       where id = ${next.id} and state_version = ${expectedVersion}
      returning id`;
    if (rows.length !== 1) throw new VersionConflict(`booking ${next.id}: version is not ${expectedVersion}`);
    const t = this.touched.get(next.id);
    this.touched.set(next.id, { before: t?.before ?? seen?.state ?? next.state, after: next.state, planId: next.planId, replan: t?.replan ?? false });
  }

  /** Another attempt of the same Plan, made after this one, that is not finished (a draft counts). */
  private async newerAttemptOpen(bookingId: string): Promise<boolean> {
    const [r] = await this.tx<{ open: boolean }[]>`
      select exists (select 1 from public.bookings o join public.bookings b on b.id = ${bookingId}
                      where o.plan_id = b.plan_id and o.id <> b.id and o.created_at > b.created_at
                        and o.state <> all(${DONE as string[]}::text[])) as open`;
    return !!r?.open;
  }

  private async outbound(key: string): Promise<OutboundRow | null> {
    const [m] = await this.tx<{ bookingId: string; body: string | null; meta: OutboundMeta | null }[]>`
      select m.booking_id, m.body, b.agent_memory -> 'outbound' -> ${key}::text as meta
        from public.booking_messages m join public.bookings b on b.id = m.booking_id
       where m.dedupe_key = ${key} and m.direction = 'outbound'`;
    if (!m?.meta) return null;
    // The words are kept only until delivery: a message with none left cannot be sent again.
    const message = m.body ? (JSON.parse(m.body) as VenueMessage) : (null as unknown as VenueMessage);
    return { bookingId: m.bookingId, key, step: m.meta.step, sequence: m.meta.sequence, approvalId: m.meta.approvalId, coveredBy: m.meta.coveredBy, message, waMessageId: m.meta.waMessageId, status: m.meta.status, at: m.meta.at };
  }

  /** A merge into one path of agent_memory, on the stored value (never a whole-object overwrite). */
  async mergeMemory(bookingId: string, path: string[], patch: object): Promise<void> {
    await this.tx`
      update public.bookings set agent_memory = jsonb_set(agent_memory, ${path}::text[],
               coalesce(agent_memory #> ${path}::text[], '{}'::jsonb) || ${this.tx.json(patch as never)}::jsonb)
       where id = ${bookingId} and agent_memory is not null`;
  }

  private async pushMemory(bookingId: string, key: "desk" | "notices", item: object, keepLast?: number): Promise<void> {
    await this.tx`
      update public.bookings set agent_memory = jsonb_set(agent_memory, array[${key}]::text[],
               coalesce(agent_memory -> ${key}::text, '[]'::jsonb) || jsonb_build_array(${this.tx.json(item as never)}::jsonb))
       where id = ${bookingId} and agent_memory is not null`;
    if (keepLast) {
      await this.tx`
        update public.bookings set agent_memory = jsonb_set(agent_memory, array[${key}]::text[],
                 (select coalesce(jsonb_agg(x order by o), '[]'::jsonb) from (
                    select x, o from jsonb_array_elements(agent_memory -> ${key}::text) with ordinality as t(x, o)
                     order by o desc limit ${keepLast}) s))
         where id = ${bookingId} and jsonb_array_length(agent_memory -> ${key}::text) > ${keepLast}`;
    }
  }

  // ----- approvals: the gate of modules/approvals -----

  readonly approvals: ApprovalPort = {
    get: async (id) => {
      if (!asUuid(id)) return null;
      const [a] = await this.tx<{ id: string; userId: string; action: ApprovalAction; targetTable: StoredApproval["targetTable"]; targetId: string; details: StoredApproval["details"]; expiresAt: Date; usedAt: Date | null; usedForKey: string | null }[]>`
        select a.id, a.user_id, a.action, a.target_table, a.target_id, a.details, a.expires_at, a.used_at,
               (select b.agent_memory -> 'spent' ->> a.id::text from public.bookings b where b.id = a.target_id) as used_for_key
          from public.user_approvals a where a.id = ${id}`;
      if (!a) return null;
      return { id: a.id, userId: a.userId, action: a.action, targetTable: a.targetTable, targetId: a.targetId, details: a.details, expiresAt: iso(a.expiresAt), usedAt: a.usedAt ? iso(a.usedAt) : null, usedForKey: a.usedForKey };
    },
    /** `useApproval` (or `useStandingApproval` for a hold's standing taps), in this transaction. */
    spend: async (id, key) => {
      const a = await this.approvals.get(id);
      if (!a || a.targetTable !== "bookings") return false;
      if (a.usedAt) return a.usedForKey === key;
      const standing: readonly string[] = ["hold_send", "hold_confirm", "hold_release", "hold_extend", "booking_cancel_on_swap"];
      const res = standing.includes(a.action)
        ? await gateStandingApproval(this.tx, { approvalId: id, userId: a.userId, action: a.action as StandingAction, bookingId: a.targetId, details: a.details })
        : await gateApproval(this.tx, { approvalId: id, userId: a.userId, action: a.action as GateAction, targetTable: "bookings", targetId: a.targetId, details: a.details });
      if (!res.ok) return false;
      await this.tx`
        update public.bookings set agent_memory = jsonb_set(agent_memory, array['spent', ${id}::text], to_jsonb(${key}::text))
         where id = ${a.targetId} and agent_memory is not null`;
      return true;
    },
  };

  // ----- timers: job_timers rows -----

  readonly timers: TimerPort = {
    /** `expected_version` is the timer's own number (`timerSeq`); the worker finds the machine's timer by it. */
    schedule: async (bookingId, t) => {
      await this.tx`
        insert into public.job_timers (kind, target_id, due_at, expected_version)
        values (${TIMERS[t.kind].jobKind}, ${bookingId}, ${new Date(t.dueAt)}, ${t.expectedVersion})`;
    },
    cancel: async (timerId) => {
      const p = parseTimerId(timerId);
      if (!p) return;
      await this.tx`
        update public.job_timers set fired_at = now(), result = 'cancelled', updated_at = now()
         where target_id = ${p.bookingId} and kind = ${TIMERS[p.kind].jobKind} and expected_version = ${p.seq} and fired_at is null`;
    },
  };

  // ----- facts for 8.1 -----

  readonly facts: FactsPort = {
    sendFacts: async (b) => {
      const f = await this.venueFacts(b);
      return { venue: f.venue, pauses: f.pauses };
    },
    sendContext: (b) => this.sendContext(b),
  };

  async sendContext(b: Booking): Promise<SendContext> {
    const f = await this.venueFacts(b);
    const others = await this.tx<{ id: string; intent: string; state: string }[]>`
      select id, intent, state from public.bookings where plan_id = ${b.planId} and id <> ${b.id}`;
    const [row] = await this.tx<{ attempt: number }[]>`select attempt from public.bookings where id = ${b.id}`;
    return {
      venue: { ...f.venue, openNow: f.openNow },
      pauses: f.pauses,
      attempt: row?.attempt ?? b.attempt,
      others: others.map((o): PlanAttempt => ({ bookingId: o.id, kind: o.intent === "hold" ? "hold" : "request", state: o.state })),
    };
  }

  private async venueFacts(b: Booking): Promise<{ venue: VenueOptIn; pauses: Pauses; openNow: boolean }> {
    const [o] = await this.tx<{ optedOut: boolean; paused: boolean; wrongNumber: boolean }[]>`
      select opted_out_at is not null as opted_out, paused, wrong_number from public.venue_messaging_optins
       where place_id = ${b.details.placeId} and channel = 'whatsapp'`;
    const [p] = await this.tx<{ agent: boolean; venue: boolean; city: boolean; hours: unknown; zone: string | null }[]>`
      select exists (select 1 from public.agent_pauses where (until is null or until > now())
                       and (scope = 'all' or (scope = 'agent' and target = 'booking'))) as agent,
             exists (select 1 from public.agent_pauses where (until is null or until > now())
                       and scope = 'venue' and target = ${b.details.placeId}::text) as venue,
             exists (select 1 from public.agent_pauses a join public.cities c on c.id = pl.city_id
                      where (a.until is null or a.until > now()) and a.scope = 'city'
                        and (a.target = c.id::text or a.target = c.slug)) as city,
             pl.hours, c.time_zone as zone
        from public.places pl left join public.cities c on c.id = pl.city_id
       where pl.id = ${b.details.placeId}`;
    const open = p ? isOpenAt(p.hours, this.rt.now(), p.zone ?? "Africa/Nairobi") : null;
    return {
      venue: { exists: !!o && !o.wrongNumber, optedOut: !!o?.optedOut, paused: !!o?.paused },
      pauses: { agent: !!p?.agent, venue: !!p?.venue, city: !!p?.city },
      openNow: open !== false,
    };
  }

  // ----- effects: the desk, notices, re-plan, opt-out, ops -----

  readonly effects: EffectsPort = {
    apply: (bookingId, action, now) => this.applyEffect(bookingId, action, now),
  };

  private async applyEffect(bookingId: string, a: EffectAction, now: Date): Promise<void> {
    const [b] = await this.tx<{ planId: string | null; placeId: string; organiserId: string | null; state: BookingState }[]>`
      select plan_id, place_id, organiser_id, state from public.bookings where id = ${bookingId}`;
    if (!b) return;
    switch (a.type) {
      case "hand_to_desk":
        await this.handToDesk(bookingId, a.reason, b.state, now);
        return;
      case "notify_organiser":
        await this.notice(bookingId, b, { notice: a.notice, options: a.options, at: now.toISOString(), quoteMessageId: a.quoteMessageId ?? null });
        return;
      case "offer_self_route":
        await this.notice(bookingId, b, { notice: "self_route", options: a.routes, at: now.toISOString(), quoteMessageId: null });
        return;
      case "replan": {
        const t = this.touched.get(bookingId);
        this.touched.set(bookingId, { before: t?.before ?? b.state, after: t?.after ?? b.state, planId: b.planId, replan: true });
        await this.notice(bookingId, b, { notice: "replan", options: ["replan"], at: now.toISOString(), quoteMessageId: null });
        return;
      }
      case "record_opt_out":
        // The venue said STOP (8.5): no message from any booking from now on, until the desk records a new opt-in.
        await this.tx`update public.venue_messaging_optins set opted_out_at = coalesce(opted_out_at, now()), off_reason = coalesce(off_reason, 'stop')
                       where place_id = ${b.placeId} and channel = 'whatsapp'`;
        this.chain.push({ table: "audit_log", action: "booking.venue_opted_out", targetId: bookingId, detail: { placeId: b.placeId, messageId: a.messageId ?? null } });
        return;
      case "flag_venue_ops":
        this.chain.push({ table: "audit_log", action: "booking.venue_flagged", targetId: bookingId, detail: { placeId: b.placeId, reason: a.reason } });
        return;
    }
  }

  /** One booking_events row written by the API itself (the draft being made), held for the chain order. */
  logEvent(bookingId: string, from: BookingState | null, to: BookingState, cause: "user" | "staff" | "agent", detail: Record<string, unknown>): void {
    this.chain.push({ table: "booking_events", bookingId, from, to, cause, detail });
  }

  /** A desk item: in the booking's memory (the desk list reads it) and in the audit log. */
  async handToDesk(bookingId: string, reason: string, state: BookingState, now: Date): Promise<void> {
    const item: DeskItemMemory = { id: randomUUID(), reason, at: now.toISOString(), state, closedAt: null, closedBy: null, outcome: null };
    await this.pushMemory(bookingId, "desk", item);
    this.chain.push({ table: "audit_log", action: "booking.desk_handoff", targetId: bookingId, detail: { deskItemId: item.id, reason } });
  }

  /** Closes the open desk items of a booking. */
  async closeDesk(bookingId: string, by: string, outcome: string, now: Date): Promise<number> {
    const [r] = await this.tx<{ n: number }[]>`
      with upd as (
        update public.bookings set agent_memory = jsonb_set(agent_memory, '{desk}', (
                 select coalesce(jsonb_agg(case when d ->> 'closedAt' is null
                          then d || jsonb_build_object('closedAt', ${now.toISOString()}::text, 'closedBy', ${by}::text, 'outcome', ${outcome}::text)
                          else d end order by o), '[]'::jsonb)
                   from jsonb_array_elements(agent_memory -> 'desk') with ordinality as t(d, o)))
         where id = ${bookingId} and agent_memory is not null
        returning 1)
      select (select count(*)::int from public.bookings b, jsonb_array_elements(b.agent_memory -> 'desk') d
               where b.id = ${bookingId} and d ->> 'closedAt' is null) as n`;
    if ((r?.n ?? 0) === 0) this.chain.push({ table: "audit_log", action: "booking.desk_closed", targetId: bookingId, detail: { outcome } });
    return r?.n ?? 0;
  }

  private async notice(bookingId: string, b: { planId: string | null; organiserId: string | null }, n: NoticeMemory): Promise<void> {
    await this.pushMemory(bookingId, "notices", n, 10);
    if (!b.organiserId) return;
    await this.tx`
      insert into public.notifications (user_id, type, payload, class)
      values (${b.organiserId}, 'booking_update',
              ${this.tx.json({ bookingId, planId: b.planId, notice: n.notice, options: n.options, quoteMessageId: n.quoteMessageId } as never)}, 'plan')`;
  }

  /** The gateway's answer to one send, as the executor's own `send` treats it (after the commit). */
  async applySendResult(req: OutboundRequest, res: GatewaySendResult): Promise<StepReport[]> {
    const now = this.rt.now();
    const key = req.key;
    switch (res.status) {
      case "accepted":
        await this.store.updateOutbound(key, { waMessageId: res.messageId, status: "accepted" });
        // Only the request's acceptance moves the machine (sending to sent).
        if (req.step !== "request") return [];
        return this.executor.dispatch(req.bookingId, { type: "send_accepted", key }, now);
      case "in_flight":
        return [];
      case "failed_temp":
        await this.store.updateOutbound(key, { status: "failed_temp" });
        return this.executor.dispatch(req.bookingId, { type: "send_failed_temp", key }, now);
      case "failed_perm":
        await this.store.updateOutbound(key, { status: "failed" });
        return this.executor.dispatch(req.bookingId, { type: "send_failed_perm", key, reason: res.reason }, now);
    }
  }

  // ----- the end of the transaction -----

  /** Writes the held audit rows in chain order and moves the Plan with its booking. */
  async finish(): Promise<void> {
    for (const [id, t] of this.touched) await this.movePlan(id, t);
    for (const c of this.chain.filter((x) => x.table === "booking_events")) {
      if (c.table !== "booking_events") continue;
      await this.tx`
        insert into public.booking_events (booking_id, plan_id, from_state, to_state, cause, detail)
        values (${c.bookingId}, (select plan_id from public.bookings where id = ${c.bookingId}), ${c.from}, ${c.to}, ${c.cause},
                ${this.tx.json(c.detail as never)}::jsonb || jsonb_build_object('by', private.actor()))`;
    }
    for (const c of this.chain.filter((x) => x.table === "agent_actions")) {
      if (c.table !== "agent_actions") continue;
      const r = c.row;
      const covered = r.coveredBy ? `covered_by=${r.coveredBy}${r.coveredByApprovalId ? `;approval=${r.coveredByApprovalId}` : ""}` : null;
      await this.tx`
        insert into public.agent_actions (actor, on_behalf_of, action, target_table, target_id, approval_id, request_digest, response_digest, result, refusal_reason)
        values ('booking_agent', (select organiser_id from public.bookings where id = ${r.bookingId}),
                ${r.kind === "send" ? `booking.send.${r.step ?? "message"}${r.reason === "retry" ? ".retry" : ""}` : "booking.refusal"}, 'bookings', ${r.bookingId},
                ${asUuid(r.approvalId)}, ${r.key ?? null}, ${covered}, ${r.kind === "send" ? "done" : "refused"},
                ${r.kind === "send" ? null : (r.reason ?? "refused")})`;
    }
    for (const c of this.chain.filter((x) => x.table === "audit_log")) {
      if (c.table !== "audit_log") continue;
      await this.tx`select private.log(${c.action}, 'bookings', ${c.targetId}, ${this.tx.json(c.detail as never)})`;
    }
    this.chain.length = 0;
  }

  /**
   * The Plan follows its booking, as the self routes do (G4): the tap moves a decided Plan to `booking`,
   * a confirmed table to `booked`, and a re-plan or an attempt that ended (declined, expired, withdrawn,
   * cancelled...) back to `locked`, unless another table is confirmed. `completed` and `no_show` leave the
   * Plan to the night's own flow.
   */
  private async movePlan(bookingId: string, t: { before: BookingState; after: BookingState; planId: string | null; replan: boolean }): Promise<void> {
    if (!t.planId) return;
    const set = (to: string, from: string[]) => this.tx`
      update public.plans set status = ${to}, state_version = state_version + 1, updated_at = now()
       where id = ${t.planId} and status = any(${from}::text[])`;
    const ended = DONE.includes(t.after) && t.after !== "completed" && t.after !== "no_show" && !DONE.includes(t.before) && t.before !== "draft";
    if (t.after === "confirmed" && t.before !== "confirmed") await set("booked", ["locked", "booking"]);
    else if (t.before === "draft" && t.after !== "draft" && !DONE.includes(t.after)) await set("booking", ["locked"]);
    else if (t.replan || ended) {
      const [c] = await this.tx<{ n: number }[]>`
        select count(*)::int as n from public.bookings where plan_id = ${t.planId} and id <> ${bookingId} and state = 'confirmed'`;
      if (!c?.n) await set("locked", ["booking", "booked"]);
    }
  }
}

export function parseTimerId(id: string): { bookingId: string; kind: TimerKind; seq: number } | null {
  const m = /^([0-9a-f-]{36}):([a-z_]+):(\d+)$/i.exec(id);
  if (!m || !(m[2]! in TIMERS)) return null;
  return { bookingId: m[1]!, kind: m[2] as TimerKind, seq: Number(m[3]) };
}

// ---------- running one input ----------

const RETRYABLE_PG = new Set(["40001", "40P01"]);

/**
 * Runs `fn` in one transaction with the booking ports, retrying on a version conflict, then hands the
 * collected messages to the gateway and feeds each answer back as the next input.
 */
export async function runBooking<T>(deps: Deps, actor: string | null, fn: (x: BookingTx) => Promise<T>): Promise<T> {
  let lastErr: unknown = null;
  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      const rt = runtime;
      const { value, sends } = await deps.db.service(actor, async (tx) => {
        const x = new BookingTx(tx, rt);
        const value = await fn(x);
        await x.finish();
        return { value, sends: [...x.outbox] };
      });
      await deliver(deps, sends);
      return value;
    } catch (e) {
      const code = (e as { code?: string } | null)?.code;
      if (e instanceof VersionConflict || (code && RETRYABLE_PG.has(code))) {
        bookingStoreStats.conflicts += 1;
        lastErr = e;
        continue;
      }
      throw e;
    }
  }
  deps.log.warn("booking input gave up after 5 conflicts", { error: lastErr instanceof Error ? lastErr.message.slice(0, 200) : "unknown" });
  throw new ApiError(409, "conflict", "This booking is changing right now. Try again.");
}

/** Hands messages to the gateway after the commit; each answer is the next input (as the executor does). */
async function deliver(deps: Deps, sends: OutboundRequest[], depth = 0): Promise<void> {
  if (!sends.length) return;
  if (depth > 20) {
    deps.log.error("booking sends did not settle", { count: sends.length });
    return;
  }
  for (const req of sends) {
    let res: GatewaySendResult;
    try {
      res = await runtime.gateway.send(req);
    } catch (e) {
      res = { status: "failed_temp", detail: e instanceof Error ? e.message.slice(0, 100) : "gateway error" };
    }
    if (res.status === "in_flight") continue;
    const more = await runBookingNoDeliver(deps, (x) => x.applySendResult(req, res));
    await deliver(deps, more, depth + 1);
  }
}

async function runBookingNoDeliver(deps: Deps, fn: (x: BookingTx) => Promise<unknown>): Promise<OutboundRequest[]> {
  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      const rt = runtime;
      return await deps.db.service(null, async (tx) => {
        const x = new BookingTx(tx, rt);
        await fn(x);
        await x.finish();
        return [...x.outbox];
      });
    } catch (e) {
      const code = (e as { code?: string } | null)?.code;
      if (e instanceof VersionConflict || (code && RETRYABLE_PG.has(code))) {
        bookingStoreStats.conflicts += 1;
        continue;
      }
      throw e;
    }
  }
  throw new Error("booking send result: too many conflicts");
}

// ---------- the inputs ----------

/** Runs one event for one booking (a route). The first step's report decides the answer. */
export async function dispatchEvent(deps: Deps, actor: string | null, bookingId: string, event: BookingEvent, now = runtime.now()): Promise<StepReport[]> {
  return runBooking(deps, actor, (x) => x.executor.dispatch(bookingId, event, now));
}

/**
 * A status or a venue message from the gateway (B22's switch calls this). A late venue message on a
 * `no_reply` booking while a newer attempt is open is kept and shown to the organiser, not acted on.
 */
export async function handleGatewayEvent(deps: Deps, ev: GatewayEvent, body = ""): Promise<StepReport[]> {
  try {
    return await runBooking(deps, null, (x) => x.executor.onGatewayEvent(ev, x.rt.now(), body));
  } catch (e) {
    if (!(e instanceof WakeRefused) || ev.kind !== "message") throw e;
    const id = e.bookingId;
    await runBooking(deps, null, async (x) => {
      if (await x.store.inbound(ev.messageId)) return;
      const read = await x.reader({ booking: (await x.store.load(id))!, messageId: ev.messageId, content: ev.content });
      await x.store.addInbound({ bookingId: id, waMessageId: ev.messageId, body, parsedAnswer: read.event.answer, parseConfidence: read.event.confidence, by: read.by, flagged: read.flagged, note: "newer_attempt_open", at: x.rt.now().toISOString() });
      await x.effects.apply(id, { type: "notify_organiser", notice: "reply_after_close", options: ["call_yourself"], quoteMessageId: ev.messageId }, x.rt.now());
    });
    return [];
  }
}
