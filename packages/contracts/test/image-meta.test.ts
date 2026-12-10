/** pt41: no shared photo keeps its location. Fixture files carry made-up GPS tags; the strip takes them out. */
import { describe, expect, it } from "vitest";
import { ImageMetaError, sniffImage, stripImageMeta } from "../src/image-meta";
import { contains, hasLocation, jpegWithGps, pngWithGps, webpWithGps } from "./image-fixtures";

describe("stripImageMeta", () => {
  it("a JPEG loses EXIF with GPS, XMP, MPF, the comment, the hidden block between scans and the trailer; the picture stays", () => {
    const src = jpegWithGps();
    expect(hasLocation(src)).toBe(true);
    const { bytes, removed } = stripImageMeta(src);
    expect(hasLocation(bytes)).toBe(false);
    expect(removed).toEqual(["APP1", "APP1", "APP2", "COM", "APP1", "trailer"]);
    expect(contains(bytes, "made-up camera note")).toBe(false);
    expect(contains(bytes, "MPF")).toBe(false);
    // What draws the picture is all still there, in order.
    expect(contains(bytes, "JFIF")).toBe(true);
    expect(contains(bytes, "ICC_PROFILE")).toBe(true);
    expect(contains(bytes, [0x12, 0x34, 0xff, 0x00, 0x56, 0xff, 0xd0, 0x78])).toBe(true);
    expect(contains(bytes, [0x9a, 0xbc, 0xff, 0xd9])).toBe(true);
    expect([...bytes.slice(0, 2)]).toEqual([0xff, 0xd8]);
    expect([...bytes.slice(-2)]).toEqual([0xff, 0xd9]);
    expect(sniffImage(bytes)).toBe("image/jpeg");
    // Stripping again finds nothing more.
    expect(stripImageMeta(bytes).removed).toEqual([]);
  });

  it("a PNG loses eXIf, the text location and the time; gamma and the picture stay", () => {
    const { bytes, removed } = stripImageMeta(pngWithGps());
    expect(removed).toEqual(["eXIf", "tEXt", "tIME"]);
    expect(hasLocation(bytes)).toBe(false);
    for (const k of ["IHDR", "gAMA", "IDAT", "IEND"]) expect(contains(bytes, k)).toBe(true);
    expect(sniffImage(bytes)).toBe("image/png");
  });

  it("a WebP loses its EXIF and XMP chunks, their flags, and the RIFF size is right", () => {
    const { bytes, removed } = stripImageMeta(webpWithGps());
    expect(removed).toEqual(["EXIF", "XMP"]);
    expect(hasLocation(bytes)).toBe(false);
    const size = bytes[4]! | (bytes[5]! << 8) | (bytes[6]! << 16) | (bytes[7]! << 24);
    expect(size + 8).toBe(bytes.length);
    // VP8X flags byte: EXIF (0x08) and XMP (0x04) are off.
    expect(bytes[20]! & 0x0c).toBe(0);
    expect(contains(bytes, "VP8 ")).toBe(true);
  });

  it("a clean file comes back as it was", () => {
    const clean = stripImageMeta(jpegWithGps()).bytes;
    const again = stripImageMeta(clean);
    expect(again.bytes).toBe(clean);
  });

  it("refuses what is not a jpg, png or webp, and damaged files", () => {
    expect(sniffImage(new TextEncoder().encode("GIF89a......"))).toBeNull();
    expect(() => stripImageMeta(new TextEncoder().encode("GIF89a......"))).toThrow(ImageMetaError);
    const cut = jpegWithGps().slice(0, 40);
    expect(() => stripImageMeta(cut)).toThrow(ImageMetaError);
    const png = pngWithGps();
    expect(() => stripImageMeta(png.slice(0, png.length - 12))).toThrow(ImageMetaError);
  });
});
