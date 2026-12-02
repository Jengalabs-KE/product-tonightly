/**
 * B44v: the venue page's routes (contract: packages/contracts/src/venues.ts).
 *
 * The rule on every route: the caller is on the venue's team (`venue_staff`) at a place whose claim
 * is verified (`private.venue_role`). Reads: owner, manager or host. Writes: owner or manager
 * (`private.venue_edit_role`). Anyone else, and anyone whose claim is still pending, gets 403.
 *
 * Every change runs in one transaction with the service key and the caller as the actor:
 * facts go to place_field_values from the `venue` source (it wins over every other source), the
 * winners are recomputed into `places` (so the public place page shows them at once), the freshness
 * date (`places.last_verified`) resets, and an audit_log row records who changed which fields.
 * Public reads are untouched: they read `places`, `place_photos` and `menus` as before.
 */
import { randomUUID } from "node:crypto";
import type { z } from "zod";
import {
  type Allergen,
  type DraftItem,
  DraftItem as DraftItemSchema,
  type ListingFieldName,
  type MenuItem,
  type PublishItem,
  type RequestKind,
  UPLOAD_RULES,
  VENUE_LIMITS,
  type VenueRoutes,
  type VenueStaffRole,
  WeekHours,
} from "../../../../../packages/contracts/src/venues";
import type { Deps } from "../../deps";
import { iso, isoReq, type Tx } from "../../lib/db";
import { ApiError, bad, conflict, forbidden, notFound, unavailable } from "../../lib/errors";
import type { ExtraHandlers } from "../whatsapp/mount";
import { type MenuReader, ReaderNotOnYet } from "./reader";
import type { VenueFileStore } from "./storage";

const DAY = 24 * 3600_000;

/** Listing field (API name) to places column. Tags are not a column (place_tags). */
const COLUMN: Record<Exclude<ListingFieldName, "tags">, string> = {
  hours: "hours",
  specialDays: "special_days",
  status: "status",
  reopensOn: "reopens_on",
  phone: "phone",
  whatsapp: "whatsapp",
  website: "website",
  instagram: "instagram",
  bookingMethod: "booking_method",
  priceBand: "price_band",
  pricePerHeadMinor: "price_per_head_minor",
  groupCapacity: "group_capacity",
  ageLimit: "age_limit",
  description: "description",
  parkingNote: "parking_note",
  securityNote: "security_note",
};
const FIELD_OF_COLUMN = Object.fromEntries(Object.entries(COLUMN).map(([f, c]) => [c, f])) as Record<string, ListingFieldName>;

const REQUEST_TYPE: Record<RequestKind, { type: string; scope: "venue" | "item" }> = {
  correct_details: { type: "correct", scope: "venue" },
  correct_menu: { type: "correct", scope: "item" },
  not_this_venue: { type: "correct", scope: "venue" },
  end_claim: { type: "other", scope: "venue" },
  remove_event: { type: "remove_content", scope: "item" },
  remove_photo: { type: "remove_content", scope: "item" },
  stop_reading: { type: "stop_reading", scope: "venue" },
  remove_listing: { type: "remove_listing", scope: "venue" },
  closed_for_good: { type: "other", scope: "venue" },
};

const AUDIT_ACTIONS = {
  "venue.listing": "listing",
  "venue.still_right": "still_right",
  "venue.photos_added": "photos_added",
  "venue.photo_removed": "photo_removed",
  "venue.menu": "menu",
} as const;

const EXT: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "application/pdf": "pdf" };

export interface VenueRuntime {
  files: VenueFileStore | null;
  reader: MenuReader;
  /** Readings still running (tests wait on them). */
  readings: Set<Promise<void>>;
}

type Out<T> = T extends { response: infer R } ? (R extends z.ZodType ? z.output<R> : never) : never;
type ListingOut = Out<VenueRoutes["getVenueListing"]>["listing"];
type PhotoOut = ListingOut["photos"][number];
type MenuOut = NonNullable<Out<VenueRoutes["getVenueMenu"]>["menu"]>;
type DraftOut = Out<VenueRoutes["getMenuExtraction"]>["draft"];
type RequestOut = Out<VenueRoutes["createVenueRequest"]>["request"];

// Access ------------------------------------------------------------------------------------------------

const LISTING_STATUSES = ["open", "closed_temporarily", "opening_soon", "closed_permanently", "unverified"] as const;
/** The only statuses a venue can set or confirm; the others are ours to change (Help request). */
const VENUE_SETTABLE_STATUS = ["open", "closed_temporarily"];

async function placeExists(tx: Tx, placeId: string): Promise<boolean> {
  const [p] = await tx<{ ok: boolean }[]>`select exists (select 1 from public.places where id = ${placeId} and listing_status <> 'removed') as ok`;
  return !!p?.ok;
}

/** The caller's role at a place with a verified claim; 403 for anyone else (404 for no such place). */
export async function requireTeam(tx: Tx, placeId: string, userId: string): Promise<VenueStaffRole> {
  const [r] = await tx<{ role: VenueStaffRole | null }[]>`select private.venue_role(${placeId}, ${userId}) as role`;
  if (r?.role) return r.role;
  if (!(await placeExists(tx, placeId))) throw notFound("We can't find that venue.");
  throw forbidden("This page is for the venue's team. Claim the venue first; edits open once the claim is verified.");
}

