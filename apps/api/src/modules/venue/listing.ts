/**
 * The venue listing against the database. Every write runs in one transaction as the service key,
 * after the rule is checked here:
 *
 * - Who: an owner or manager in `venue_staff` for that place, while the place has a verified claim.
 *   A former owner (their staff row ends when the claim changes hands), a host, or another venue's
 *   staff all get the same refusal, so the answer never says whether the place exists.
 * - What: each changed field becomes the `venue` source's one current row in `place_field_values`
 *   (licence `venue`, which `private.licence_rank` puts first); a cleared field loses the venue's
 *   row, so the next source's value shows again. Then `private.recompute_place_fields` puts the
 *   winners into `places`. The b08_18 capture trigger keeps the venue's answer on top through any
 *   later bulk reload. `places.hours` is built from the winning week plus the special days (the
 *   `special_days` row; the venue's dates replace other sources' dates), not copied from one row.
 *   A phone, WhatsApp, website or Instagram that says what the page says already on another source's
 *   word is not written: saving the card is no word about it. Confirming it (or typing it) is. A confirmed
 *   web address is stored whole, with "https://", and only if it is still the one the venue saw.
 * - When not: a listing that is hidden, removed or a candidate (a takedown, a purge, a curator's
 *   hold), or closed for good, is not changed from here; an edit never sets a listing live. While
 *   the `venue` source is paused or opted out, nothing is written.
 */
import type { Deps } from "../../deps";
import { iso, type Tx } from "../../lib/db";
import { ApiError, bad, conflict, forbidden } from "../../lib/errors";
import { LISTING_FIELDS, type Listing, type ListingFieldName, type UpdateListingBody } from "./contract";
import { checkListing, cityDate, FIELD_MAP, fieldSourceOf, isEmpty, onlyChangedContacts, specialsOf, staleFields, STORED_FIELDS, storedValues, VENUE_SOURCE_KEY, weekOf, fieldOfStored, wholeAddress } from "./rules";

const NOT_YOURS = "This page is for the venue's owner or manager. Claim the venue first.";

type Role = "owner" | "manager";

/** The caller's role at the place, or a refusal. */
export async function requireVenueTeam(tx: Tx, placeId: string, userId: string): Promise<Role> {
  const [r] = await tx<{ role: Role }[]>`
    select vs.role from public.venue_staff vs
     where vs.place_id = ${placeId} and vs.user_id = ${userId} and vs.role in ('owner', 'manager')
       and exists (select 1 from public.venue_claims c where c.place_id = vs.place_id and c.status = 'verified')`;
  if (!r) throw forbidden(NOT_YOURS);
  return r.role;
}

type VenueSource = { id: string; licenceClass: string; paused: boolean; optedOut: boolean };

async function venueSource(tx: Tx): Promise<VenueSource> {
  const [s] = await tx<VenueSource[]>`
    select id, licence_class, paused, opted_out from public.sources where key = ${VENUE_SOURCE_KEY}`;
  if (!s) throw new ApiError(503, "unavailable", "Venue edits are not set up yet.");
  return s;
}

type PlaceRow = {
  id: string; name: string; category: string; subcategory: string | null; address: string | null; areaName: string | null;
  currency: string | null; status: string; listingStatus: string; lastVerified: Date | null; cityId: string | null;
  timeZone: string | null; columns: Record<string, unknown>;
};

async function loadPlace(tx: Tx, placeId: string, lock: boolean): Promise<PlaceRow> {
  const rows = lock
    ? await tx<PlaceRow[]>`
        select p.id, p.name, p.category, p.subcategory, p.address, a.name as area_name, p.currency, p.status, p.listing_status,
               p.last_verified, p.city_id, c.time_zone, to_jsonb(p) - 'embedding' - 'search_text' - 'location' as columns
          from public.places p left join public.areas a on a.id = p.area_id left join public.cities c on c.id = p.city_id
         where p.id = ${placeId} for update of p`
    : await tx<PlaceRow[]>`
        select p.id, p.name, p.category, p.subcategory, p.address, a.name as area_name, p.currency, p.status, p.listing_status,
               p.last_verified, p.city_id, c.time_zone, to_jsonb(p) - 'embedding' - 'search_text' - 'location' as columns
          from public.places p left join public.areas a on a.id = p.area_id left join public.cities c on c.id = p.city_id
         where p.id = ${placeId}`;
  if (!rows[0]) throw forbidden(NOT_YOURS);
  return rows[0];
}

function assertEditable(p: PlaceRow, src: VenueSource): void {
  if (p.listingStatus !== "live") throw new ApiError(409, "conflict", "This listing is not showing right now, so it can't be changed here. Ask us through Help.");
  if (p.status === "closed_permanently") throw new ApiError(409, "conflict", "This place is listed as closed for good. Ask us through Help if that is wrong.");
  if (src.paused || src.optedOut) throw new ApiError(409, "conflict", "Venue changes are paused right now. Try again later.");
}

