/**
 * LOCAL MOCK of the venue routes B09 has not built (routes.ts, `pending`). Server only, and only
 * when VENUE_MOCK=1 in a local or test environment (gate.ts). Each handler follows the rule the
 * README sets for the real route, so the page behaves as it will; data lives in memory.
 *
 * Who may call: the API itself says who the caller is (getMe) and which venues they have verified
 * claims for (B22's listMyVenueClaims). Nothing here trusts the browser about either.
 */
import { randomUUID } from "node:crypto";
import { cityDate } from "../_lib/format";
import { checkDishes } from "../_lib/menu";
import { checkListing } from "../_lib/rules";
import type { VenueRouteName } from "../_lib/routes";
import type * as T from "../_lib/types";
import { asWeek, demoBookings, fixtureMenu, readingFor, store, TAG_OPTIONS, type PlaceRecord } from "./state";

export type Caller = { userId: string; staffOf: Map<string, T.StaffRole> };
export type PlaceInfo = {
  id: string; name: string; category: string; subcategory: string | null; address: string | null; currency: string | null;
  hours: Record<string, unknown> | null; status: string; phone: string | null; whatsapp: string | null; website: string | null; instagram: string | null;
  bookingMethod: string | null; priceBand: number | null; pricePerHeadMinor: number | null; groupCapacity: number | null; ageLimit: number | null;
  description: string | null; lastVerified: string | null; credits: Array<{ source: string; attribution: string | null }>;
};
export type Deps = { getPlace: (placeId: string) => Promise<PlaceInfo | null>; now?: () => number; publicBase: string };
export type Result = { status: number; body: unknown };

const err = (status: number, code: string, message: string): Result => ({ status, body: { error: { code, message } } });
const ok = (body: unknown, status = 200): Result => ({ status, body });

const UPLOAD_RULES: Record<T.UploadPurpose, { types: string[]; max: number }> = {
  photo: { types: ["image/jpeg", "image/png", "image/webp"], max: 8 * 1024 * 1024 },
  menu: { types: ["image/jpeg", "image/png", "image/webp", "application/pdf"], max: 15 * 1024 * 1024 },
  claim_document: { types: ["image/jpeg", "image/png", "application/pdf"], max: 10 * 1024 * 1024 },
};
const EXT: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "application/pdf": "pdf" };

async function placeRecord(placeId: string, deps: Deps): Promise<PlaceRecord | null> {
  const s = store();
  const have = s.places.get(placeId);
  if (have) return have;
  const p = await deps.getPlace(placeId);
  if (!p) return null;
  const src: T.FieldSource = { kind: "open", label: p.credits[0]?.attribution ?? p.credits[0]?.source ?? "Open map data", at: p.lastVerified };
  const fields: T.ListingFields = {
    hours: asWeek(p.hours),
    specialDays: [],
    status: p.status === "closed_temporarily" ? "closed_temporarily" : "open",
    reopensOn: null,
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
    tags: [],
    parkingNote: null,
    securityNote: null,
  };
  const sources: PlaceRecord["sources"] = {};
  for (const [k, v] of Object.entries(fields) as [T.ListingFieldName, unknown][]) {
    if (v !== null && !(Array.isArray(v) && v.length === 0) && k !== "status") sources[k] = src;
  }
  const items = fixtureMenu(placeId);
  const at = new Date((deps.now?.() ?? Date.now()) - 40 * 24 * 3600_000).toISOString();
  const rec: PlaceRecord = {
    placeId,
    name: p.name,
    category: p.category,
    subcategory: p.subcategory,
    address: p.address,
    areaName: null,
    currency: p.currency ?? "KES",
    fields,
    sources,
    lastVerified: p.lastVerified,
    photos: [],
    menu: items.length ? { id: randomUUID(), source: "venue_site", updatedAt: at, confirmedAt: null, items } : null,
    drafts: new Map(),
    bookings: demoBookings(placeId, deps.now?.()),
    lockedByName: new Map(),
    requests: [],
    log: [],
  };
  s.places.set(placeId, rec);
  return rec;
}