/** Owner or manager at a place with a verified claim. Hosts and everyone else get 403. */
export async function requireEditor(tx: Tx, placeId: string, userId: string): Promise<VenueStaffRole> {
  const role = await requireTeam(tx, placeId, userId);
  const [r] = await tx<{ role: VenueStaffRole | null }[]>`select private.venue_edit_role(${placeId}, ${userId}) as role`;
  if (!r?.role) throw forbidden("Hosts can see the venue page but not change it. Ask the owner or a manager.");
  return role;
}

async function audit(tx: Tx, action: keyof typeof AUDIT_ACTIONS, placeId: string, detail: Record<string, unknown>): Promise<void> {
  await tx`select private.log(${action}, 'places', ${placeId}, ${tx.json(detail as never)})`;
}

async function touchFreshness(tx: Tx, placeId: string): Promise<void> {
  await tx`update public.places set last_verified = now() where id = ${placeId}`;
}

/** Today's date where the venue is (its city's time zone; Nairobi if it has none). */
async function venueToday(tx: Tx, placeId: string): Promise<string> {
  const [r] = await tx<{ d: string }[]>`
    select to_char((now() at time zone coalesce(c.time_zone, 'Africa/Nairobi'))::date, 'YYYY-MM-DD') as d
      from public.places p left join public.cities c on c.id = p.city_id where p.id = ${placeId}`;
  return r?.d ?? new Date().toISOString().slice(0, 10);
}

// The listing ------------------------------------------------------------------------------------------------

const EMPTY_WEEK = { "0": [], "1": [], "2": [], "3": [], "4": [], "5": [], "6": [] };

function asWeek(v: unknown): z.output<typeof WeekHours> | null {
  if (!v || typeof v !== "object" || Array.isArray(v)) return null;
  const full = { ...EMPTY_WEEK, ...(v as Record<string, unknown>) };
  const parsed = WeekHours.safeParse(Object.fromEntries(Object.keys(EMPTY_WEEK).map((k) => [k, (full as Record<string, unknown>)[k]])));
  return parsed.success ? parsed.data : null;
}

interface PlaceRow {
  id: string;
  name: string;
  category: string;
  subcategory: string | null;
  address: string | null;
  areaName: string | null;
  currency: string | null;
  hours: unknown;
  specialDays: unknown;
  status: string;
  reopensOn: string | null;
  phone: string | null;
  whatsapp: string | null;
  website: string | null;
  instagram: string | null;
  bookingMethod: string | null;
  priceBand: number | null;
  pricePerHeadMinor: number | null;
  groupCapacity: number | null;
  ageLimit: number | null;
  description: string | null;
  parkingNote: string | null;
  securityNote: string | null;
  lastVerified: Date | null;
}

async function loadPlace(tx: Tx, placeId: string): Promise<PlaceRow> {
  const [p] = await tx<PlaceRow[]>`
    select p.id, p.name, p.category, p.subcategory, p.address, a.name as area_name, p.currency, p.hours, p.special_days,
           p.status, to_char(p.reopens_on, 'YYYY-MM-DD') as reopens_on, p.phone, p.whatsapp, p.website, p.instagram,
           p.booking_method, p.price_band, p.price_per_head_minor, p.group_capacity, p.age_limit, p.description,
           p.parking_note, p.security_note, p.last_verified
      from public.places p left join public.areas a on a.id = p.area_id
     where p.id = ${placeId}`;
  if (!p) throw notFound("We can't find that venue.");
  return p;
}

async function venueTags(tx: Tx, placeId: string): Promise<{ slugs: string[]; at: Date | null }> {
  const rows = await tx<{ slug: string; updatedAt: Date }[]>`
    select t.slug, pt.updated_at from public.place_tags pt join public.tags t on t.id = pt.tag_id
     where pt.place_id = ${placeId} and pt.origin = 'venue' order by t.slug`;
  const at = rows.reduce<Date | null>((m, r) => (!m || r.updatedAt > m ? r.updatedAt : m), null);
  return { slugs: rows.map((r) => r.slug), at };
}

async function photosOf(tx: Tx, placeId: string, files: VenueFileStore | null): Promise<PhotoOut[]> {
  const rows = await tx<{ id: string; storagePath: string | null; outsideUrl: string | null; origin: PhotoOut["origin"]; credit: string | null; createdAt: Date }[]>`
    select id, storage_path, outside_url, origin, credit, created_at from public.place_photos
     where place_id = ${placeId} order by (origin = 'venue') desc, created_at limit 60`;
  const out: PhotoOut[] = [];
  for (const r of rows) {
    const url = r.outsideUrl ?? (r.storagePath && files ? files.publicUrl(UPLOAD_RULES.photo.bucket, r.storagePath) : null);
    if (url) out.push({ id: r.id, url, origin: r.origin, credit: r.credit, createdAt: isoReq(r.createdAt) });
  }
  return out;
}

