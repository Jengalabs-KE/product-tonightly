/**
 * Handing the data zip over: the phone version (expo-file-system and expo-sharing faked) and the web
 * build's browser download. The cache copy on a phone never outlives the share sheet.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fileNameFrom } from "../data/caller";
import { fakeZip } from "./b17Fake";

const fs = vi.hoisted(() => {
  const files = new Map<string, Uint8Array>();
  const log: string[] = [];
  const fail = { write: false };
  class File {
    uri: string;
    constructor(dir: { uri: string }, name: string) {
      this.uri = `${dir.uri}${name}`;
    }
    get exists() {
      return files.has(this.uri);
    }
    create() {
      log.push(`create ${this.uri}`);
      files.set(this.uri, new Uint8Array());
    }
    async write(b: Uint8Array) {
      if (fail.write) throw new Error("disk full");
      log.push(`write ${b.length}`);
      files.set(this.uri, b);
    }
    delete() {
      log.push(`delete ${this.uri}`);
      files.delete(this.uri);
    }
  }
  return { files, log, fail, File, Paths: { cache: { uri: "file:///cache/" } } };
});
const sharing = vi.hoisted(() => ({
  isAvailableAsync: vi.fn(async () => true),
  shareAsync: vi.fn(async (_uri: string, _o?: unknown) => undefined),
}));

vi.mock("expo-file-system", () => ({ File: fs.File, Paths: fs.Paths }));
vi.mock("expo-sharing", () => sharing);

const FILE = { fileName: "plansy-data-2026-12-08.zip", bytes: fakeZip() };
const URI = "file:///cache/plansy-data-2026-12-08.zip";

beforeEach(() => {
  fs.files.clear();
  fs.log.length = 0;
  fs.fail.write = false;
  sharing.isAvailableAsync.mockClear().mockResolvedValue(true);
  sharing.shareAsync.mockReset().mockResolvedValue(undefined);
});

describe("on a phone", () => {
  it("writes the whole zip to the cache, opens the share sheet, then deletes the copy", async () => {
    const { saveExport } = await import("../data/saveExport.ts");
    let onDisk: Uint8Array | undefined;
    sharing.shareAsync.mockImplementation(async (uri: string) => {
      onDisk = fs.files.get(uri);
    });
    expect(await saveExport(FILE)).toBe("shared");
    expect(sharing.shareAsync).toHaveBeenCalledWith(URI, expect.objectContaining({ mimeType: "application/zip", UTI: "public.zip-archive" }));
    expect(onDisk).toEqual(FILE.bytes);
    expect(fs.files.size).toBe(0);
    expect(fs.log.at(-1)).toBe(`delete ${URI}`);
  });

  it("a write that fails shares nothing and leaves no copy", async () => {
    const { saveExport } = await import("../data/saveExport.ts");
    fs.fail.write = true;
    await expect(saveExport(FILE)).rejects.toThrow("disk full");
    expect(sharing.shareAsync).not.toHaveBeenCalled();
    expect(fs.files.size).toBe(0);
  });

  it("a share sheet that fails leaves no copy", async () => {
    const { saveExport } = await import("../data/saveExport.ts");
    sharing.shareAsync.mockRejectedValueOnce(new Error("closed"));
    await expect(saveExport(FILE)).rejects.toThrow("closed");
    expect(fs.files.size).toBe(0);
  });

  it("a phone with no share sheet writes nothing", async () => {
    const { saveExport } = await import("../data/saveExport.ts");
    sharing.isAvailableAsync.mockResolvedValueOnce(false);
    expect(await saveExport(FILE)).toBe("unavailable");
    expect(fs.log).toEqual([]);
  });
});

describe("in the web build", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it("starts the browser's download under the API's file name and lets the link go", async () => {
    vi.useFakeTimers();
    const { saveExport } = await import("../data/saveExport.web.ts");
    const create = vi.fn((_b: Blob) => "blob:http://localhost/1");
    const revoke = vi.fn();
    vi.stubGlobal("URL", Object.assign(globalThis.URL, { createObjectURL: create, revokeObjectURL: revoke }));
    const clicked: Array<{ href: string; download: string }> = [];
    const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) {
      clicked.push({ href: this.href, download: this.download });
    });
    expect(await saveExport(FILE)).toBe("shared");
    expect(clicked).toEqual([{ href: "blob:http://localhost/1", download: "plansy-data-2026-12-08.zip" }]);
    expect(create.mock.calls[0]![0].type).toBe("application/zip");
    expect(create.mock.calls[0]![0].size).toBe(FILE.bytes.length);
    expect(document.querySelector("a[download]")).toBeNull();
    vi.advanceTimersByTime(10_000);
    expect(revoke).toHaveBeenCalledWith("blob:http://localhost/1");
    click.mockRestore();
  });
});

describe("file name from the API", () => {
  it("keeps plain characters only, else a safe default", () => {
    expect(fileNameFrom('attachment; filename="plansy-data-2026-12-08.zip"', "plansy-data.zip")).toBe("plansy-data-2026-12-08.zip");
    expect(fileNameFrom('attachment; filename="../../etc/passwd"', "plansy-data.zip")).toBe("plansy-data.zip");
    expect(fileNameFrom('attachment; filename="../my data.zip"', "plansy-data.zip")).toBe("mydata.zip");
    expect(fileNameFrom('attachment; filename="..."', "plansy-data.zip")).toBe("plansy-data.zip");
    expect(fileNameFrom(null, "plansy-data.zip")).toBe("plansy-data.zip");
  });
});