const DAY = 24 * 3600_000;
function staleFields(rec: PlaceRecord, now: number): T.ListingFieldName[] {
  const old = (f: T.ListingFieldName, days: number) => {
    const at = rec.sources[f]?.at;
    return !at || now - Date.parse(at) > days * DAY;
  };
  const out: T.ListingFieldName[] = [];
  if (rec.fields.hours && old("hours", 30)) out.push("hours");
  if (old("status", 60)) out.push("status");
  return out;
}

function listingOf(rec: PlaceRecord, role: T.StaffRole, now: number): T.Listing {
  const items = rec.menu?.items ?? [];
  return {
    placeId: rec.placeId,
    name: rec.name,
    category: rec.category,
    subcategory: rec.subcategory,
    address: rec.address,
    areaName: rec.areaName,
    currency: rec.currency,
    role,
    fields: rec.fields,
    sources: rec.sources,
    photos: rec.photos,
    tagOptions: TAG_OPTIONS,
    lastVerified: rec.lastVerified,
    websiteOnPage: rec.sources.website?.kind === "venue",
    stale: staleFields(rec, now),
    menu: { items: items.length, confirmed: items.filter((i) => i.allergensConfirmed).length, updatedAt: rec.menu?.updatedAt ?? null },
  };
}

function pruneDays(days: T.SpecialDay[], today: string) {
  return days.filter((d) => d.date >= today).sort((a, b) => a.date.localeCompare(b.date));
}

