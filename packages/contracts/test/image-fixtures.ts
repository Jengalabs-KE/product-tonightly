/**
 * pt41: small JPEG, PNG and WebP files built byte by byte, each carrying made-up GPS tags (12° 34' 56"
 * south, 65° 43' 21" east: a spot in the open sea, not anyone's place) and other metadata. Not real
 * pictures (the picture data is filler), but their structure is what a phone writes, so the stripper
 * meets EXIF, XMP, comments, an MPF block and trailing data where real files have them.
 * Shared by the contracts, API, web and phone tests.
 */
const enc = (s: string) => Array.from(s, (c) => c.charCodeAt(0));
const u16be = (n: number) => [(n >> 8) & 0xff, n & 0xff];
const u16le = (n: number) => [n & 0xff, (n >> 8) & 0xff];
const u32le = (n: number) => [n & 0xff, (n >> 8) & 0xff, (n >> 16) & 0xff, (n >>> 24) & 0xff];
const u32be = (n: number) => [(n >>> 24) & 0xff, (n >> 16) & 0xff, (n >> 8) & 0xff, n & 0xff];

/** The made-up latitude seconds as an EXIF rational (5600/100), easy to look for in the bytes. */
export const FAKE_GPS_MARK = [...u32le(5600), ...u32le(100)];

/** A little-endian TIFF block: IFD0 with one entry, the GPS pointer (0x8825), and a GPS IFD. */
export function tiffWithGps(): number[] {
  // Offsets from the start of the TIFF header.
  const ifd0 = 8;
  const gpsIfd = ifd0 + 2 + 12 + 4; // 26
  const entries = 4;
  const data = gpsIfd + 2 + entries * 12 + 4; // 80
  const rationals = (a: [number, number][]) => a.flatMap(([n, d]) => [...u32le(n), ...u32le(d)]);
  const lat = rationals([[12, 1], [34, 1], [5600, 100]]);
  const lng = rationals([[65, 1], [43, 1], [2100, 100]]);
  const entry = (tag: number, type: number, count: number, value: number[]) => [...u16le(tag), ...u16le(type), ...u32le(count), ...value];
  return [
    ...enc("II"), ...u16le(42), ...u32le(ifd0),
    ...u16le(1), ...entry(0x8825, 4, 1, u32le(gpsIfd)), ...u32le(0),
    ...u16le(entries),
    ...entry(0x0001, 2, 2, [...enc("S"), 0, 0, 0]),
    ...entry(0x0002, 5, 3, u32le(data)),
    ...entry(0x0003, 2, 2, [...enc("E"), 0, 0, 0]),
    ...entry(0x0004, 5, 3, u32le(data + 24)),
    ...u32le(0),
    ...lat, ...lng,
  ];
}

const seg = (marker: number, body: number[]) => [0xff, marker, ...u16be(body.length + 2), ...body];

/** A JPEG with JFIF, EXIF+GPS, XMP, an MPF block, a comment, a colour profile, two scans and trailing data. */
export function jpegWithGps(): Uint8Array {
  return new Uint8Array([
    0xff, 0xd8,
    ...seg(0xe0, [...enc("JFIF"), 0, 1, 1, 0, 0, 1, 0, 1, 0, 0]),
    ...seg(0xe1, [...enc("Exif"), 0, 0, ...tiffWithGps()]),
    ...seg(0xe1, [...enc("http://ns.adobe.com/xap/1.0/"), 0, ...enc('<x:xmpmeta><exif:GPSLatitude>12,34.9S</exif:GPSLatitude></x:xmpmeta>')]),
    ...seg(0xe2, [...enc("ICC_PROFILE"), 0, 1, 1, 0x10, 0x20, 0x30]),
    ...seg(0xe2, [...enc("MPF"), 0, ...tiffWithGps()]),
    ...seg(0xfe, enc("made-up camera note")),
    ...seg(0xdb, [0, ...Array.from({ length: 64 }, (_, i) => i + 1)]),
    ...seg(0xc2, [8, 0, 1, 0, 1, 1, 1, 0x11, 0]),
    ...seg(0xc4, [0, 1, ...Array(15).fill(0), 0]),
    // First scan, with a stuffed 0xFF00 and a restart marker inside the picture data.
    ...seg(0xda, [1, 1, 0, 0, 63, 0]), 0x12, 0x34, 0xff, 0x00, 0x56, 0xff, 0xd0, 0x78,
    // A metadata block hidden between two scans of a progressive file.
    ...seg(0xe1, [...enc("Exif"), 0, 0, ...tiffWithGps()]),
    ...seg(0xda, [1, 1, 0, 0, 63, 0x10]), 0x9a, 0xbc,
    0xff, 0xd9,
    // A phone's extra data after the end, with its own EXIF.
    ...enc("Exif"), 0, 0, ...tiffWithGps(),
  ]);
}

const crc = [0, 0, 0, 0]; // The stripper copies chunks whole and never checks their CRC.
const chunk = (type: string, body: number[]) => [...u32be(body.length), ...enc(type), ...body, ...crc];

/** A PNG with eXIf (GPS), a text location, a time and a colour gamma that must stay. */
export function pngWithGps(): Uint8Array {
  return new Uint8Array([
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
    ...chunk("IHDR", [...u32be(1), ...u32be(1), 8, 2, 0, 0, 0]),
    ...chunk("gAMA", u32be(45455)),
    ...chunk("eXIf", tiffWithGps()),
    ...chunk("tEXt", [...enc("Location"), 0, ...enc("12.58S 65.72E")]),
    ...chunk("tIME", [0x07, 0xea, 12, 8, 20, 0, 0]),
    ...chunk("IDAT", [0x78, 0x9c, 0x63, 0, 0, 0, 2, 0, 1]),
    ...chunk("IEND", []),
  ]);
}

/** A WebP (extended) with EXIF (GPS) and XMP chunks and their flags set in VP8X. */
export function webpWithGps(): Uint8Array {
  const tiff = tiffWithGps();
  const xmp = enc("<x:xmpmeta><exif:GPSLatitude>12,34.9S</exif:GPSLatitude></x:xmpmeta>");
  const ck = (type: string, body: number[]) => [...enc(type), ...u32le(body.length), ...body, ...(body.length & 1 ? [0] : [])];
  const body = [
    ...enc("WEBP"),
    ...ck("VP8X", [0x08 | 0x04, 0, 0, 0, 0, 0, 0, 0, 0, 0]),
    ...ck("VP8 ", [0x10, 0x20, 0x30, 0x40, 0x50]),
    ...ck("EXIF", tiff),
    ...ck("XMP ", xmp),
  ];
  return new Uint8Array([...enc("RIFF"), ...u32le(body.length), ...body]);
}

/** Does `b` contain `needle` anywhere? */
export function contains(b: Uint8Array, needle: number[] | string): boolean {
  const n = typeof needle === "string" ? enc(needle) : needle;
  outer: for (let i = 0; i + n.length <= b.length; i++) {
    for (let j = 0; j < n.length; j++) if (b[i + j] !== n[j]) continue outer;
    return true;
  }
  return false;
}

/** Any sign of location data: an EXIF header, the GPS pointer tag, XMP GPS or the made-up seconds. */
export function hasLocation(b: Uint8Array): boolean {
  return contains(b, "Exif") || contains(b, [0x25, 0x88, 0x04, 0x00]) || contains(b, "GPSLatitude") || contains(b, FAKE_GPS_MARK) || contains(b, "Location");
}
