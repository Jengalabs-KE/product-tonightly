// Hostile-input tests for the image stripper (pt41 fix1): a file must be refused or stripped quickly, never hang.
import { describe, expect, it } from "vitest";
import { ImageMetaError, stripImageMeta } from "../src/image-meta";
import { jpegWithGps, pngWithGps, webpWithGps } from "./image-fixtures";

const ascii = (s: string) => [...s].map((c) => c.charCodeAt(0));

describe("stripImageMeta on hostile files", () => {
  it("refuses the 24-byte webp whose chunk length has the top bit set", () => {
    const file = new Uint8Array([
      ...ascii("RIFF"), 0x10, 0x00, 0x00, 0x00, ...ascii("WEBP"),
      ...ascii("VP8 "), 0xf8, 0xff, 0xff, 0xff, 0, 0, 0, 0,
    ]);
    expect(file.length).toBe(24);
    const t = Date.now();
    expect(() => stripImageMeta(file)).toThrow(ImageMetaError);
    expect(Date.now() - t).toBeLessThan(1000);
  });

  it("refuses a webp whose RIFF size has the top bit set", () => {
    const file = new Uint8Array([...ascii("RIFF"), 0xff, 0xff, 0xff, 0xff, ...ascii("WEBP"), ...ascii("VP8 "), 0, 0, 0, 0]);
    expect(() => stripImageMeta(file)).toThrow(ImageMetaError);
  });

  it("random byte changes never crash or hang", () => {
    let seed = 41;
    const rand = () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 2 ** 32;
    };
    for (const make of [jpegWithGps, pngWithGps, webpWithGps]) {
      for (let n = 0; n < 300; n++) {
        const b = make().slice();
        const flips = 1 + Math.floor(rand() * 4);
        for (let k = 0; k < flips; k++) b[Math.floor(rand() * b.length)] = Math.floor(rand() * 256);
        const cut = rand() < 0.3 ? b.slice(0, Math.floor(rand() * b.length)) : b;
        try {
          stripImageMeta(cut);
        } catch (e) {
          expect(e).toBeInstanceOf(ImageMetaError);
        }
      }
    }
  });
});