export async function handle(name: VenueRouteName, params: Record<string, string>, query: URLSearchParams, body: unknown, who: Caller, deps: Deps): Promise<Result> {
  const now = deps.now?.() ?? Date.now();
  const nowIso = new Date(now).toISOString();
  const today = cityDate(new Date(now));
  const s = store();
  const b = (body ?? {}) as Record<string, unknown>;

  // Routes that are not about one venue.
  if (name === "listMyVenues") {
    const venues: T.MyVenue[] = [];
    for (const [placeId, role] of who.staffOf) {
      const rec = await placeRecord(placeId, deps);
      if (rec) venues.push({ placeId, name: rec.name, areaName: rec.areaName, category: rec.category, role });
    }
    return ok({ venues });
  }
  if (name === "startClaimUpload") return startUpload(b, null, who.userId, now, deps);

  // Everything else is one venue's, for its team only.
  const placeId = params.placeId!;
  const role = who.staffOf.get(placeId);
  if (!role) return err(403, "forbidden", "This page is for the venue's team. Claim the venue first.");
  const rec = await placeRecord(placeId, deps);
  if (!rec) return err(404, "not_found", "We can't find that venue.");
  const canEdit = role === "owner" || role === "manager";
  const write = name !== "getVenueListing" && name !== "getVenueMenu" && name !== "getMenuExtraction" && name !== "listVenueBookings" && name !== "listVenueRequests";
  if (write && !canEdit) return err(403, "forbidden", "Hosts can see the venue page but not change it. Ask the owner or a manager.");

  switch (name) {
    case "getVenueListing":
      return ok({ listing: listingOf(rec, role, now) });

    case "updateVenueListing": {
      const allowed = new Set(Object.keys(rec.fields));
      const unknown = Object.keys(b).filter((k) => !allowed.has(k));
      if (unknown.length) return err(400, "bad_request", `Unknown field: ${unknown[0]}.`);
      const edit = b as T.UpdateListingBody;
      const problems = checkListing(edit, today, TAG_OPTIONS.map((t) => t.slug));
      const first = Object.values(problems)[0];
      if (first) return err(400, "bad_request", first);
      const changed: T.ListingFieldName[] = [];
      for (const [k, v] of Object.entries(edit) as [T.ListingFieldName, never][]) {
        const value = k === "specialDays" ? pruneDays(v as T.SpecialDay[], today) : k === "instagram" && typeof v === "string" ? (v as string).replace(/^@/, "") : v;
        (rec.fields as Record<string, unknown>)[k] = value;
        rec.sources[k] = { kind: "venue", label: "You", at: nowIso };
        changed.push(k);
      }
      if (edit.status === "open") rec.fields.reopensOn = null;
      if (!changed.length) return err(400, "bad_request", "Nothing to change.");
      // Publishes at once and resets the freshness date (README: B09 writes place_field_values
      // with the venue source, recomputes the winners and sets last_verified in one transaction).
      rec.lastVerified = nowIso;
      rec.log.push({ at: nowIso, by: who.userId, fields: changed });
      return ok({ listing: listingOf(rec, role, now) });
    }

    case "confirmVenueListing": {
      const fields = Array.isArray(b.fields) ? (b.fields as T.ListingFieldName[]) : [];
      if (!fields.length || fields.some((f) => typeof f !== "string" || !Object.hasOwn(rec.fields, f))) return err(400, "bad_request", "Say which details are still right.");
      for (const f of fields) {
        const v = rec.fields[f];
        if (v === null || (Array.isArray(v) && !v.length)) return err(400, "bad_request", "Add the detail first, then confirm it.");
        if (f === "website" && typeof b.website === "string" && b.website !== v) return err(409, "conflict", "It changed. Check it again.");
        rec.sources[f] = { kind: "venue", label: "You", at: nowIso };
      }
      rec.lastVerified = nowIso;
      rec.log.push({ at: nowIso, by: who.userId, fields: fields.map((f) => `${f} (still right)`) });
      return ok({ listing: listingOf(rec, role, now) });
    }

    case "startVenueUpload":
      return startUpload(b, placeId, who.userId, now, deps);

    case "addVenuePhotos": {
      const paths = Array.isArray(b.paths) ? (b.paths as string[]) : [];
      if (!paths.length || paths.length > 10) return err(400, "bad_request", "Add 1 to 10 photos at a time.");
      if (rec.photos.length + paths.length > 30) return err(409, "conflict", "A venue can have 30 photos. Remove some first.");
      // All or nothing: check every path before attaching any.
      for (const p of paths) {
        const up = typeof p === "string" ? [...s.uploads.values()].find((u) => u.path === p) : undefined;
        if (!up || !s.files.has(p) || up.userId !== who.userId || up.placeId !== placeId || up.purpose !== "photo") return err(400, "bad_request", "That photo didn't finish uploading. Try again.");
      }
      for (const p of new Set(paths)) {
        if (rec.photos.some((x) => x.url.endsWith(p))) continue;
        rec.photos.push({ id: randomUUID(), url: `${deps.publicBase}/files/${p}`, origin: "venue", credit: null, createdAt: nowIso });
      }
      rec.lastVerified = nowIso;
      rec.log.push({ at: nowIso, by: who.userId, fields: ["photos"] });
      return ok({ photos: rec.photos }, 201);
    }

    case "deleteVenuePhoto": {
      const before = rec.photos.length;
      rec.photos = rec.photos.filter((p) => !(p.id === params.photoId && p.origin === "venue"));
      if (rec.photos.length === before) return err(404, "not_found", "That photo is not one of yours. Ask us to remove it (Help).");
      rec.log.push({ at: nowIso, by: who.userId, fields: ["photos (removed)"] });
      return ok({ photos: rec.photos });
    }

    case "getVenueMenu": {
      const draft = [...rec.drafts.values()].sort((x, y) => y.createdAt.localeCompare(x.createdAt))[0] ?? null;
      return ok({ menu: rec.menu, draft: draft ? draftOut(draft, now) : null });
    }

    case "startMenuExtraction": {
      const paths = Array.isArray(b.paths) ? (b.paths as string[]) : undefined;
      const link = typeof b.link === "string" ? b.link : undefined;
      if (!!paths === !!link) return err(400, "bad_request", "Upload the menu or paste one link.");
      if (link) {
        try {
          const u = new URL(link);
          if (u.protocol !== "https:") throw new Error("not https");
        } catch {
          return err(400, "bad_request", "Paste the full link, starting with https://");
        }
      }
      if (paths) {
        if (paths.length > 6) return err(400, "bad_request", "Upload at most 6 pages.");
        for (const p of paths) {
          const up = [...s.uploads.values()].find((u) => u.path === p);
          if (!s.files.has(p) || !up || up.userId !== who.userId || up.placeId !== placeId || up.purpose !== "menu") return err(400, "bad_request", "A page didn't finish uploading. Try again.");
        }
      }
      rec.drafts.clear(); // one reading at a time
      const id = randomUUID();
      const draft = {
        id,
        status: "reading" as const,
        readFrom: link ? ({ kind: "link", url: link } as const) : ({ kind: "upload", files: paths!.length } as const),
        items: readingFor(rec.category, id),
        failure: null,
        createdAt: nowIso,
        readyAt: now + 2500,
      };
      rec.drafts.set(id, draft);
      return ok({ draft: draftOut(draft, now) }, 201);
    }

    case "getMenuExtraction": {
      const d = rec.drafts.get(params.draftId!);
      return d ? ok({ draft: draftOut(d, now) }) : err(404, "not_found", "That reading has gone. Start again.");
    }

    case "discardMenuExtraction":
      rec.drafts.delete(params.draftId!);
      return ok({ ok: true });

    case "publishVenueMenu": {
      const items = Array.isArray(b.items) ? (b.items as T.PublishItem[]) : null;
      if (!items) return err(400, "bad_request", "Send the dishes.");
      const bad = items.findIndex((i) => !itemShapeOk(i));
      if (bad >= 0) return err(400, "bad_request", `Dish ${bad + 1}: check its name, section, price and labels.`);
      const fromDraft = typeof b.fromDraftId === "string" ? rec.drafts.get(b.fromDraftId) : undefined;
      if (b.fromDraftId && !fromDraft) return err(409, "conflict", "That reading has gone. Start again.");
      if (fromDraft && now < fromDraft.readyAt) return err(409, "conflict", "We're still reading that menu. Save once it's ready.");
      const ids = items.map((i) => i.id).filter(Boolean);
      if (new Set(ids).size !== ids.length) return err(400, "bad_request", "Two dishes have the same id. Reload and try again.");
      // The reading's risks come from the reading stored here, whether or not the page names it.
      const reading = [...rec.drafts.values()].filter((d) => now >= d.readyAt);
      // G4: a risk from the menu text is never dropped. A dish's locked risks are the union of what
      // the saved menu held for it (by id, then by name) and what the reading found (by name).
      const byId = new Map((rec.menu?.items ?? []).map((i) => [i.id, i]));
      const byName = new Map<string, T.Allergen[]>();
      const addName = (n: string, a: T.Allergen[]) => byName.set(n.trim().toLowerCase(), [...new Set([...(byName.get(n.trim().toLowerCase()) ?? []), ...a])]);
      for (const [n, a] of rec.lockedByName) addName(n, a);
      for (const i of rec.menu?.items ?? []) addName(i.name, i.mayContainFromMenu);
      for (const d of reading) for (const i of d.items) addName(i.name, i.mayContain);
      const asEdit = items.map((i, n) => ({ key: String(n), name: i.name, section: i.section ?? "", price: i.priceMinor === null ? "" : String(i.priceMinor / 100), dietLabels: i.dietLabels, allergens: i.allergens, mayContain: i.mayContain, lockedMayContain: [], confirmed: i.allergensConfirmed, confidence: null, note: null }));
      const problem = checkDishes(asEdit)[0];
      if (problem) return err(400, "bad_request", problem.text);
      const out: T.MenuItem[] = [];
      for (const i of items) {
        const old = i.id ? byId.get(i.id) : undefined;
        const must = [...new Set([...(old?.mayContainFromMenu ?? []), ...(byName.get(i.name.trim().toLowerCase()) ?? [])])];
        const missing = must.filter((a) => !i.mayContain.includes(a) && !i.allergens.includes(a));
        if (missing.length) return err(400, "bad_request", `${i.name}: your menu says it may contain ${missing.join(", ")}. That can't be removed here.`);
        out.push({
          id: old ? old.id : randomUUID(),
          name: i.name.trim(),
          section: i.section?.trim() || null,
          priceMinor: i.priceMinor,
          dietLabels: i.allergensConfirmed ? i.dietLabels : [],
          allergens: i.allergensConfirmed ? i.allergens : [],
          mayContain: [...new Set(i.mayContain)],
          mayContainFromMenu: must,
          allergensConfirmed: i.allergensConfirmed,
        });
      }
      rec.menu = { id: rec.menu?.id ?? randomUUID(), source: "venue_upload", updatedAt: nowIso, confirmedAt: out.length && out.every((i) => i.allergensConfirmed) ? nowIso : null, items: out };
      // Locks outlive the dish: a dish removed and added again under the same name keeps them.
      for (const i of out) addName(i.name, i.mayContainFromMenu);
      rec.lockedByName = byName;
      for (const d of reading) rec.drafts.delete(d.id);
      rec.lastVerified = nowIso;
      rec.log.push({ at: nowIso, by: who.userId, fields: ["menu"] });
      return ok({ menu: rec.menu, draft: null });
    }

    case "listVenueBookings": {
      const when = query.get("when") === "past" ? "past" : "upcoming";
      const cut = now - 3 * 3600_000; // a booking stays "upcoming" until 3 hours after its time
      // Past bookings go back 90 days: the venue terms ask venues to delete guests' details then.
      const list = rec.bookings
        .filter((x) => (when === "upcoming" ? Date.parse(x.slot) >= cut : Date.parse(x.slot) < cut && Date.parse(x.slot) >= now - 90 * DAY))
        .sort((x, y) => (when === "upcoming" ? x.slot.localeCompare(y.slot) : y.slot.localeCompare(x.slot)));
      return ok({ bookings: list, nextBefore: null });
    }

    case "createVenueRequest": {
      const kinds: T.RequestKind[] = ["correct_details", "correct_menu", "end_claim", "remove_event", "remove_photo", "not_this_venue", "stop_reading", "closed_for_good", "remove_listing"];
      const kind = b.kind as T.RequestKind;
      const detail = typeof b.detail === "string" ? b.detail.trim() : "";
      if (!kinds.includes(kind)) return err(400, "bad_request", "Pick what you want us to do.");
      if (detail.length < 10) return err(400, "bad_request", "Tell us a little more, so we can act on it.");
      if (detail.length > 1000) return err(400, "bad_request", "Keep it under 1,000 characters.");
      if (typeof b.link === "string" && b.link && !/^https:\/\//.test(b.link)) return err(400, "bad_request", "Paste the full link, starting with https://");
      if (rec.requests.filter((r) => r.state === "received" && Date.parse(r.receivedAt) > now - DAY).length >= 5) return err(429, "rate_limited", "You have 5 requests open from today. We'll answer those first.");
      const r: T.VenueRequest = { id: randomUUID(), kind, detail, state: "received", receivedAt: nowIso, dueAt: new Date(now + DAY).toISOString(), decisionReason: null };
      rec.requests.unshift(r);
      return ok({ request: r }, 201);
    }

    case "listVenueRequests":
      return ok({ requests: rec.requests });

    default:
      return err(404, "not_found", "Not found.");
  }
}

const ALLERGEN_KEYS = ["peanut", "tree_nut", "gluten", "dairy", "egg", "fish", "shellfish", "soy", "sesame"];
const DIET_KEYS = ["vegetarian", "vegan", "halal", "jain"];
const listOf = (v: unknown, allowed: string[]) => Array.isArray(v) && v.length <= allowed.length && v.every((x) => typeof x === "string" && allowed.includes(x));
function itemShapeOk(i: unknown): i is T.PublishItem {
  const o = i as Record<string, unknown>;
  return !!o && typeof o === "object" && typeof o.name === "string" && (o.section === null || (typeof o.section === "string" && o.section.length <= 60))
    && (o.priceMinor === null || (Number.isInteger(o.priceMinor) && (o.priceMinor as number) >= 0 && (o.priceMinor as number) <= 999_999_00))
    && listOf(o.dietLabels, DIET_KEYS) && listOf(o.allergens, ALLERGEN_KEYS) && listOf(o.mayContain, ALLERGEN_KEYS) && typeof o.allergensConfirmed === "boolean"
    && (o.id === undefined || typeof o.id === "string");
}

function draftOut(d: T.MenuDraft & { readyAt: number }, now: number): T.MenuDraft {
  const { readyAt, ...rest } = d;
  return now >= readyAt ? { ...rest, status: "ready" } : { ...rest, status: "reading", items: [] };
}

function startUpload(b: Record<string, unknown>, placeId: string | null, userId: string, now: number, deps: Deps): Result {
  const purpose = b.purpose as T.UploadPurpose;
  const rule = UPLOAD_RULES[purpose];
  if (!rule || (placeId === null) !== (purpose === "claim_document")) return err(400, "bad_request", "Unknown upload.");
  const type = String(b.contentType ?? "");
  const bytes = Number(b.bytes);
  if (!rule.types.includes(type)) return err(400, "bad_request", purpose === "photo" ? "Use a JPG, PNG or WebP photo." : "Use a PDF, JPG or PNG.");
  if (!Number.isInteger(bytes) || bytes <= 0) return err(400, "bad_request", "That file is empty.");
  if (bytes > rule.max) return err(400, "bad_request", `That file is over ${Math.round(rule.max / 1024 / 1024)} MB. Use a smaller one.`);
  const token = randomUUID();
  // Claim documents sit under the claimant's own folder (B22 checks POST /venue-claims paths).
  const path = purpose === "claim_document" ? `${userId}/${randomUUID()}.${EXT[type]}` : `${placeId}/${purpose}/${randomUUID()}.${EXT[type]}`;
  store().uploads.set(token, { token, path, userId, placeId, purpose, contentType: type, maxBytes: Math.min(bytes, rule.max), expiresAt: now + 10 * 60_000 });
  const up: T.Upload = { uploadUrl: `${deps.publicBase}/upload/${token}`, method: "PUT", headers: { "content-type": type }, path, expiresAt: new Date(now + 10 * 60_000).toISOString() };
  return ok(up, 201);
}

/** PUT of the file itself to the one-time upload link. */
export function receiveUpload(token: string, contentType: string | null, bytes: Buffer, now = Date.now()): Result {
  const s = store();
  const up = s.uploads.get(token);
  if (!up || up.expiresAt < now || up.bytes) return err(410, "gone", "That upload link has ended. Try again.");
  if (contentType !== up.contentType) return err(400, "bad_request", "The file type changed. Try again.");
  if (bytes.length === 0 || bytes.length > up.maxBytes) return err(400, "bad_request", "The file is not the size you said.");
  up.bytes = bytes;
  s.files.set(up.path, { contentType: up.contentType, bytes });
  return ok({ ok: true });
}

/** Venue photos only: claim documents and menu files are never served back. */
export function servedFile(path: string) {
  const s = store();
  const up = [...s.uploads.values()].find((u) => u.path === path);
  if (!up || up.purpose !== "photo") return null;
  return s.files.get(path) ?? null;
}

/** For tests: an edit's audit entries. */
export const editLog = (placeId: string) => store().places.get(placeId)?.log ?? [];
