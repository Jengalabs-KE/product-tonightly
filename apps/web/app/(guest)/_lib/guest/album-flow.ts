/**
 * pt41: adding one photo to a plan's album from the browser, for the guest page and the members'
 * night page alike. No location leaves the browser:
 *  1. the photo is re-drawn on a canvas as a new JPEG (only pixels survive; the browser applies the
 *     camera's rotation first, so the photo stays the right way up), where the browser can;
 *  2. whatever comes out is run through `stripImageMeta` (EXIF, XMP, comments and the like go),
 *     which also covers a browser that cannot re-draw;
 *  3. ask for a one-time link (with the consent tick), PUT the bytes, then "done", where the API
 *     checks and strips the file again before anyone can see it.
 * The stripper is loaded only when someone adds a photo, so the guest page stays light.
 */
export const ALBUM_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;
export type AlbumType = (typeof ALBUM_TYPES)[number];

export class AlbumFlowError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AlbumFlowError";
  }
}

export interface AlbumLink {
  photoId: string;
  uploadUrl: string;
  method: "PUT";
  headers: Record<string, string>;
  maxBytes: number;
}

export interface AlbumSteps<A> {
  start(body: { contentType: AlbumType; bytes: number; consent: true }): Promise<AlbumLink>;
  done(photoId: string): Promise<A>;
}

export interface FlowOptions {
  /** The album's size limit, when known (the API checks it anyway). */
  maxBytes?: number;
  /** Re-draws the photo; null when this browser cannot. Tests pass their own. */
  redraw?: (file: Blob) => Promise<Blob | null>;
  /** Sends the bytes to the signed link. Tests pass their own. */
  put?: (link: AlbumLink, bytes: Uint8Array, type: AlbumType) => Promise<void>;
}

const WIDEST = 2048;

/** Draws the photo again as a JPEG, at most 2048 px wide. Null where there is no canvas. */
export async function redrawInBrowser(file: Blob): Promise<Blob | null> {
  if (typeof createImageBitmap !== "function" || typeof document === "undefined") return null;
  try {
    const bmp = await createImageBitmap(file, { imageOrientation: "from-image" });
    const scale = Math.min(1, WIDEST / Math.max(bmp.width, 1));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bmp.width * scale));
    canvas.height = Math.max(1, Math.round(bmp.height * scale));
    canvas.getContext("2d")?.drawImage(bmp, 0, 0, canvas.width, canvas.height);
    bmp.close();
    return await new Promise<Blob | null>((res) => canvas.toBlob((b) => res(b), "image/jpeg", 0.85));
  } catch {
    return null;
  }
}

export async function putToLink(link: AlbumLink, bytes: Uint8Array, type: AlbumType): Promise<void> {
  let res: Response;
  try {
    res = await fetch(link.uploadUrl, { method: link.method, headers: { ...link.headers, "content-type": type }, body: new Blob([bytes as BlobPart], { type }) });
  } catch {
    throw new AlbumFlowError("We can't reach the internet. Check your connection and try again.");
  }
  if (!res.ok) throw new AlbumFlowError("The photo didn't upload. Try again.");
}

/** The bytes that will be sent: re-drawn where possible, then stripped. Throws AlbumFlowError in words. */
export async function preparePhoto(file: Blob, opts: FlowOptions = {}): Promise<{ bytes: Uint8Array; type: AlbumType }> {
  if (!ALBUM_TYPES.includes(file.type as AlbumType)) throw new AlbumFlowError("Pick a jpg, png or webp photo.");
  const drawn = await (opts.redraw ?? redrawInBrowser)(file);
  const src = drawn ?? file;
  const raw = new Uint8Array(await src.arrayBuffer());
  const { stripImageMeta, sniffImage, ImageMetaError } = await import("@tonightly/contracts");
  const type = sniffImage(raw);
  if (!type) throw new AlbumFlowError("That file isn't a jpg, png or webp photo.");
  let bytes: Uint8Array;
  try {
    bytes = stripImageMeta(raw).bytes;
  } catch (e) {
    if (e instanceof ImageMetaError) throw new AlbumFlowError("That photo file is damaged. Try another one.");
    throw e;
  }
  if (opts.maxBytes && bytes.length > opts.maxBytes) throw new AlbumFlowError(`That photo is too big. The limit is ${Math.floor(opts.maxBytes / 1024 / 1024)} MB.`);
  return { bytes, type };
}

/** Adds one photo; returns the album as the API sends it after "done". */
export async function addAlbumPhoto<A>(file: Blob, consent: boolean, steps: AlbumSteps<A>, opts: FlowOptions = {}): Promise<A> {
  if (!consent) throw new AlbumFlowError("Tick the box to say the people in this photo are happy for it to be shared.");
  const { bytes, type } = await preparePhoto(file, opts);
  const link = await steps.start({ contentType: type, bytes: bytes.length, consent: true });
  await (opts.put ?? putToLink)(link, bytes, type);
  return steps.done(link.photoId);
}