type CurrentRow = { field: string; value: unknown; fetchedAt: Date; licenceClass: string; sourceName: string; sourceId: string };

async function currentValues(tx: Tx, placeId: string): Promise<Map<string, CurrentRow>> {
  const rows = await tx<CurrentRow[]>`
    select v.field, v.value, v.fetched_at, v.licence_class, s.name as source_name, s.id as source_id
      from public.place_field_values v join public.sources s on s.id = v.source_id
     where v.place_id = ${placeId} and v.is_current and v.field = any (${STORED_FIELDS})
       and not s.paused and not s.opted_out`;
  return new Map(rows.map((r) => [r.field, r]));
}

async function tagOptions(tx: Tx): Promise<Array<{ slug: string; label: string; group: string }>> {
  return tx<{ slug: string; label: string; group: string }[]>`
    select slug, label, tag_group as group from public.tags where status = 'shared' order by tag_group, label`;
}

/** The listing as the venue team sees it. */
export async function readListing(tx: Tx, placeId: string, role: Role, now: Date): Promise<Listing> {
  const p = await loadPlace(tx, placeId, false);
  const cur = await currentValues(tx, placeId);
  const valueOf = (f: ListingFieldName): unknown => {
    const m = FIELD_MAP[f];
    const row = cur.get(m.field);
    if (m.column) return p.columns[m.field] ?? null; // the column holds the winner (or a value from before provenance)
    return row ? row.value : null;
  };
  const text = (v: unknown) => (typeof v === "string" ? v : null);
  const int = (v: unknown) => (typeof v === "number" && Number.isInteger(v) ? v : null);
  const list = <T>(v: unknown, ok: (x: unknown) => x is T) => (Array.isArray(v) ? v.filter(ok) : []);
  const fields: Listing["fields"] = {
    hours: weekOf(valueOf("hours")),
    // Special days are what is served: the `special` list inside the hours (ranking reads the same list).
    specialDays: specialsOf(p.columns.hours, cityDate(now, p.timeZone ?? undefined)),
    status: p.status === "closed_temporarily" ? "closed_temporarily" : "open",
    reopensOn: text(valueOf("reopensOn")),
    phone: text(valueOf("phone")),
    whatsapp: text(valueOf("whatsapp")),
    website: text(valueOf("website")),
    instagram: text(valueOf("instagram")),
    bookingMethod: (["whatsapp", "call", "walk_in", "partner", "tickets"] as const).find((m) => m === valueOf("bookingMethod")) ?? null,
    priceBand: int(valueOf("priceBand")),
    pricePerHeadMinor: int(valueOf("pricePerHeadMinor")),
    groupCapacity: int(valueOf("groupCapacity")),
    ageLimit: int(valueOf("ageLimit")),
    description: text(valueOf("description")),
    tags: list(valueOf("tags"), (t): t is string => typeof t === "string"),
    parkingNote: text(valueOf("parkingNote")),
    securityNote: text(valueOf("securityNote")),
  };
  if (fields.status === "open") fields.reopensOn = null;

  const sources: Listing["sources"] = {};
  const at: Partial<Record<ListingFieldName, string | null>> = {};
  for (const [stored, row] of cur) {
    const f = fieldOfStored(stored);
    if (!f) continue;
    sources[f] = fieldSourceOf({ licenceClass: row.licenceClass, name: row.sourceName }, iso(row.fetchedAt));
    at[f] = iso(row.fetchedAt);
  }

  const [menu] = await tx<{ items: number; confirmed: number; updatedAt: Date | null }[]>`
    select count(i.id)::int as items, count(i.id) filter (where i.allergens_confirmed)::int as confirmed, m.updated_at
      from (select id, updated_at from public.menus where place_id = ${placeId} order by fetched_at desc limit 1) m
      left join public.menu_items i on i.menu_id = m.id
     group by m.id, m.updated_at`;
  const [site] = await tx<{ shown: boolean }[]>`select private.place_website_shown(${placeId}::uuid) is not null as shown`;

  return {
    placeId: p.id,
    name: p.name,
    category: p.category,
    subcategory: p.subcategory,
    address: p.address,
    areaName: p.areaName,
    currency: (p.currency ?? "KES").trim(),
    role,
    fields,
    sources,
    photos: [], // photos are another row's work (routes.ts: addVenuePhotos is pending)
    tagOptions: await tagOptions(tx),
    lastVerified: iso(p.lastVerified),
    websiteOnPage: site?.shown ?? false,
    stale: staleFields(at, fields.hours !== null, now.getTime()),
    menu: { items: menu?.items ?? 0, confirmed: menu?.confirmed ?? 0, updatedAt: iso(menu?.updatedAt ?? null) },
  };
}

