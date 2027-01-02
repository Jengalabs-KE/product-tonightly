import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { COLUMNS } from "../lib/columns.ts";
import { nairobiToday } from "../lib/format.ts";
import { VERSIONS_READ } from "../lib/history.ts";
import { canOpen } from "../lib/roles.ts";
import { isUrgent, sortQueue } from "../lib/queue.ts";
import type { Staff } from "./session.ts";
import { staffClient } from "./supabase.ts";

/**
 * Reads for every screen. Each runs as the signed-in staff member, so row-level security decides
 * what comes back; each names its columns (lib/columns.ts). A failed read throws, and the page
 * shows the error instead of an empty list that looks like "nothing to do".
 */
type Row = Record<string, unknown>;

function db(staff: Staff): SupabaseClient {
  return staffClient(staff.accessToken);
}

function rows<T = Row>(r: { data: unknown; error: { message: string } | null }, what: string): T[] {
  if (r.error) throw new Error(`Could not read ${what}: ${r.error.message}`);
  return (r.data ?? []) as T[];
}

function one<T = Row>(r: { data: unknown; error: { message: string } | null }, what: string): T | null {
  if (r.error) throw new Error(`Could not read ${what}: ${r.error.message}`);
  return (r.data ?? null) as T | null;
}

const OPEN_TAKEDOWN = "(received,hidden,escalated)";
const SOURCE_STATS_COLS = "source_id, decided_30d, approved_30d, corrected_30d, open_items, checked_ever, spot_samples_7d, spot_wrong_7d";
export const STUCK_BOOKING_STATES = ["human_review", "clarifying", "needs_info", "no_reply", "send_failed", "waiting", "followed_up", "sent", "delivered", "read"];

// Home --------------------------------------------------------------------------------------------

export interface HomeCounts {
  queueOpen?: number;
  queueUrgent?: number;
  takedownsOpen?: { id: string; due_at: string; received_at: string; state: string; subject: string | null; legal_notice: boolean }[];
  reportsOpen?: number;
  appealsOpen?: number;
  claimsPending?: number;
  bookingsStuck?: number;
  breakersTripped?: number;
  pausesActive?: number;
}

export async function homeCounts(staff: Staff): Promise<HomeCounts> {
  const c = db(staff);
  const out: HomeCounts = {};
  const tasks: Promise<void>[] = [];
  const count = async (q: PromiseLike<{ count: number | null; error: { message: string } | null }>, what: string) => {
    const r = await q;
    if (r.error) throw new Error(`Could not count ${what}: ${r.error.message}`);
    return r.count ?? 0;
  };
  if (canOpen("queue", staff.roles)) {
    tasks.push((async () => {
      const list = rows<{ urgent: boolean; starts_at: string | null; due_by: string; created_at: string; state: string; kind: string | null; id: string }>(
        await c.from("admin_queue").select("id, urgent, starts_at, due_by, created_at, state, kind").neq("state", "decided").limit(2000),
        "the queue");
      out.queueOpen = list.length;
      out.queueUrgent = list.filter((r) => isUrgent(r)).length;
    })());
  }
  if (canOpen("takedowns", staff.roles)) {
    tasks.push((async () => {
      out.takedownsOpen = rows(await c.from("takedown_requests").select("id, due_at, received_at, state, subject, legal_notice")
        .filter("state", "in", OPEN_TAKEDOWN).order("due_at").limit(50), "takedowns");
    })());
  }
  if (canOpen("claims", staff.roles)) {
    tasks.push((async () => {
      out.claimsPending = await count(c.from("venue_claims").select("id", { count: "exact", head: true }).eq("status", "pending"), "claims");
    })());
  }
  if (canOpen("moderation", staff.roles)) {
    tasks.push((async () => {
      out.reportsOpen = await count(c.from("reports").select("id", { count: "exact", head: true }).in("status", ["open", "reviewing"]), "reports");
      out.appealsOpen = await count(c.from("reports").select("id", { count: "exact", head: true }).eq("appeal_state", "requested"), "appeals");
    })());
  }
  if (canOpen("bookings", staff.roles)) {
    tasks.push((async () => {
      out.bookingsStuck = await count(c.from("bookings").select("id", { count: "exact", head: true }).in("state", ["human_review", "no_reply", "send_failed", "needs_info"]), "bookings");
    })());
  }
  if (canOpen("cost", staff.roles)) {
    tasks.push((async () => {
      const today = nairobiToday();
      out.breakersTripped = await count(c.from("budget_days").select("day", { count: "exact", head: true }).eq("day", today).neq("breaker_state", "ok"), "breakers");
    })());
  }
  if (canOpen("agents", staff.roles)) {
    tasks.push((async () => {
      const p = rows<{ until: string | null }>(await c.from("agent_pauses").select("id, until").limit(500), "pauses");
      out.pausesActive = p.filter((x) => !x.until || new Date(x.until).getTime() > Date.now()).length;
    })());
  }
  await Promise.all(tasks);
  return out;
}