async function buildListing(tx: Tx, placeId: string, role: VenueStaffRole, files: VenueFileStore | null): Promise<ListingOut> {
  const p = await loadPlace(tx, placeId);
  const tags = await venueTags(tx, placeId);
  const srcRows = await tx<{ field: string; licenceClass: ListingOut["sources"][ListingFieldName] extends infer S ? (S extends { kind: infer K } ? K : never) : never; name: string; fetchedAt: Date }[]>`
    select v.field, v.licence_class, s.name, v.fetched_at from public.place_field_values v join public.sources s on s.id = v.source_id
     where v.place_id = ${placeId} and v.is_current`;
  const sources: ListingOut["sources"] = {};
  for (const s of srcRows) {
    const f = FIELD_OF_COLUMN[s.field];
    if (f) sources[f] = { kind: s.licenceClass, label: s.licenceClass === "venue" ? "You" : s.name, at: isoReq(s.fetchedAt) };
  }
  if (tags.slugs.length) sources.tags = { kind: "venue", label: "You", at: iso(tags.at) };
  const tagOptions = await tx<{ slug: string; label: string; group: string }[]>`
    select slug, label, tag_group as group from public.tags where status = 'shared' order by tag_group, label`;
  const [menu] = await tx<{ items: number; confirmed: number; updatedAt: Date | null }[]>`
    select count(i.id)::int as items, count(i.id) filter (where i.allergens_confirmed)::int as confirmed, m.updated_at
      from (select id, updated_at from public.menus where place_id = ${placeId} order by fetched_at desc limit 1) m
      left join public.menu_items i on i.menu_id = m.id group by m.updated_at`;

  const now = Date.now();
  // When the fact was last set or checked: its winning value's date.
  const checkedAt = (f: ListingFieldName) => {
    const at = sources[f]?.at;
    return at ? Date.parse(at) : null;
  };
  const stale: ListingFieldName[] = [];
  const hours = asWeek(p.hours);
  const hoursAt = checkedAt("hours");
  if (hours && (!hoursAt || now - hoursAt > 30 * DAY)) stale.push("hours");
  const statusAt = checkedAt("status");
  if (!statusAt || now - statusAt > 60 * DAY) stale.push("status");

  const special = Array.isArray(p.specialDays) ? (p.specialDays as ListingOut["fields"]["specialDays"]) : [];
  return {
    placeId: p.id,
    name: p.name,
    category: p.category,
    subcategory: p.subcategory,
    address: p.address,
    areaName: p.areaName,
    currency: p.currency ?? "KES",
    role,
    fields: {
      hours,
      specialDays: special,
      status: LISTING_STATUSES.find((x) => x === p.status) ?? "unverified",
      reopensOn: p.status === "closed_temporarily" ? p.reopensOn : null,
      phone: p.phone,
      whatsapp: p.whatsapp,
      website: p.website,
      instagram: p.instagram,
      bookingMethod: (["whatsapp", "call", "walk_in", "partner", "tickets"] as const).find((m) => m === p.bookingMethod) ?? null,
      priceBand: p.priceBand,
      pricePerHeadMinor: p.pricePerHeadMinor,
      groupCapacity: p.groupCapacity,
      ageLimit: p.ageLimit,
      description: p.description,
      tags: tags.slugs,
      parkingNote: p.parkingNote,
      securityNote: p.securityNote,
    },
    sources,
    photos: await photosOf(tx, placeId, files),
    tagOptions,
    lastVerified: iso(p.lastVerified),
    stale,
    menu: { items: menu?.items ?? 0, confirmed: menu?.confirmed ?? 0, updatedAt: iso(menu?.updatedAt ?? null) },
  };
}

/** Writes venue values for columns, then recomputes the winners into places. */
async function writeVenueValues(tx: Tx, placeId: string, values: Record<string, unknown>): Promise<void> {
  const cols = Object.keys(values);
  if (!cols.length) return;
  for (const col of cols) {
    const v = values[col];
    await tx`insert into public.place_field_values (place_id, field, value, source_id, licence_class, confidence)
             select ${placeId}, ${col}, ${v === undefined || v === null ? tx`'null'::jsonb` : tx`${tx.json(v as never)}::jsonb`}, s.id, 'venue', 1
               from public.sources s where s.key = 'venue'`;
  }
  await tx`select private.recompute_place_fields(${placeId}, ${cols}::text[], false)`;
}

async function setVenueTags(tx: Tx, placeId: string, slugs: string[]): Promise<void> {
  const want = [...new Set(slugs)];
  const known = await tx<{ id: string; slug: string }[]>`select id, slug from public.tags where status = 'shared' and slug = any (${want}::text[])`;
  if (known.length !== want.length) throw bad("One of those tags is not on our list.");
  await tx`delete from public.place_tags where place_id = ${placeId} and origin = 'venue' and tag_id <> all (${known.map((k) => k.id)}::uuid[])`;
  for (const k of known) {
    await tx`insert into public.place_tags (place_id, tag_id, origin, weight) values (${placeId}, ${k.id}, 'venue', 1)
             on conflict (place_id, tag_id) do update set origin = 'venue', updated_at = now()`;
  }
}

function checkSpecialDays(days: { date: string; ranges: string[] }[], today: string): void {
  const seen = new Set<string>();
  for (const d of days) {
    if (d.date < today) throw bad(`${d.date} has passed. Remove it.`);
    if (seen.has(d.date)) throw bad(`${d.date} is there twice.`);
    seen.add(d.date);
  }
}

// Menus ---------------------------------------------------------------------------------------------------------

const nameKey = (s: string) => s.trim().toLowerCase().slice(0, 120);
const uniq = <T>(xs: T[]) => [...new Set(xs)];

interface ItemRow {
  id: string;
  name: string;
  section: string | null;
  priceMinor: number | null;
  dietLabels: string[];
  allergens: string[];
  mayContain: string[];
  mayContainFromMenu: string[];
  allergensConfirmed: boolean;
}

