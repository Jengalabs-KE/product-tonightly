/**
 * The place photo list (ps204; plan/17 T2 and T32, plan/18 "Free photos"). Pure: no database, no
 * Storage, so every rule here is tested without either.
 *
 * One list, in one order: the claimed venue's own uploads, then photos from the venue's website
 * that the venue said yes to in writing, then photos from public Takes whose author ticked consent
 * (newest first, at most 90 days old). A small fixed cap. Each photo carries a credit line that
 * never names a person: the venue's name, "<venue> website", or "From a Take".
 *
 * The database read rule (migration ps204) already hides removed, unconsented and paused-source
 * rows; this module checks the same things again, so a wrong query can never show one.
 */

/** At most this many photos on a place page. */
export const PLACE_PHOTO_CAP = 6;
/** A Take photo older than this is not shown on the place page (plan/17 T25). */
export const TAKE_PHOTO_MAX_AGE_DAYS = 90;

export type PlacePhotoKind = "venue" | "venue_site" | "take";

/** A `place_photos` row as the API reads it. */
export interface VenuePhotoRow {
  id: string;
  origin: string;
  storagePath: string | null;
  consentKind: string | null;
  consentAt: Date | null;
  pageUrl: string | null;
  removedAt: Date | null;
  createdAt: Date;
  /** The row's source is not paused or opted out (true when it has no source). */
  sourceReadable: boolean;
}

/**
 * A `take_media` row with the facts of its Take. Never carries who wrote it, nor the original file
 * path (which sits in the author's folder, named by their account ID): only the place-page copy.
 */
export interface TakePhotoRow {
  id: string;
  /** "<place id>/<photo id>.<ext>", made once the author ticked consent; null until then. */
  copyPath: string | null;
  shareConsent: boolean;
  takeStatus: string;
  takeDeletedAt: Date | null;
  /** The author's privacy lets everyone see their Takes (read as a signed-out visitor). */
  takePublic: boolean;
  formerUser: boolean;
  takeCreatedAt: Date;
  mediaCreatedAt: Date;
}

/** A photo chosen for the page, before its link is signed. */
export interface PhotoChoice {
  id: string;
  kind: PlacePhotoKind;
  bucket: "place-photos" | "takes";
  path: string;
  credit: string;
  /** The venue page a website photo came from; null otherwise. */
  pageUrl: string | null;
}

/** A photo as the place detail returns it. */
export interface PlacePhotoOut {
  id: string;
  kind: PlacePhotoKind;
  url: string;
  credit: string;
  pageUrl: string | null;
}

const DAY_MS = 86_400_000;

/** A venue photo may be shown: venue origin, a full consent record, a stored file, not removed, readable source. */
export function venuePhotoEligible(r: VenuePhotoRow): boolean {
  return (
    r.origin === "venue" &&
    (r.consentKind === "venue_upload" || (r.consentKind === "venue_site_written" && !!r.pageUrl)) &&
    r.consentAt !== null &&
    r.removedAt === null &&
    r.sourceReadable &&
    // No hot-linking: only a file in our own bucket is shown.
    !!r.storagePath
  );
}

/** A Take photo may be shown: consent ticked (and its place-page copy made), a live, public, not deleted Take of a current author, at most 90 days old. */
export function takePhotoEligible(r: TakePhotoRow, now: Date): boolean {
  return (
    r.shareConsent &&
    !!r.copyPath &&
    r.takeStatus === "live" &&
    r.takeDeletedAt === null &&
    r.takePublic &&
    !r.formerUser &&
    now.getTime() - r.takeCreatedAt.getTime() <= TAKE_PHOTO_MAX_AGE_DAYS * DAY_MS &&
    r.takeCreatedAt.getTime() <= now.getTime() + 60_000
  );
}

/** The site of an address, without "www."; null when it is not one. */
function siteOf(url: string | null): string | null {
  try {
    return url ? new URL(url).hostname.toLowerCase().replace(/^www\./, "") || null : null;
  } catch {
    return null;
  }
}

const newest = <T>(at: (x: T) => Date) => (a: T, b: T) => at(b).getTime() - at(a).getTime();

/** The credit line: the venue, its website, or a Take. Never a person's name, handle or ID. */
export function creditFor(kind: PlacePhotoKind, venueName: string): string {
  const name = venueName.trim() || "The venue";
  if (kind === "venue") return name;
  if (kind === "venue_site") return `${name} website`;
  return "From a Take";
}

/**
 * The ordered, capped list: venue uploads, then website photos with consent, then Take photos.
 * Paid placement plays no part (plan/17 T32): there is no input for it.
 */
export function placePhotoList(input: {
  venueName: string;
  /** The web address the place page shows; null when nobody checked the one we hold. */
  website: string | null;
  venue: VenuePhotoRow[];
  takes: TakePhotoRow[];
  now: Date;
  cap?: number;
}): PhotoChoice[] {
  const cap = Math.max(0, input.cap ?? PLACE_PHOTO_CAP);
  const ok = input.venue.filter(venuePhotoEligible);
  const uploads = ok.filter((r) => r.consentKind === "venue_upload").sort(newest((r) => r.createdAt));
  // A photo credited to "<venue> website" needs that website to be the venue's: same site as the address we may show.
  const host = siteOf(input.website);
  const site = ok.filter((r) => r.consentKind === "venue_site_written" && host !== null && siteOf(r.pageUrl) === host).sort(newest((r) => r.createdAt));
  const takes = input.takes
    .filter((r) => takePhotoEligible(r, input.now))
    .sort((a, b) => newest<TakePhotoRow>((r) => r.takeCreatedAt)(a, b) || a.mediaCreatedAt.getTime() - b.mediaCreatedAt.getTime());
  const out: PhotoChoice[] = [
    ...uploads.map((r) => ({ id: r.id, kind: "venue" as const, bucket: "place-photos" as const, path: r.storagePath!, credit: creditFor("venue", input.venueName), pageUrl: null })),
    ...site.map((r) => ({ id: r.id, kind: "venue_site" as const, bucket: "place-photos" as const, path: r.storagePath!, credit: creditFor("venue_site", input.venueName), pageUrl: r.pageUrl })),
    ...takes.map((r) => ({ id: r.id, kind: "take" as const, bucket: "takes" as const, path: r.copyPath!, credit: creditFor("take", input.venueName), pageUrl: null })),
  ];
  const seen = new Set<string>();
  return out.filter((p) => (seen.has(p.id) ? false : (seen.add(p.id), true))).slice(0, cap);
}

/**
 * Signs each chosen photo's private file. A photo whose link cannot be signed is dropped; the list
 * (and the page) never fails because of one. `sign` returns null on failure and must not throw,
 * but a throw is treated the same.
 */
export async function signPhotoList(
  choices: PhotoChoice[],
  sign: (bucket: string, path: string) => Promise<string | null>,
): Promise<PlacePhotoOut[]> {
  const urls = await Promise.all(choices.map(async (c) => {
    try {
      return await sign(c.bucket, c.path);
    } catch {
      return null;
    }
  }));
  return choices.flatMap((c, i) => {
    const url = urls[i];
    return url ? [{ id: c.id, kind: c.kind, url, credit: c.credit, pageUrl: c.pageUrl }] : [];
  });
}