/** Brackets, commas, * and every kind of quote mark, straight or curly. */
const ANY_ONE = /[(),*'‘’"“”]/g;

/**
 * A typed search as the words themselves. %, _ and \ mean themselves. Spaces between words stand
 * for any signs, as a stored name may hold two where one is seen; `namePattern` then lets only spaces through. A bracket,
 * comma or quote mark stands for any one sign, so a name holding one (straight or curly) is found, unless
 * nothing but such signs and spaces was typed (which would then match nearly everything). PostgREST reads
 * * as %, so it too stands for one sign, and alone it finds nothing.
 */
export function searchTerm(v: string): string {
  const typed = v.trim().replace(/\s+/g, " ");
  const literal = typed.replace(/[\\%_]/g, "\\$&");
  const words = typed.replace(ANY_ONE, "").trim() !== "";
  return words ? literal.replace(ANY_ONE, "_").replaceAll(" ", "%") : literal.replace(/\*/g, "\\_");
}

/** A space as a stored name may hold it, the no-break kinds too. */
const GAP = "[\\s\\u00a0\\u2007\\u202f]";
/** A quote mark as a stored name may hold it: straight, curly, or one that looks like it. */
const QUOTE = "['‘’‛ʼʻ′`´\"“”„″]";

/**
 * The typed words as a pattern the database holds names against: every sign is a plain letter, a run of
 * spaces is any run of spaces, and nothing else may stand between two words. A quote mark is any quote mark.
 */
export function namePattern(v: string): string {
  return v.trim().replace(/\s+/g, " ").replace(/[\\^$.*+?()[\]{}|]/g, "\\$&").replace(/['‘’"“”]/g, QUOTE).replaceAll(" ", `${GAP}+`);
}

/** Listings that carry the whole typed name are read apart from the rest, up to this many. */
const WHOLE_NAMES = 200;
type NameQuery = ReturnType<ReturnType<SupabaseClient["from"]>["select"]>;

/**
 * A search by name. Listings with the whole name as typed come first and are all kept, as there is no more
 * to type to find them; the names that only hold it fill the list up to its size. `cut` says if any were left out.
 */
async function byName(read: () => PromiseLike<unknown>, column: "name" | "title", q: string, size: number, what: string): Promise<{ list: Row[]; cut: boolean }> {
  const query = () => read() as NameQuery;
  const words = namePattern(q);
  const [whole, holding] = await Promise.all([
    query().filter(column, "imatch", `^${GAP}*${words}${GAP}*$`).limit(WHOLE_NAMES).then((r) => rows(r, what)),
    query().ilike(column, `%${searchTerm(q)}%`).filter(column, "imatch", words).limit(size + WHOLE_NAMES).then((r) => rows(r, what)),
  ]);
  const typed = q.trim();
  const same = (r: Row) => String(r[column]).trim() === typed;
  const all = [...new Map([...whole.filter(same), ...whole, ...holding].map((r) => [r.id, r])).values()];
  const list = all.slice(0, Math.max(size, whole.length));
  return { list, cut: all.length > list.length };
}

// X1 Queue ----------------------------------------------------------------------------------------

export interface QueueListRow {
  id: string;
  kind: string | null;
  category: string | null;
  fields: Row | null;
  reason_codes: string[];
  urgent: boolean;
  due_by: string;
  created_at: string;
  state: string;
  assigned_to: string | null;
  starts_at: string | null;
  taken_at: string;
  confidence: number | null;
  source_name: string | null;
  source_human_only: boolean | null;
}

const QUEUE_COLS =
  "id, candidate_id, kind, category, fields, reason_codes, urgent, due_by, created_at, taken_at, state, assigned_to, starts_at, confidence, source_name, source_human_only";

export async function queueList(staff: Staff, f: { kind?: string; category?: string; reason?: string; mine?: boolean } = {}): Promise<QueueListRow[]> {
  let q = db(staff).from("admin_queue").select(QUEUE_COLS).neq("state", "decided").limit(1000);
  if (f.kind) q = q.eq("kind", f.kind);
  if (f.category) q = q.eq("category", f.category);
  if (f.reason) q = q.contains("reason_codes", [f.reason]);
  if (f.mine) q = q.eq("assigned_to", staff.userId);
  return sortQueue(rows<QueueListRow>(await q, "the queue"));
}

export interface QueueItem extends QueueListRow {
  candidate_id: string | null;
  evidence: Row | null;
  confidence_parts: Row | null;
  match_id: string | null;
  match_score: number | null;
  fetched_at: string | null;
  decision: string | null;
  decided_by: string | null;
  decided_at: string | null;
  edit_diff: Row | null;
  source_id: string | null;
  source_key: string | null;
  source_type: string | null;
  source_url: string | null;
  source_risk_tier: number | null;
  source_reliability: number | null;
  source_stopped: boolean | null;
}

export async function queueItem(staff: Staff, id: string): Promise<{
  item: QueueItem;
  match: Row | null;
  stats: Row | null;
  nextId: string | null;
  prevId: string | null;
  position: number;
  total: number;
} | null> {
  const c = db(staff);
  const item = one<QueueItem>(
    await c.from("admin_queue").select(`${QUEUE_COLS}, evidence, confidence_parts, match_id, match_score, fetched_at, decision, decided_by, decided_at, edit_diff, source_id, source_key, source_type, source_url, source_risk_tier, source_reliability, source_stopped`)
      .eq("id", id).maybeSingle(),
    "the queue item");
  if (!item) return null;
  const [list, match, stats] = await Promise.all([
    queueList(staff),
    item.kind === "venue_change" && typeof (item.fields as Row | null)?.place_id === "string"
      ? c.from("places").select(COLUMNS.places).eq("id", (item.fields as Row).place_id as string).maybeSingle().then((r) => one(r, "the place"))
      : item.match_id
      ? item.kind === "event"
        ? c.from("events").select(COLUMNS.events).eq("id", item.match_id).maybeSingle().then((r) => one(r, "the matching event"))
        : c.from("places").select(COLUMNS.places).eq("id", item.match_id).maybeSingle().then((r) => one(r, "the matching place"))
      : Promise.resolve(null),
    item.source_id
      ? c.from("admin_source_stats").select(SOURCE_STATS_COLS).eq("source_id", item.source_id).maybeSingle().then((r) => one(r, "source stats"))
      : Promise.resolve(null),
  ]);
  // Next and previous skip items another staff member took in the last 30 minutes (the database
  // keeps those theirs); older ones are fair to take over.
  const free = (r: QueueListRow) =>
    r.id === id || !r.assigned_to || r.assigned_to === staff.userId || Date.now() - new Date(r.taken_at).getTime() > 30 * 60_000;
  const workable = list.filter(free);
  const at = workable.findIndex((r) => r.id === id);
  // At the end of the list, start again from the top: the order moves as events cross the 48-hour
  // line, so open items can sit above this one.
  const nextId = (at >= 0 ? workable[at + 1]?.id : undefined) ?? workable.find((r) => r.id !== id)?.id ?? null;
  const prevId = at > 0 ? (workable[at - 1]?.id ?? null) : null;
  return { item, match, stats, nextId, prevId, position: at + 1, total: workable.length };
}

export async function spotChecksOpen(staff: Staff): Promise<Row[]> {
  return rows(await db(staff).from("spot_checks").select("id, item_table, item_id, source_id, sampled_at").is("correct", null).order("sampled_at").limit(50), "spot checks");
}

// X2 Places ---------------------------------------------------------------------------------------

export async function placeSearch(staff: Staff, q: string, listing?: string): Promise<Row[]> {
  const query = () => {
    const r = db(staff).from("places").select(COLUMNS.places_brief).order("name");
    return listing ? r.eq("listing_status", listing) : r;
  };
  return q.trim() ? (await byName(query, "name", q, 50, "places")).list : rows(await query().limit(50), "places");
}

export async function placeDetail(staff: Staff, id: string) {
  const c = db(staff);
  const place = one(await c.from("places").select(COLUMNS.places).eq("id", id).maybeSingle(), "the place");
  if (!place) return null;
  const [values, history, trail, merges, external, area, check, hide] = await Promise.all([
    c.from("place_field_values").select("id, field, value, licence_class, fetched_at, confidence, is_current, sources(key, name, paused, opted_out)")
      .eq("place_id", id).order("field").order("is_current", { ascending: false }).order("fetched_at", { ascending: false }).limit(500)
      .then((r) => rows(r, "field values")),
    c.from("places_history").select("history_id, op, row_data, valid_from, valid_to, changed_by, changed_role").eq("row_id", id)
      .order("valid_to", { ascending: false }).limit(VERSIONS_READ).then((r) => rows(r, "history")),
    // Who hid, removed or showed it again, and why (from the activity log; a removal empties places_history).
    c.from("admin_place_trail").select("seq, at, actor, what, reason, via").eq("place_id", id)
      .order("seq", { ascending: false }).limit(50).then((r) => rows(r, "listing decisions")),
    c.from("merges").select("id, kind, kept_id, merged_id, score, by_staff, undone_at, created_at").or(`kept_id.eq.${id},merged_id.eq.${id}`)
      .order("created_at", { ascending: false }).then((r) => rows(r, "merges")),
    c.from("place_external_ids").select("system, external_id").eq("place_id", id).then((r) => rows(r, "outside IDs")),
    place.area_id ? c.from("areas").select("name").eq("id", place.area_id as string).maybeSingle().then((r) => one(r, "area")) : Promise.resolve(null),
    // pxl6r: who checked the web address, and whether the reader's rule hid the place.
    c.from("place_website_checks").select(COLUMNS.place_website_checks).eq("place_id", id).maybeSingle().then((r) => one(r, "the web address check")),
    c.from("place_rule_hides").select("rule, word, state, shown_why, updated_at").eq("place_id", id).maybeSingle().then((r) => one(r, "the hiding rule")),
  ]);
  return { place, values, history, trail, merges, external, area, check, hide };
}

// X3 Events ---------------------------------------------------------------------------------------

export async function eventList(staff: Staff, f: { q?: string; status?: string; listing?: string; past?: boolean; venue?: boolean } = {}): Promise<Row[]> {
  const query = () => {
    let r = db(staff).from("events").select(`${COLUMNS.events_brief}, event_venue_tags${f.venue ? "!inner" : ""}(place_id)`);
    r = f.past ? r.lt("starts_at", new Date().toISOString()).order("starts_at", { ascending: false })
      : r.gte("starts_at", new Date(Date.now() - 12 * 3_600_000).toISOString()).order("starts_at");
    if (f.status) r = r.eq("status", f.status);
    if (f.listing) r = r.eq("listing_status", f.listing);
    return r;
  };
  return f.q?.trim() ? (await byName(query, "title", f.q, 200, "events")).list : rows(await query().limit(200), "events");
}

export async function eventDetail(staff: Staff, id: string) {
  const c = db(staff);
  const event = one(await c.from("events").select(COLUMNS.events).eq("id", id).maybeSingle(), "the event");
  if (!event) return null;
  // The tag: the venue was taken down; the event stays as it is (migration pxdrill_01).
  const tag = one(await c.from("event_venue_tags").select("place_id, created_at").eq("event_id", id).maybeSingle(), "the venue tag");
  const placeId = (event.place_id ?? tag?.place_id) as string | undefined;
  const [sightings, history, place, series] = await Promise.all([
    c.from("event_sources").select("id, url, first_seen, last_checked, evidence, confidence, sources(key, name)").eq("event_id", id)
      .then((r) => rows(r, "sightings")),
    c.from("events_history").select("history_id, op, row_data, valid_from, valid_to, changed_by").eq("row_id", id)
      .order("valid_to", { ascending: false }).limit(VERSIONS_READ).then((r) => rows(r, "history")),
    placeId ? c.from("places").select(COLUMNS.places_brief).eq("id", placeId).maybeSingle().then((r) => one(r, "venue")) : Promise.resolve(null),
    seriesList(staff),
  ]);
  return { event, tag, sightings, history, place, series };
}

export async function seriesList(staff: Staff): Promise<Row[]> {
  return rows(await db(staff).from("event_series").select("id, title, organiser_name, usual_month, usual_place_id, recurrence_rule, next_window_start, next_window_end, city_id")
    .order("next_window_start", { nullsFirst: false }).limit(300), "series");
}

// X4 Claims ---------------------------------------------------------------------------------------

export async function claimList(staff: Staff): Promise<{ pending: Row[]; recent: Row[] }> {
  const c = db(staff);
  const cols = `${COLUMNS.venue_claims}, places(id, name, address)`;
  const [pending, recent] = await Promise.all([
    c.from("venue_claims").select(cols).eq("status", "pending").order("created_at").limit(200).then((r) => rows(r, "claims")),
    c.from("venue_claims").select(cols).neq("status", "pending").order("created_at", { ascending: false }).limit(30).then((r) => rows(r, "claims")),
  ]);
  return { pending, recent };
}

// X5 Moderation -----------------------------------------------------------------------------------

/** The moderation list shows this many open reports at most; `openTotal` says how many are waiting in all. */
export const REPORT_LIMIT = 200;
/** These are listed before everything else, however old the rest of the queue is. */
const URGENT = ["harm", "legal", "safety"];

/** Open reports: the urgent ones first, each part by first look, then due time, then age. */
async function openReports(c: ReturnType<typeof db>): Promise<{ open: Row[]; openTotal: number }> {
  const part = () =>
    c.from("reports").select(COLUMNS.reports, { count: "exact" }).in("status", ["open", "reviewing"])
      .order("first_look_by").order("due_by").order("created_at");
  const [urgent, rest] = await Promise.all([
    part().in("category", URGENT).limit(REPORT_LIMIT),
    part().or(`category.is.null,category.not.in.(${URGENT.join(",")})`).limit(REPORT_LIMIT),
  ]);
  const first = rows(urgent, "reports");
  const then = rows(rest, "reports");
  return {
    open: [...first, ...then].slice(0, REPORT_LIMIT),
    openTotal: (urgent.count ?? first.length) + (rest.count ?? then.length),
  };
}

/** How many closed reports that still hold a guest's words show on one page. */
export const CLOSED_WORDS_PAGE = 25;

/** Closed reports whose copy still holds what the guest typed, newest first, so staff can take the words out. */
export async function closedWords(staff: Staff, page: number): Promise<{ rows: Row[]; total: number }> {
  const from = (page - 1) * CLOSED_WORDS_PAGE;
  const r = await db(staff).from("plan_guest_word_reports")
    .select(`${COLUMNS.plan_guest_word_reports}, reports!inner(reason, decision, status, decided_at)`, { count: "exact" })
    .in("reports.status", ["actioned", "dismissed"]).not("text", "is", null)
    .order("created_at", { ascending: false }).order("report_id", { ascending: false }).range(from, from + CLOSED_WORDS_PAGE - 1);
  // A page past the end is an empty page, not an error.
  if (r.error?.code === "PGRST103") return { rows: [], total: from };
  return { rows: rows(r, "closed reports"), total: r.count ?? 0 };
}

export async function reportList(staff: Staff): Promise<{ open: Row[]; openTotal: number; appeals: Row[]; targets: Record<string, Row>; reasons: Record<string, string>; unsure: string[] }> {
  const c = db(staff);
  const [{ open, openTotal }, appeals] = await Promise.all([
    openReports(c),
    c.from("reports").select(COLUMNS.reports).eq("appeal_state", "requested").order("created_at").limit(100).then((r) => rows(r, "appeals")),
  ]);
  const all = [...open, ...appeals];
  const ids = (t: string) => [...new Set(all.filter((r) => r.target_table === t).map((r) => r.target_id as string))];
  const targets: Record<string, Row> = {};
  const load = async (t: string, cols: string) => {
    const list = ids(t);
    if (list.length === 0) return;
    for (const row of rows(await c.from(t).select(cols).in(t === "party_details" ? "plan_id" : "id", list), t)) {
      targets[`${t}:${String(row.id ?? row.plan_id)}`] = row;
    }
  };
  // A reported guest suggestion has left its plan: what is shown is the report's own copy.
  const loadWords = async () => {
    const mine = all.filter((r) => r.target_table === "plan_guest_words");
    if (mine.length === 0) return;
    const copies = rows(await c.from("plan_guest_word_reports").select(COLUMNS.plan_guest_word_reports).in("report_id", mine.map((r) => r.id as string)), "reported words");
    for (const r of mine) {
      const copy = copies.find((x) => x.report_id === r.id);
      if (copy) targets[`plan_guest_words:${String(r.target_id)}`] = copy;
    }
  };
  // Why the first decision was made: the note the report links to. Only a report with no link falls back
  // on the notes of that same decision on the same thing, and then only when a single one fits.
  const reasons: Record<string, string> = {};
  const unsure: string[] = [];
  const loadReasons = async () => {
    const linked = appeals.filter((r) => typeof r.moderation_action_id === "string");
    const bare = appeals.filter((r) => typeof r.moderation_action_id !== "string" && r.decision);
    const note = "id, target_table, target_id, action, reason, created_at";
    const [own, others] = await Promise.all([
      linked.length
        ? c.from("moderation_actions").select(note).in("id", linked.map((r) => r.moderation_action_id as string)).then((r) => rows(r, "why each decision was made"))
        : Promise.resolve([] as Row[]),
      bare.length
        ? c.from("moderation_actions").select(note).in("target_id", [...new Set(bare.map((r) => r.target_id as string))])
          .order("created_at", { ascending: false }).limit(500).then((r) => rows(r, "why each decision was made"))
        : Promise.resolve([] as Row[]),
    ]);
    for (const r of linked) {
      const said = own.find((n) => n.id === r.moderation_action_id)?.reason;
      if (said) reasons[String(r.id)] = String(said);
    }
    for (const r of bare) {
      const fit = others.filter((n) => n.target_table === r.target_table && n.target_id === r.target_id && n.action === r.decision);
      if (fit.length > 1) unsure.push(String(r.id));
      else if (fit[0]?.reason) reasons[String(r.id)] = String(fit[0].reason);
    }
  };
  await Promise.all([
    loadReasons(),
    loadWords(),
    load("takes", "id, body, overall, status, place_id, event_id, author_id, is_safety_report, created_at"),
    load("take_comments", "id, body, status, take_id, author_id, created_at"),
    load("users", COLUMNS.users),
    load("places", COLUMNS.places_brief),
    load("events", COLUMNS.events_brief),
    load("party_details", "plan_id, type, visibility, max_guests, adults_only"),
  ]);
  return { open, openTotal, appeals, targets, reasons, unsure };
}

// X6 Takedowns ------------------------------------------------------------------------------------

export async function takedownList(staff: Staff): Promise<{ open: Row[]; closed: Row[]; rule: unknown }> {
  const c = db(staff);
  const [open, closed, rule] = await Promise.all([
    c.from("takedown_requests").select(COLUMNS.takedown_requests).filter("state", "in", OPEN_TAKEDOWN).order("due_at").limit(200).then((r) => rows(r, "takedowns")),
    c.from("takedown_requests").select(COLUMNS.takedown_requests).not("state", "in", OPEN_TAKEDOWN).order("received_at", { ascending: false }).limit(30).then((r) => rows(r, "takedowns")),
    takedownRule(staff),
  ]);
  return { open, closed, rule };
}

export async function takedownRule(staff: Staff): Promise<unknown> {
  const r = one<{ value: unknown }>(await db(staff).from("app_config").select("value").eq("scope", "global").eq("key", "takedown").maybeSingle(), "the takedown rule");
  return r?.value ?? null;
}

export async function takedownDetail(staff: Staff, id: string) {
  const c = db(staff);
  const t = one(await c.from("takedown_requests").select(COLUMNS.takedown_requests).eq("id", id).maybeSingle(), "the takedown");
  if (!t) return null;
  const targets = Array.isArray(t.targets) ? (t.targets as unknown[]) : [];
  const objs = targets.filter((x): x is { table: string; id: string } => !!x && typeof x === "object");
  const listed = objs.filter((o) => o.table === "places" || o.table === "events").map((o) => o.id);
  const [places, events, activities, rule, optouts, merges] = await Promise.all([
    objs.some((o) => o.table === "places") ? c.from("places").select(COLUMNS.places_brief).in("id", objs.filter((o) => o.table === "places").map((o) => o.id)).then((r) => rows(r, "places")) : Promise.resolve([]),
    objs.some((o) => o.table === "events") ? c.from("events").select(COLUMNS.events_brief).in("id", objs.filter((o) => o.table === "events").map((o) => o.id)).then((r) => rows(r, "events")) : Promise.resolve([]),
    objs.some((o) => o.table === "activities") ? c.from("activities").select(COLUMNS.activities_brief).in("id", objs.filter((o) => o.table === "activities").map((o) => o.id)).then((r) => rows(r, "activities")) : Promise.resolve([]),
    takedownRule(staff),
    c.from("source_optouts").select("id, pattern, scope, since").eq("request_id", id).then((r) => rows(r, "opt-outs")),
    // Merged records are one listing: the page ticks and unticks them together.
    listed.length ? c.from("merges").select("kept_id, merged_id").is("undone_at", null).in("merged_id", listed).then((r) => rows<{ kept_id: string; merged_id: string }>(r, "merges")) : Promise.resolve([]),
  ]);
  // Taking down a venue leaves the events there listed, with its name: show them, so staff can take them down too.
  // They are linked to the place, or carry the tag (named in words only, or unlinked by the nightly job), or both.
  const placeIds = objs.filter((o) => o.table === "places").map((o) => o.id);
  const upcoming = (cols: string, key: string) => c.from("events").select(cols).in(key, placeIds).eq("listing_status", "live")
    .gte("starts_at", new Date().toISOString()).order("starts_at").limit(50).then((r) => rows(r, "events at the venue"));
  const linked = placeIds.length
    ? (await Promise.all([upcoming(COLUMNS.events_brief, "place_id"), upcoming(`${COLUMNS.events_brief}, event_venue_tags!inner(place_id)`, "event_venue_tags.place_id")])).flat()
    : [];
  const atVenue = [...new Map(linked.map((e) => [e.id, e])).values()];
  return { t, targets, places, events, activities, atVenue, rule, optouts, merges };
}

export async function listingSearch(staff: Staff, q: string): Promise<{ places: Row[]; events: Row[]; activities: Row[]; cut: string[] }> {
  if (q.trim().length < 2) return { places: [], events: [], activities: [], cut: [] };
  const c = db(staff);
  const [places, events, activities] = await Promise.all([
    byName(() => c.from("places").select(COLUMNS.places_brief).order("name"), "name", q, 15, "places"),
    byName(() => c.from("events").select(COLUMNS.events_brief).order("starts_at", { ascending: false }), "title", q, 15, "events"),
    byName(() => c.from("activities").select(COLUMNS.activities_brief).order("title"), "title", q, 15, "activities"),
  ]);
  const cut = [...(places.cut ? ["places"] : []), ...(events.cut ? ["events"] : []), ...(activities.cut ? ["things to do"] : [])];
  return { places: places.list, events: events.list, activities: activities.list, cut };
}

// X7 Agents ---------------------------------------------------------------------------------------

export async function agentOverview(staff: Staff) {
  const c = db(staff);
  const since = new Date(Date.now() - 24 * 3_600_000).toISOString();
  const [runs, actions, pauses] = await Promise.all([
    c.from("agent_runs").select("id, agent, outcome, cost_micro_usd, latency_ms, level_used, started_at, tool_calls").gte("started_at", since)
      .order("started_at", { ascending: false }).limit(5000).then((r) => rows<{ id: string; agent: string; outcome: string | null; cost_micro_usd: number; latency_ms: number | null; started_at: string }>(r, "agent runs")),
    c.from("agent_actions").select("seq, run_id, actor, action, target_table, target_id, approval_id, result, refusal_reason, cost_micro_usd, created_at")
      .order("seq", { ascending: false }).limit(100).then((r) => rows(r, "agent actions")),
    c.from("agent_pauses").select("id, scope, target, set_by, reason, until, created_at").order("created_at", { ascending: false }).limit(200)
      .then((r) => rows<Row & { until: string | null }>(r, "pauses")),
  ]);
  const bad = (r: { outcome: string | null }) => !!r.outcome && /fail|error|refus/i.test(r.outcome);
  const byAgent = new Map<string, { runs: number; failed: number; cost: number; latency: number[] }>();
  for (const r of runs) {
    const a = byAgent.get(r.agent) ?? { runs: 0, failed: 0, cost: 0, latency: [] };
    a.runs++;
    if (bad(r)) a.failed++;
    a.cost += Number(r.cost_micro_usd ?? 0);
    if (r.latency_ms) a.latency.push(r.latency_ms);
    byAgent.set(r.agent, a);
  }
  const active = pauses.filter((p) => !p.until || new Date(p.until).getTime() > Date.now());
  const ended = pauses.filter((p) => p.until && new Date(p.until).getTime() <= Date.now()).slice(0, 20);
  // A paused venue by its name, and who lifted an ended pause (one that ran to its end has no such row).
  const venueIds = [...new Set([...active, ...ended].filter((p) => p.scope === "venue").map((p) => String(p.target)))];
  const endedIds = ended.map((p) => String(p.id));
  const [venues, lifts] = await Promise.all([
    venueIds.length ? c.from("places").select(COLUMNS.places_brief).in("id", venueIds).then((r) => rows(r, "paused venues")) : Promise.resolve([]),
    endedIds.length ? c.from("audit_log").select("actor, target_id").eq("action", "admin.pause.lift").in("target_id", endedIds).then((r) => rows(r, "who lifted pauses")) : Promise.resolve([]),
  ]);
  return {
    byAgent: [...byAgent.entries()].map(([agent, v]) => ({ agent, ...v })),
    failedRuns: runs.filter(bad).slice(0, 20),
    actions,
    active,
    ended,
    venueNames: Object.fromEntries(venues.map((v) => [String(v.id), String(v.name)])),
    liftedBy: Object.fromEntries(lifts.map((l) => [String(l.target_id), l.actor as string | null])),
  };
}

// X8 Bookings -------------------------------------------------------------------------------------

/** pf25: the states in which a person on the desk can take a booking over from the booking agent. */
export const DESK_STATES = [...STUCK_BOOKING_STATES, "approved", "sending", "counter_offered", "deposit_info"];

/**
 * The desk queue: stuck bookings, and (pf25) live bookings that the agent handed to the desk or that a
 * person has taken over, whatever their state.
 */
export async function stuckBookings(staff: Staff): Promise<Row[]> {
  const columns = `${COLUMNS.bookings}, places(id, name, phone)`;
  const [stuck, handed] = await Promise.all([
    db(staff).from("bookings").select(`${columns}, booking_handoffs(${COLUMNS.booking_handoffs})`)
      .in("state", STUCK_BOOKING_STATES).order("requested_slot").limit(200),
    db(staff).from("bookings").select(`${columns}, booking_handoffs!inner(${COLUMNS.booking_handoffs})`)
      .in("state", DESK_STATES).order("requested_slot").limit(200),
  ]);
  const byId = new Map<unknown, Row>();
  for (const b of [...rows(handed, "bookings with the desk"), ...rows(stuck, "bookings")]) {
    const h = handoffOf(b);
    // A row only there for the organiser's name change is not the desk's job.
    if (STUCK_BOOKING_STATES.includes(b.state as string) || h?.holder || h?.asked_at) byId.set(b.id, b);
  }
  const rank: Record<string, number> = { human_review: 0, no_reply: 1, send_failed: 1, needs_info: 2, clarifying: 2 };
  const order = (b: Row) => (handoffOf(b)?.holder || handoffOf(b)?.asked_at ? 0 : rank[b.state as string] ?? 3);
  return [...byId.values()].sort((a, b) => order(a) - order(b) || String(a.requested_slot).localeCompare(String(b.requested_slot)));
}

/** The embedded hand-off row, whether the database returns it as one object or a list. */
export function handoffOf(b: Row): { asked_at: string | null; holder: string | null; taken_at: string | null; with_desk: boolean; question: string | null } | null {
  const h = Array.isArray(b.booking_handoffs) ? b.booking_handoffs[0] : b.booking_handoffs;
  return (h as ReturnType<typeof handoffOf>) ?? null;
}

/** pf25: what the venues wrote on these bookings, newest first. The words are dropped after 90 days. */
export async function bookingReplies(staff: Staff, ids: string[]): Promise<Row[]> {
  if (ids.length === 0) return [];
  return rows(await db(staff).from("booking_messages").select(COLUMNS.booking_messages).in("booking_id", ids).eq("direction", "inbound")
    .order("created_at", { ascending: false }).limit(500), "venue replies");
}

export async function bookingEvents(staff: Staff, ids: string[]): Promise<Row[]> {
  if (ids.length === 0) return [];
  return rows(await db(staff).from("booking_events").select("seq, booking_id, from_state, to_state, cause, created_at").in("booking_id", ids)
    .order("seq", { ascending: false }).limit(500), "booking events");
}

// X9 Quality --------------------------------------------------------------------------------------

export async function qualityByArea(staff: Staff): Promise<Row[]> {
  return rows(await db(staff).from("admin_quality_by_area").select("area_id, area_name, city_id, live_places, hidden_places, with_hours, with_contact, with_price, checked_90d, stale_60d, status_unverified, categories_covered, reports_30d, possible_duplicates, events_not_rechecked").order("live_places", { ascending: false }), "data quality");
}

const COVERAGE_COLS =
  "city_id, area_key, area_name, area_order, area_id, live_places, going_out, everyday, with_hours, with_contact, with_price, with_photos, going_out_categories, checked_90d, stale_60d, status_unverified, drawable, events_next_14d, events_not_rechecked, events_past_start, takes_over_90d, photos_over_90d";
const HAND_CHECK_RUN_COLS = "id, city_id, target, drawn, founder_picks, shares, drawn_by, drawn_at";
const HAND_CHECK_ITEM_COLS =
  "id, run_id, place_id, area_key, area_name, area_order, position, founder_pick, is_open, right_spot, right_category, hours_right, passed, note, checked_by, checked_at";

/** ps2011: the ten area rows per city (nine launch areas and the rest of the box), with categories and sources. */
export async function qualityOverview(staff: Staff) {
  const c = db(staff);
  const [coverage, categories, sources, cities] = await Promise.all([
    c.from("admin_quality_coverage").select(COVERAGE_COLS).order("city_id").order("area_order").then((r) => rows(r, "coverage by area")),
    c.from("admin_quality_area_categories").select("city_id, area_key, category, category_name, category_order, everyday, live_places")
      .order("category_order").then((r) => rows(r, "categories by area")),
    c.from("admin_quality_area_sources").select("city_id, area_key, source, live_places").order("source").then((r) => rows(r, "sources by area")),
    c.from("cities").select("id, slug, name").order("name").then((r) => rows(r, "cities")),
  ]);
  return { coverage, categories, sources, cities };
}

/**
 * pu2: per-source quality. One row per source (switches, rows stored, newest stored time, last recorded
 * run) and the live events and trend items per source and area row. Places per source and area come from
 * qualityOverview (ps2011), not from here.
 */
export async function sourceQualityOverview(staff: Staff) {
  const c = db(staff);
  const [sources, areas] = await Promise.all([
    c.from("admin_source_quality")
      .select("source_id, key, name, type, licence_class, risk_tier, schedule, paused, opted_out, human_only, stored_rows, newest_stored_at, runs_recorded, last_run_started_at, last_run_finished_at")
      .order("name").then((r) => rows(r, "source quality")),
    c.from("admin_source_quality_areas").select("city_id, area_key, source, events, trend_items").order("source").then((r) => rows(r, "source quality by area")),
  ]);
  return { sources, areas };
}

/** The latest hand-check runs (newest first), the chosen run's places, and those places' names. */
export async function handCheck(staff: Staff, runId?: string) {
  const c = db(staff);
  const runs = rows(await c.from("hand_check_runs").select(HAND_CHECK_RUN_COLS).order("drawn_at", { ascending: false }).limit(20), "hand-check runs");
  const run = (runId ? runs.find((r) => r.id === runId) : undefined) ?? runs[0] ?? null;
  if (!run) return { runs, run: null, items: [] as Row[], places: {} as Record<string, Row> };
  const items = rows(await c.from("hand_check_items").select(HAND_CHECK_ITEM_COLS).eq("run_id", run.id as string).order("position"), "hand-check places");
  const ids = items.map((i) => i.place_id as string);
  const places: Record<string, Row> = {};
  for (let i = 0; i < ids.length; i += 100) {
    const chunk = ids.slice(i, i + 100);
    for (const p of rows(await c.from("places").select(COLUMNS.places_brief).in("id", chunk), "hand-check place names")) places[p.id as string] = p;
  }
  return { runs, run, items, places };
}

// Categories (ps203) ------------------------------------------------------------------------------

export interface PlaceKindQueueRow {
  place_id: string;
  name: string;
  category: string;
  subcategory: string | null;
  area_name: string | null;
  suggested: string | null;
  confidence: number | null;
  method: string;
  why: string | null;
  source_words: string[] | null;
  queued_at: string;
}

/** The places waiting for a person to pick their kind, oldest first, and how many wait in all. */
export async function placeKindQueue(staff: Staff, limit = 200): Promise<{ items: PlaceKindQueueRow[]; total: number }> {
  const r = await db(staff).from("admin_place_kind_queue")
    .select("place_id, name, category, subcategory, area_name, suggested, confidence, method, why, source_words, queued_at", { count: "exact" })
    .order("queued_at").limit(limit);
  const items = rows<PlaceKindQueueRow>(r, "the categories queue");
  return { items, total: r.count ?? items.length };
}

/** A place's name, to say what was just saved. */
export async function placeName(staff: Staff, id: string): Promise<string | null> {
  const r = one(await db(staff).from("places").select("name").eq("id", id).maybeSingle(), "the place");
  return r ? String(r.name) : null;
}

/** Is this place still waiting for a person's choice? Someone else may have chosen while the list was open. */
export async function stillToSort(staff: Staff, placeId: unknown): Promise<boolean> {
  if (typeof placeId !== "string" || !/^[0-9a-f-]{36}$/i.test(placeId)) return true; // the contract says what is wrong
  const c = db(staff);
  if (one(await c.from("admin_place_kind_queue").select("place_id").eq("place_id", placeId).maybeSingle(), "the categories queue")) return true;
  // pxl6r: a place the reader's rule hid waits on its own page for a person to say what it is.
  return one(await c.from("place_rule_hides").select("place_id").eq("place_id", placeId).eq("state", "hidden").maybeSingle(), "the hiding rule") !== null;
}

/** Whether another member of staff gave this place its kind. Not so when you did, the job did, or it left the list another way. */
export async function sortedByOther(staff: Staff, placeId: string): Promise<boolean> {
  const k = one(await db(staff).from("place_kinds").select("method, decided_by").eq("place_id", placeId).maybeSingle(), "the place's kind");
  return k?.method === "person" && k.decided_by !== staff.userId;
}

/** How far sorting has got: places per state (pending, sorted, outside, review), kind and method. */
export async function placeKindCounts(staff: Staff): Promise<{ state: string; kind: string | null; method: string | null; places: number }[]> {
  const list = rows<{ state: string; kind: string | null; method: string | null; places: number | string }>(
    await db(staff).from("admin_place_kind_counts").select("state, kind, method, places").limit(200), "category counts");
  return list.map((r) => ({ ...r, places: Number(r.places) }));
}

// X10 Cost ----------------------------------------------------------------------------------------

export async function costOverview(staff: Staff) {
  const c = db(staff);
  const since = new Date(Date.now() - 14 * 86_400_000).toISOString().slice(0, 10);
  const [budgets, spend, stage, breaker] = await Promise.all([
    c.from("budget_days").select("day, service, spend_micro_usd, cap_micro_usd, breaker_state").gte("day", since).order("day", { ascending: false }).order("service")
      .then((r) => rows(r, "budgets")),
    c.from("admin_spend_daily").select("day, service, runs, cost_micro_usd, failed").gte("day", since).order("day", { ascending: false }).then((r) => rows(r, "spend")),
    c.from("app_config").select("value").eq("scope", "global").eq("key", "budget.stage").maybeSingle().then((r) => one<{ value: unknown }>(r, "budget stage")),
    c.from("app_config").select("value").eq("scope", "global").eq("key", "budget.breaker").maybeSingle().then((r) => one<{ value: unknown }>(r, "breaker rule")),
  ]);
  return { budgets, spend, stage: stage?.value ?? null, breaker: breaker?.value ?? null };
}

// X11 Sources -------------------------------------------------------------------------------------

export async function sourcesOverview(staff: Staff) {
  const c = db(staff);
  const [sources, stats, optouts, switches, cities, own] = await Promise.all([
    c.from("sources").select(COLUMNS.sources).order("risk_tier", { ascending: false }).order("name").then((r) => rows(r, "sources")),
    c.from("admin_source_stats").select(SOURCE_STATS_COLS).then((r) => rows(r, "source stats")),
    c.from("source_optouts").select("id, pattern, scope, since, request_id").order("since", { ascending: false }).limit(200).then((r) => rows(r, "opt-outs")),
    c.from("app_config").select("scope, key, value, updated_at").in("key", ["vendor_review_text", "vendor_sources", "own_review_text"]).order("key").order("scope")
      .then((r) => rows(r, "switches")),
    c.from("cities").select("id, slug, name, country").order("name").then((r) => rows(r, "cities")),
    ownSourcesOverview(staff),
  ]);
  const statBy = new Map(stats.map((s) => [s.source_id as string, s]));
  return { sources: sources.map((s) => ({ ...s, stats: statBy.get(s.id as string) ?? null }) as Row & { stats: Row | null }), optouts, switches, cities, own };
}

/** The founder's own data (ps209): each own source with its platform, latest decisions and the blocks in force. */
export async function ownSourcesOverview(staff: Staff) {
  const c = db(staff);
  const [sources, decisions, blocks] = await Promise.all([
    c.from("own_sources").select("source_id, platform, kinds, credit_label, onboarded, checks, corrections, updated_at").order("platform")
      .then((r) => rows(r, "own sources")),
    c.from("source_decisions").select("id, source_id, action, detail, decided_by, reason, decided_at").order("decided_at", { ascending: false }).limit(100)
      .then((r) => rows(r, "source decisions")),
    c.from("own_import_blocks").select("id, scope, platform, item_kind, place_id, event_id, takedown_request_id, created_at").order("created_at", { ascending: false }).limit(200)
      .then((r) => rows(r, "own import blocks")),
  ]);
  return { sources, decisions, blocks };
}

// Activity and staff ------------------------------------------------------------------------------

export const ACTIVITY_LIMIT = 200;

/** The newest rows. `action` matches any part of the name, `target` the start of the ID; `actors` empty finds nothing. */
export async function activity(staff: Staff, f: { action?: string; actors?: string[]; target?: string } = {}): Promise<Row[]> {
  if (f.actors && f.actors.length === 0) return [];
  // A typed % or \ is meant as itself; _ stays, as action names hold it.
  const typed = (v: string) => v.trim().replace(/[\\%]/g, "\\$&");
  let q = db(staff).from("audit_log").select("seq, actor, actor_role, action, target_table, target_id, detail, created_at").order("seq", { ascending: false }).limit(ACTIVITY_LIMIT);
  if (f.action) q = q.like("action", `%${typed(f.action)}%`);
  if (f.actors) q = q.in("actor", f.actors);
  if (f.target) q = q.like("target_id", `${typed(f.target)}%`);
  return rows(await q, "the activity log");
}

/** The venue (and its area) of each booking a log row is about. A booking staff cannot read is left out. */
export async function bookingVenues(staff: Staff, ids: string[]): Promise<Record<string, { venue: string; areaId: string | null }>> {
  if (ids.length === 0) return {};
  const c = db(staff);
  const list = rows(await c.from("bookings").select("id, place_id").in("id", ids), "the bookings in the log");
  const places = list.length ? rows(await c.from("places").select("id, name, area_id").in("id", [...new Set(list.map((b) => String(b.place_id)))]), "their venues") : [];
  const out: Record<string, { venue: string; areaId: string | null }> = {};
  for (const b of list) {
    const p = places.find((x) => x.id === b.place_id);
    if (p) out[String(b.id)] = { venue: String(p.name), areaId: (p.area_id as string | null) ?? null };
  }
  return out;
}

/** Area names by ID, for log rows that keep the ID only. */
export async function areaNames(staff: Staff): Promise<Record<string, string>> {
  const list = rows(await db(staff).from("areas").select("id, name").limit(500), "areas");
  return Object.fromEntries(list.map((a) => [String(a.id), String(a.name)]));
}

export async function staffList(staff: Staff): Promise<Row[]> {
  return rows(await db(staff).from("staff_roles").select("user_id, role, granted_by, created_at, users!staff_roles_user_id_fkey(first_name, status)")
    .order("created_at"), "staff");
}

/**
 * First names for staff IDs shown in lists (decided by, set by). Staff names only. The view gives ops and
 * the founder everyone who is or was staff; other roles get no rows, so they see their own name.
 */
export async function staffNames(staff: Staff): Promise<Record<string, string>> {
  const out: Record<string, string> = { [staff.userId]: staff.firstName };
  const r = await db(staff).from("admin_staff_names").select("user_id, first_name");
  for (const row of (r.data ?? []) as { user_id: string; first_name: string | null }[]) {
    if (row.first_name) out[row.user_id] = row.first_name;
  }
  return out;
}