async function currentMenu(tx: Tx, placeId: string): Promise<MenuOut | null> {
  const [m] = await tx<{ id: string; source: MenuOut["source"]; updatedAt: Date; confirmedByVenueAt: Date | null }[]>`
    select id, source, updated_at, confirmed_by_venue_at from public.menus where place_id = ${placeId} order by fetched_at desc limit 1`;
  if (!m) return null;
  const items = await tx<ItemRow[]>`
    select id, name, section, price_minor, diet_labels, allergens, may_contain, may_contain_from_menu, allergens_confirmed
      from public.menu_items where menu_id = ${m.id} order by created_at, name`;
  return {
    id: m.id,
    source: m.source,
    updatedAt: isoReq(m.updatedAt),
    confirmedAt: iso(m.confirmedByVenueAt),
    items: items.map((i) => ({ ...i, priceMinor: i.priceMinor === null ? null : Number(i.priceMinor) })) as MenuItem[],
  };
}

interface ReadingRow {
  id: string;
  status: "reading" | "ready" | "failed";
  readFrom: DraftOut["readFrom"];
  items: DraftItem[];
  failure: string | null;
  createdAt: Date;
}

const draftOut = (r: ReadingRow): DraftOut => ({
  id: r.id,
  status: r.status,
  readFrom: r.readFrom,
  items: r.status === "ready" ? r.items : [],
  failure: r.failure,
  createdAt: isoReq(r.createdAt),
});

async function readingOf(tx: Tx, placeId: string, id?: string): Promise<ReadingRow | null> {
  const [r] = id
    ? await tx<ReadingRow[]>`select id, status, read_from, items, failure, created_at from public.venue_menu_readings where place_id = ${placeId} and id = ${id}`
    : await tx<ReadingRow[]>`select id, status, read_from, items, failure, created_at from public.venue_menu_readings where place_id = ${placeId}`;
  return r ?? null;
}

/** The page's own dish rules, applied again here (never trusting the page). */
function checkDish(i: PublishItem): void {
  const name = i.name.trim();
  const contains = (xs: Allergen[]) => i.allergens.filter((a) => xs.includes(a));
  if (i.dietLabels.includes("vegan") && contains(["dairy", "egg", "fish", "shellfish"]).length)
    throw bad(`${name}: marked vegan but contains ${contains(["dairy", "egg", "fish", "shellfish"]).join(", ")}.`);
  if (i.dietLabels.includes("vegetarian") && contains(["fish", "shellfish"]).length) throw bad(`${name}: marked vegetarian but contains fish or shellfish.`);
  if (!i.allergensConfirmed && (i.allergens.length || i.dietLabels.length))
    throw bad(`${name}: tick "Checked" to confirm what you marked, or clear it.`);
}

// Uploads -----------------------------------------------------------------------------------------------------

async function startUpload(
  deps: Deps,
  rt: VenueRuntime,
  b: { purpose: "photo" | "menu" | "claim_document"; contentType: string; bytes: number },
  placeId: string | null,
  userId: string,
) {
  if ((placeId === null) !== (b.purpose === "claim_document")) throw bad("Unknown upload.");
  const rule = UPLOAD_RULES[b.purpose];
  if (!(rule.types as readonly string[]).includes(b.contentType)) throw bad(b.purpose === "photo" ? "Use a JPG, PNG or WebP photo." : "Use a PDF, JPG or PNG.");
  if (b.bytes > rule.maxBytes) throw bad(`That file is over ${Math.round(rule.maxBytes / 1024 / 1024)} MB. Use a smaller one.`);
  if (!rt.files) throw unavailable("Uploads open soon. Try again later.");
  const path = placeId ? `${placeId}/${randomUUID()}.${EXT[b.contentType]}` : `${userId}/${randomUUID()}.${EXT[b.contentType]}`;
  const expiresAt = new Date(Date.now() + VENUE_LIMITS.uploadMinutes * 60_000);
  await deps.db.service(userId, async (tx) => {
    const [n] = await tx<{ n: number }[]>`select count(*)::int as n from public.venue_uploads where user_id = ${userId} and created_at > now() - interval '1 hour'`;
    if ((n?.n ?? 0) >= 60) throw new ApiError(429, "rate_limited", "Too many uploads this hour. Wait a little and try again.", 600);
    await tx`insert into public.venue_uploads (user_id, place_id, purpose, bucket, path, content_type, max_bytes, expires_at)
             values (${userId}, ${placeId}, ${b.purpose}, ${rule.bucket}, ${path}, ${b.contentType}, ${b.bytes}, ${expiresAt})`;
  });
  const signed = await rt.files.signUpload(rule.bucket, path);
  return { uploadUrl: signed.url, method: "PUT" as const, headers: { "content-type": b.contentType, ...signed.headers }, path, expiresAt: expiresAt.toISOString() };
}

/** Each path must be this caller's own finished upload for this venue and purpose, unused. */
async function ownUploads(tx: Tx, rt: VenueRuntime, paths: string[], placeId: string, userId: string, purpose: "photo" | "menu", message: string) {
  if (!rt.files) throw unavailable("Uploads open soon. Try again later.");
  const rows = await tx<{ path: string; bucket: string; contentType: string; maxBytes: number }[]>`
    select path, bucket, content_type, max_bytes from public.venue_uploads
     where path = any (${paths}::text[]) and user_id = ${userId} and place_id = ${placeId} and purpose = ${purpose}
       and used_at is null and created_at > now() - interval '1 day'
     for update`;
  if (rows.length !== new Set(paths).size) throw bad(message);
  for (const r of rows) {
    const info = await rt.files.info(r.bucket, r.path);
    if (!info || info.contentType !== r.contentType || info.bytes <= 0 || info.bytes > r.maxBytes) throw bad(message);
  }
  return rows;
}

