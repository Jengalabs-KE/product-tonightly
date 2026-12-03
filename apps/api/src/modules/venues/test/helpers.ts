import { randomUUID } from "node:crypto";
import { seedPlaces, signIn, testEnv, type Caller, type TestEnv } from "../../../../test/helpers";
import { verifyClaim } from "../../whatsapp/adapters";
import { buildApp } from "../../../app";
import type { VenueMount } from "../index";
import type { MenuReader } from "../reader";
import { MemoryVenueFiles } from "../storage";

export type Person = Caller & { userId: string };

export interface VenueEnv extends TestEnv {
  files: MemoryVenueFiles;
  venues: VenueMount;
  /** What the fake menu reader returns next (made-up dishes). */
  reading: { items: Parameters<typeof JSON.stringify>[0][]; fail?: boolean };
}

/** The test app with B44v's routes mounted, an in-memory file store and a fake menu reader. */
export async function venueEnv(opts: { reader?: MenuReader | null } = {}): Promise<VenueEnv> {
  const base = await testEnv();
  const e = base as VenueEnv;
  e.files = new MemoryVenueFiles();
  e.reading = { items: [] };
  const fake: MenuReader = {
    async read() {
      if (e.reading.fail) throw new Error("unreadable");
      return e.reading.items as never;
    },
  };
  // The app is built again with the fakes, so the venue routes are mounted once (by buildApp).
  e.app = buildApp(base.deps, {
    venues: { files: e.files, reader: opts.reader === null ? undefined : (opts.reader ?? fake) },
    onVenueMount: (m) => {
      e.venues = m;
    },
  });
  return e;
}

export interface Venue {
  placeId: string;
  owner: Person;
  manager: Person;
  host: Person;
  stranger: Person;
  claimId: string;
}

/** A made-up place with a pending claim by `owner`, a manager and a host; verified unless `pending`. */
export async function venueWithTeam(e: VenueEnv, opts: { pending?: boolean } = {}): Promise<Venue> {
  const [placeId] = await seedPlaces(e, 1);
  const [owner, manager, host, stranger] = await Promise.all([signIn(e), signIn(e), signIn(e), signIn(e)]);
  const [claim] = await e.admin.sql<{ id: string }[]>`
    insert into public.venue_claims (place_id, user_id, method, status, terms_version, channel, role)
    values (${placeId!}, ${owner.userId}, 'code', 'pending', 'VT-1', 'app', 'owner') returning id`;
  if (!opts.pending) {
    // B22's own verification step: the claimant becomes the owner, the place shows Claimed.
    await e.deps.db.service(null, (tx) => verifyClaim(tx, claim!.id, placeId!, owner.userId, "owner"));
  }
  await e.admin.sql`insert into public.venue_staff (place_id, user_id, role) values (${placeId!}, ${manager.userId}, 'manager'), (${placeId!}, ${host.userId}, 'host')`;
  return { placeId: placeId!, owner, manager, host, stranger, claimId: claim!.id };
}

// Test responses are read loosely; the binder already checks each against its contract.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function call(p: Caller, method: string, path: string, body?: unknown): Promise<{ status: number; json: any }> {
  const res = await p.raw(method, path, body);
  const text = await res.text();
  return { status: res.status, json: text ? JSON.parse(text) : undefined };
}

/** Starts an upload and "uploads" the file to the memory store. Returns the path. */
export async function uploaded(e: VenueEnv, p: Caller, url: string, purpose: "photo" | "menu" | "claim_document", contentType = "image/jpeg", bytes = 1000): Promise<string> {
  const r = await call(p, "POST", url, { purpose, contentType, bytes });
  if (r.status !== 201) throw new Error(`upload start answered ${r.status}: ${JSON.stringify(r.json)}`);
  const bucket = purpose === "photo" ? "place-photos" : purpose === "menu" ? "venue-menus" : "venue-claims";
  e.files.put(bucket, r.json.path, contentType, bytes);
  return r.json.path as string;
}

export const dish = (name: string, over: Record<string, unknown> = {}) => ({
  name, section: "Mains", priceMinor: 95000, dietLabels: [], allergens: [], mayContain: [], allergensConfirmed: false, ...over,
});

export const draftDish = (name: string, mayContain: string[] = []) => ({
  key: randomUUID().slice(0, 8), name, section: "Mains", priceMinor: 120000, confidence: 0.9, dietLabels: [], mayContain, note: null,
});