/** Writes the venue's own value for each field (null: the venue's value is removed), then recomputes. */
async function writeVenueValues(tx: Tx, p: PlaceRow, src: VenueSource, values: Map<ListingFieldName, unknown | null>): Promise<void> {
  const placeId = p.id;
  // The venue's `hours` row holds only its own week and `special_days` only its own days. The
  // database (`private.recompute_place_fields`) builds places.hours from the winning week plus the
  // special days (the venue's dates replace the same dates from other sources), so a venue that gave
  // no week never hides another source's week.
  const cleared: string[] = [];
  for (const [f, v] of values) {
    const stored = FIELD_MAP[f].field;
    await tx`delete from public.place_field_values where place_id = ${placeId} and source_id = ${src.id} and field = ${stored}`;
    if (v === null) {
      cleared.push(stored);
      continue;
    }
    await tx`insert into public.place_field_values (place_id, field, value, source_id, licence_class, fetched_at, confidence, is_current)
             values (${placeId}, ${stored}, ${tx.json(v as never)}, ${src.id}, ${src.licenceClass}, now(), 1, false)`;
  }
  // hide_on_required false: a venue never hides its own listing by clearing a field.
  await tx`select private.recompute_place_fields(${placeId}::uuid, ${cleared}::text[], false)`;
  await tx`update public.places set last_verified = now() where id = ${placeId}`;
}

export async function updateListing(deps: Deps, placeId: string, userId: string, raw: unknown, now: Date): Promise<Listing> {
  return deps.db.service(userId, async (tx) => {
    const role = await requireVenueTeam(tx, placeId, userId);
    const p = await loadPlace(tx, placeId, true);
    const src = await venueSource(tx);
    assertEditable(p, src);
    const today = cityDate(now, p.timeZone ?? undefined);
    const slugs = (await tagOptions(tx)).map((t) => t.slug);
    const checked = checkListing(raw, today, slugs);
    if (!checked.ok) {
      const issues = Object.entries(checked.errors).map(([k, m]) => ({ path: k === "body" ? "body" : `body.${k}`, message: m! }));
      throw bad(issues[0]!.message, issues);
    }
    const edit: UpdateListingBody = checked.edit;
    const cur = await currentValues(tx, placeId);
    const values = onlyChangedContacts(storedValues(edit), (f) => p.columns[FIELD_MAP[f].field], (f) => cur.get(FIELD_MAP[f].field)?.sourceId === src.id);
    if (values.size === 0) return readListing(tx, placeId, role, now); // nothing new was said
    const wasClosed = p.status === "closed_temporarily";
    await writeVenueValues(tx, p, src, values);
    if (edit.status === "closed_temporarily" && !wasClosed) {
      // The closure for the "what changed" feeds; append-only.
      await tx`insert into public.venue_changes (place_id, city_id, type, effective_date, source_id, evidence, confidence)
               values (${placeId}, ${p.cityId}, 'closure_temporary', ${today}::date, ${src.id},
                       ${tx.json({ reopensOn: (values.get("reopensOn") as string | null | undefined) ?? null, by: "venue" })}, 1)`;
    }
    return readListing(tx, placeId, role, now);
  });
}

export async function confirmListing(deps: Deps, placeId: string, userId: string, fields: ListingFieldName[], now: Date, sawWebsite?: string | null): Promise<Listing> {
  return deps.db.service(userId, async (tx) => {
    const role = await requireVenueTeam(tx, placeId, userId);
    const p = await loadPlace(tx, placeId, true);
    const src = await venueSource(tx);
    assertEditable(p, src);
    const shown = await readListing(tx, placeId, role, now);
    const values = new Map<ListingFieldName, unknown>();
    for (const f of new Set(fields)) {
      if (!(LISTING_FIELDS as readonly string[]).includes(f)) throw bad("Say which details are still right.");
      const v = shown.fields[f];
      if (isEmpty(v)) throw bad("Add the detail first, then confirm it.");
      // "Open" is shown for a place we have not checked yet; confirming it would change it.
      if (f === "status" && p.status !== "open" && p.status !== "closed_temporarily") throw bad("Pick open or closed for now first, then save it.");
      if (f === "website") {
        // A source may have changed the address while the card was open: the venue said yes to the one it saw.
        if (typeof sawWebsite === "string" && sawWebsite !== v) throw conflict("conflict", "It changed. Check it again.");
        const whole = wholeAddress(v as string);
        if (!whole) throw bad("Paste the full address, starting with https://");
        values.set(f, whole);
        continue;
      }
      // The value shown now, as the venue's own (a new row dated now; the value does not change).
      values.set(f, v);
    }
    await writeVenueValues(tx, p, src, values);
    return readListing(tx, placeId, role, now);
  });
}

export async function getListing(deps: Deps, placeId: string, userId: string, now: Date): Promise<Listing> {
  return deps.db.service(userId, async (tx) => {
    const role = await requireVenueTeam(tx, placeId, userId);
    return readListing(tx, placeId, role, now);
  });
}