// Handlers ---------------------------------------------------------------------------------------------------------

export function venueHandlers(rt: VenueRuntime): ExtraHandlers<VenueRoutes> {
  return {
    async listMyVenues({ deps, user }) {
      const rows = await deps.db.service(user.userId, (tx) => tx<{ placeId: string; name: string; areaName: string | null; category: string; role: VenueStaffRole }[]>`
        select p.id as place_id, p.name, a.name as area_name, p.category, s.role
          from public.venue_staff s join public.places p on p.id = s.place_id left join public.areas a on a.id = p.area_id
         where s.user_id = ${user.userId} and p.listing_status <> 'removed'
           and exists (select 1 from public.venue_claims c where c.place_id = s.place_id and c.status = 'verified')
         order by p.name`);
      return { venues: rows };
    },

    async startClaimUpload({ deps, user, body }) {
      return startUpload(deps, rt, body, null, user.userId);
    },

    async getVenueListing({ deps, user, params }) {
      return deps.db.service(user.userId, async (tx) => {
        const role = await requireTeam(tx, params.placeId, user.userId);
        return { listing: await buildListing(tx, params.placeId, role, rt.files) };
      });
    },

    async updateVenueListing({ deps, user, params, body }) {
      return deps.db.service(user.userId, async (tx) => {
        const role = await requireEditor(tx, params.placeId, user.userId);
        const today = await venueToday(tx, params.placeId);
        const values: Record<string, unknown> = {};
        const changed: ListingFieldName[] = [];
        for (const [k, v] of Object.entries(body) as [ListingFieldName, unknown][]) {
          if (v === undefined) continue;
          changed.push(k);
          if (k === "tags") continue;
          let value: unknown = v;
          if (k === "hours" && v) value = { ...EMPTY_WEEK, ...(v as object) };
          if (k === "specialDays") {
            const days = v as { date: string; ranges: string[]; note: string | null }[];
            checkSpecialDays(days, today);
            value = [...days].sort((a, b) => a.date.localeCompare(b.date));
          }
          if (k === "reopensOn" && typeof v === "string" && v < today) throw bad("That day has passed.");
          if (k === "instagram" && typeof v === "string") value = v.replace(/^@/, "").toLowerCase();
          if (typeof value === "string") value = value.trim();
          values[COLUMN[k]] = value;
        }
        if (body.status !== undefined) {
          const [cur] = await tx<{ status: string }[]>`select status from public.places where id = ${params.placeId}`;
          if (cur && !VENUE_SETTABLE_STATUS.includes(cur.status) && cur.status !== body.status)
            throw bad("This place is shown as " + cur.status.replace(/_/g, " ") + ". Send us a request (Help) to change that.");
        }
        // Opening again clears the reopening day; a temporary closure is recorded as a venue change.
        if (body.status === "open") values.reopens_on = null;
        await writeVenueValues(tx, params.placeId, values);
        if (body.tags !== undefined) await setVenueTags(tx, params.placeId, body.tags);
        if (body.status === "closed_temporarily") {
          await tx`insert into public.venue_changes (place_id, city_id, type, effective_date, source_id, evidence, confidence)
                   select p.id, p.city_id, 'closure_temporary', ${today}::date, s.id,
                          ${tx.json({ reopensOn: body.reopensOn ?? null, by: "venue_page" })}, 1
                     from public.places p, public.sources s where p.id = ${params.placeId} and s.key = 'venue'`;
        }
        await touchFreshness(tx, params.placeId);
        await audit(tx, "venue.listing", params.placeId, { fields: changed, role });
        return { listing: await buildListing(tx, params.placeId, role, rt.files) };
      });
    },

    async confirmVenueListing({ deps, user, params, body }) {
      return deps.db.service(user.userId, async (tx) => {
        const role = await requireEditor(tx, params.placeId, user.userId);
        const listing = await buildListing(tx, params.placeId, role, rt.files);
        const fields = uniq(body.fields);
        const values: Record<string, unknown> = {};
        for (const f of fields) {
          const v = listing.fields[f];
          if (f === "status" && !VENUE_SETTABLE_STATUS.includes(v as string))
            throw bad("This place is shown as " + String(v).replace(/_/g, " ") + ". Send us a request (Help) to change that.");
          if (v === null || (Array.isArray(v) && v.length === 0)) throw bad("Add the detail first, then confirm it.");
          if (f === "tags") {
            await tx`update public.place_tags set updated_at = now() where place_id = ${params.placeId} and origin = 'venue'`;
            continue;
          }
          values[COLUMN[f]] = v;
        }
        await writeVenueValues(tx, params.placeId, values);
        await touchFreshness(tx, params.placeId);
        await audit(tx, "venue.still_right", params.placeId, { fields, role });
        return { listing: await buildListing(tx, params.placeId, role, rt.files) };
      });
    },

    async startVenueUpload({ deps, user, params, body }) {
      await deps.db.service(user.userId, (tx) => requireEditor(tx, params.placeId, user.userId));
      if (body.purpose === "claim_document") throw bad("Unknown upload.");
      return startUpload(deps, rt, body, params.placeId, user.userId);
    },

    async addVenuePhotos({ deps, user, params, body }) {
      return deps.db.service(user.userId, async (tx) => {
        const role = await requireEditor(tx, params.placeId, user.userId);
        const paths = uniq(body.paths);
        const ups = await ownUploads(tx, rt, paths, params.placeId, user.userId, "photo", "That photo didn't finish uploading. Try again.");
        const [n] = await tx<{ n: number }[]>`select count(*)::int as n from public.place_photos where place_id = ${params.placeId} and origin = 'venue'`;
        if ((n?.n ?? 0) + ups.length > VENUE_LIMITS.photosPerVenue) throw conflict("conflict", "A venue can have 30 photos. Remove some first.");
        for (const u of ups) {
          await tx`insert into public.place_photos (place_id, storage_path, origin, uploaded_by, source_id)
                   select ${params.placeId}, ${u.path}, 'venue', ${user.userId}, s.id from public.sources s where s.key = 'venue'`;
        }
        await tx`update public.venue_uploads set used_at = now(), updated_at = now() where path = any (${paths}::text[])`;
        await touchFreshness(tx, params.placeId);
        await audit(tx, "venue.photos_added", params.placeId, { fields: ["photos"], count: ups.length, role });
        return { photos: await photosOf(tx, params.placeId, rt.files) };
      });
    },

    async deleteVenuePhoto({ deps, user, params }) {
      return deps.db.service(user.userId, async (tx) => {
        const role = await requireEditor(tx, params.placeId, user.userId);
        const gone = await tx`delete from public.place_photos where id = ${params.photoId} and place_id = ${params.placeId} and origin = 'venue' returning id`;
        if (!gone.length) throw notFound("That photo is not one of yours. Ask us to remove it (Help).");
        await touchFreshness(tx, params.placeId);
        await audit(tx, "venue.photo_removed", params.placeId, { fields: ["photos"], photoId: params.photoId, role });
        return { photos: await photosOf(tx, params.placeId, rt.files) };
      });
    },

    async getVenueMenu({ deps, user, params }) {
      return deps.db.service(user.userId, async (tx) => {
        await requireTeam(tx, params.placeId, user.userId);
        const reading = await readingOf(tx, params.placeId);
        return { menu: await currentMenu(tx, params.placeId), draft: reading ? draftOut(reading) : null };
      });
    },

    async startMenuExtraction({ deps, user, params, body }) {
      const started = await deps.db.service(user.userId, async (tx) => {
        await requireEditor(tx, params.placeId, user.userId);
        const [place] = await tx<{ category: string }[]>`select category from public.places where id = ${params.placeId}`;
        let files: { bucket: string; path: string; contentType: string }[] = [];
        if (body.paths) {
          const ups = await ownUploads(tx, rt, uniq(body.paths), params.placeId, user.userId, "menu", "A page didn't finish uploading. Try again.");
          files = ups.map((u) => ({ bucket: u.bucket, path: u.path, contentType: u.contentType }));
          await tx`update public.venue_uploads set used_at = now(), updated_at = now() where path = any (${files.map((f) => f.path)}::text[])`;
        }
        const readFrom = body.link ? { kind: "link" as const, url: body.link } : { kind: "upload" as const, files: files.length };
        // One reading at a time: a new one replaces the last.
        await tx`delete from public.venue_menu_readings where place_id = ${params.placeId}`;
        const [row] = await tx<ReadingRow[]>`
          insert into public.venue_menu_readings (place_id, user_id, read_from) values (${params.placeId}, ${user.userId}, ${tx.json(readFrom)})
          returning id, status, read_from, items, failure, created_at`;
        return { row: row!, files, category: place?.category ?? "food" };
      });
      const input = body.link ? { kind: "link" as const, url: body.link } : { kind: "upload" as const, files: started.files };
      const run = runReading(deps, rt, params.placeId, started.row.id, input, started.category);
      rt.readings.add(run);
      void run.finally(() => rt.readings.delete(run));
      return { draft: draftOut(started.row) };
    },

    async getMenuExtraction({ deps, user, params }) {
      return deps.db.service(user.userId, async (tx) => {
        await requireTeam(tx, params.placeId, user.userId);
        const r = await readingOf(tx, params.placeId, params.draftId);
        if (!r) throw notFound("That reading has gone. Start again.");
        return { draft: draftOut(r) };
      });
    },

    async discardMenuExtraction({ deps, user, params }) {
      await deps.db.service(user.userId, async (tx) => {
        await requireEditor(tx, params.placeId, user.userId);
        await tx`delete from public.venue_menu_readings where place_id = ${params.placeId} and id = ${params.draftId}`;
      });
      return { ok: true as const };
    },

    async publishVenueMenu({ deps, user, params, body }) {
      return deps.db.service(user.userId, async (tx) => {
        const role = await requireEditor(tx, params.placeId, user.userId);
        const reading = await readingOf(tx, params.placeId);
        if (body.fromDraftId) {
          if (!reading || reading.id !== body.fromDraftId) throw conflict("conflict", "That reading has gone. Start again.");
          if (reading.status === "reading") throw conflict("conflict", "We're still reading that menu. Save once it's ready.");
        }
        const ids = body.items.map((i) => i.id).filter(Boolean);
        if (new Set(ids).size !== ids.length) throw bad("Two dishes have the same id. Reload and try again.");
        for (const i of body.items) checkDish(i);

        // G4: a risk read from the menu is never dropped. A dish's locked risks are the union of
        // what the saved menu held for it (by id), the locks kept by name, and the ready reading.
        const old = await currentMenu(tx, params.placeId);
        const byId = new Map((old?.items ?? []).map((i) => [i.id, i]));
        const byName = new Map<string, Allergen[]>();
        const addName = (n: string, a: readonly string[]) => byName.set(nameKey(n), uniq([...(byName.get(nameKey(n)) ?? []), ...(a as Allergen[])]));
        const locks = await tx<{ nameKey: string; risks: string[] }[]>`select name_key, risks from public.venue_menu_locks where place_id = ${params.placeId}`;
        for (const l of locks) addName(l.nameKey, l.risks);
        for (const i of old?.items ?? []) addName(i.name, i.mayContainFromMenu);
        if (reading?.status === "ready") for (const i of reading.items) addName(i.name, i.mayContain);

        const out: (MenuItem & { isNew: boolean })[] = [];
        for (const i of body.items) {
          const prev = i.id ? byId.get(i.id) : undefined;
          const must = uniq([...(prev?.mayContainFromMenu ?? []), ...(byName.get(nameKey(i.name)) ?? [])]);
          const missing = must.filter((a) => !i.mayContain.includes(a) && !i.allergens.includes(a));
          if (missing.length) throw bad(`${i.name.trim()}: your menu says it may contain ${missing.join(", ")}. That can't be removed here.`);
          out.push({
            id: prev ? prev.id : randomUUID(),
            isNew: !prev,
            name: i.name.trim(),
            section: i.section?.trim() || null,
            priceMinor: i.priceMinor,
            dietLabels: i.allergensConfirmed ? uniq(i.dietLabels) : [],
            allergens: i.allergensConfirmed ? uniq(i.allergens) : [],
            mayContain: uniq([...i.mayContain, ...must.filter((a) => !i.allergens.includes(a))]),
            mayContainFromMenu: must,
            allergensConfirmed: i.allergensConfirmed,
          });
        }
        const allChecked = out.length > 0 && out.every((i) => i.allergensConfirmed);
        const [place] = await tx<{ currency: string | null }[]>`select currency from public.places where id = ${params.placeId}`;
        let menuId = old?.id;
        if (menuId) {
          await tx`update public.menus set source = 'venue_upload', fetched_at = now(), confirmed_by_venue_at = ${allChecked ? new Date() : null}, updated_at = now() where id = ${menuId}`;
          await tx`delete from public.menu_items where menu_id = ${menuId}`;
        } else {
          const [m] = await tx<{ id: string }[]>`insert into public.menus (place_id, source, confirmed_by_venue_at) values (${params.placeId}, 'venue_upload', ${allChecked ? new Date() : null}) returning id`;
          menuId = m!.id;
        }
        for (const i of out) {
          await tx`insert into public.menu_items (id, menu_id, name, section, price_minor, currency, diet_labels, allergens, may_contain, may_contain_from_menu, allergens_confirmed)
                   values (${i.id}, ${menuId}, ${i.name}, ${i.section}, ${i.priceMinor}, ${place?.currency ?? null}, ${i.dietLabels}::text[], ${i.allergens}::text[],
                           ${i.mayContain}::text[], ${i.mayContainFromMenu}::text[], ${i.allergensConfirmed})`;
          addName(i.name, i.mayContainFromMenu);
        }
        // Locks outlive the dish: a dish removed and added again under the same name keeps them.
        for (const [k, risks] of byName) {
          if (!risks.length) continue;
          await tx`insert into public.venue_menu_locks (place_id, name_key, risks) values (${params.placeId}, ${k}, ${risks}::text[])
                   on conflict (place_id, name_key) do update set risks = excluded.risks, updated_at = now()`;
        }
        if (reading && reading.status !== "reading") await tx`delete from public.venue_menu_readings where id = ${reading.id}`;
        await touchFreshness(tx, params.placeId);
        await audit(tx, "venue.menu", params.placeId, { fields: ["menu"], dishes: out.length, checked: out.filter((i) => i.allergensConfirmed).length, role });
        return { menu: await currentMenu(tx, params.placeId), draft: null };
      });
    },

    async listVenueBookings({ deps, user, params, query }) {
      return deps.db.service(user.userId, async (tx) => {
        await requireTeam(tx, params.placeId, user.userId);
        const upcoming = query.when === "upcoming";
        // Never notes, phone numbers or account ids: time, first name, party size, route and state.
        const rows = await tx<{ id: string; code: string; state: string; slot: Date; partySize: number; tableName: string | null; route: string; createdAt: Date }[]>`
          with b as (
            select id, code, state, coalesce(confirmed_slot, requested_slot) as slot, party_size, table_name, route, created_at
              from public.bookings where place_id = ${params.placeId}
               and route in ('whatsapp', 'human', 'partner')
               and state not in ('draft', 'approved', 'sending', 'send_failed', 'venue_opted_out'))
          select * from b
           where ${upcoming ? tx`slot >= now() - interval '3 hours'` : tx`slot < now() - interval '3 hours' and slot >= now() - interval '90 days'`}
             and ${query.before
               ? upcoming
                 ? tx`(slot, id) > (select slot, id from b where id = ${query.before})`
                 : tx`(slot, id) < (select slot, id from b where id = ${query.before})`
               : tx`true`}
           order by ${upcoming ? tx`slot asc, id asc` : tx`slot desc, id desc`}
           limit 51`;
        const page = rows.slice(0, 50);
        return {
          bookings: page.map((b) => ({
            id: b.id, code: b.code, state: b.state as never, slot: isoReq(b.slot), partySize: b.partySize,
            tableName: b.tableName, route: b.route as never, requestedAt: isoReq(b.createdAt),
          })),
          nextBefore: rows.length > 50 ? page.at(-1)!.id : null,
        };
      });
    },

    async createVenueRequest({ deps, user, params, body }) {
      return deps.db.service(user.userId, async (tx) => {
        await requireEditor(tx, params.placeId, user.userId);
        const [open] = await tx<{ n: number }[]>`
          select count(*)::int as n from public.takedown_requests
           where place_id = ${params.placeId} and channel = 'venue_page' and state = 'received' and received_at > now() - interval '1 day'`;
        if ((open?.n ?? 0) >= VENUE_LIMITS.openRequestsPerDay)
          throw new ApiError(429, "rate_limited", "You have 5 requests open from today. We'll answer those first.", 3600);
        const map = REQUEST_TYPE[body.kind];
        const [row] = await tx<RequestRow[]>`
          insert into public.takedown_requests (channel, requester_verified, scope, targets, subject, link, request_type, relation,
                                                details, place_id, requested_by, venue_kind, due_at)
          values ('venue_page', true, ${map.scope}, ${tx.json(body.link ? [body.link] : [])}, ${`Venue page: ${body.kind.replace(/_/g, " ")}`},
                  ${body.link ?? null}, ${map.type}, 'venue', ${body.detail}, ${params.placeId}, ${user.userId}, ${body.kind}, now() + interval '24 hours')
          returning id, venue_kind, details, state, received_at, due_at, decision_reason`;
        return { request: requestOut(row!) };
      });
    },

    async listVenueRequests({ deps, user, params }) {
      return deps.db.service(user.userId, async (tx) => {
        await requireTeam(tx, params.placeId, user.userId);
        const rows = await tx<RequestRow[]>`
          select id, venue_kind, details, state, received_at, due_at, decision_reason from public.takedown_requests
           where place_id = ${params.placeId} and channel = 'venue_page' order by received_at desc limit 100`;
        return { requests: rows.map(requestOut) };
      });
    },

    async listVenueChanges({ deps, user, params }) {
      return deps.db.service(user.userId, async (tx) => {
        await requireTeam(tx, params.placeId, user.userId);
        const rows = await tx<{ action: keyof typeof AUDIT_ACTIONS; detail: { fields?: string[] }; createdAt: Date; firstName: string | null }[]>`
          select l.action, l.detail, l.created_at, u.first_name from public.audit_log l left join public.users u on u.id = l.actor
           where l.target_table = 'places' and l.target_id = ${params.placeId} and l.action like 'venue.%'
           order by l.seq desc limit 100`;
        return {
          changes: rows
            .filter((r) => r.action in AUDIT_ACTIONS)
            .map((r) => ({ at: isoReq(r.createdAt), by: r.firstName, action: AUDIT_ACTIONS[r.action], fields: (r.detail.fields ?? []).map(String) })),
        };
      });
    },
  };
}

interface RequestRow {
  id: string;
  venueKind: RequestKind;
  details: string;
  state: RequestOut["state"];
  receivedAt: Date;
  dueAt: Date;
  decisionReason: string | null;
}
const requestOut = (r: RequestRow): RequestOut => ({
  id: r.id,
  kind: r.venueKind,
  detail: r.details,
  state: r.state,
  receivedAt: isoReq(r.receivedAt),
  dueAt: isoReq(r.dueAt),
  decisionReason: r.decisionReason,
});

/** Runs one menu reading and stores the result (or the failure) on its row. */
async function runReading(
  deps: Deps,
  rt: VenueRuntime,
  placeId: string,
  readingId: string,
  input: Parameters<MenuReader["read"]>[0],
  category: string,
): Promise<void> {
  let items: DraftItem[] = [];
  let failure: string | null = null;
  try {
    const raw = await rt.reader.read(input, { placeId, category });
    // Only the fixed shape is kept; a reader can add risks but never allergens (there is no field for them).
    items = raw.slice(0, VENUE_LIMITS.dishes).flatMap((d, n) => {
      const p = DraftItemSchema.safeParse({ ...d, key: d.key || String(n) });
      return p.success ? [p.data] : [];
    });
  } catch (e) {
    failure = e instanceof ReaderNotOnYet
      ? "Menu reading isn't switched on yet. Type your dishes in below."
      : "We couldn't read that menu. Try clearer photos, or type your dishes in.";
    if (!(e instanceof ReaderNotOnYet)) deps.log.warn("menu reading failed", { placeId, readingId });
  }
  try {
    await deps.db.service(null, (tx) => tx`
      update public.venue_menu_readings set status = ${failure ? "failed" : "ready"}, items = ${tx.json(items as never)}, failure = ${failure}, updated_at = now()
       where id = ${readingId} and status = 'reading'`);
  } catch {
    deps.log.error("menu reading not stored", { placeId, readingId });
  }
}
