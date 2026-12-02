/**
 * p1wire fix1: checks that need no database. The shipped build holds the notify drain; the phone's
 * upload request matches the contract; Storage read links are signed and never throw.
 */
import { CreateUploadBody, routes } from "@tonightly/contracts";
import { build } from "esbuild";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { ENTRIES } from "../scripts/entries.mjs";
import { notifyJobHandlers } from "../src/modules/system/notify";
import { MemoryUploadSigner, SupabaseUploadSigner, signedRead } from "../src/modules/system/uploads";
import { MockPush } from "../src/modules/whatsapp/notify-lib";
import type { Deps } from "../src/deps";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

describe("the shipped build runs the notify drain", () => {
  it("`start` runs dist/server.js, and dist/server.js is built from server-main.ts", () => {
    const pkg = JSON.parse(readFileSync(join(root, "package.json"), "utf8")) as { scripts: Record<string, string> };
    expect(pkg.scripts.start).toBe("node dist/server.js");
    expect(ENTRIES.server).toBe("src/server-main.ts");
    expect(ENTRIES.worker).toBe("src/worker.ts");
  });

  it("the built dist/server.js contains the notify.drain handler and the worker that runs it", async () => {
    const out = await build({
      entryPoints: Object.fromEntries(Object.entries(ENTRIES).map(([k, v]) => [k, join(root, v)])),
      outdir: join(root, "dist-test"), write: false, bundle: true, platform: "node", target: "node22", format: "esm", packages: "bundle",
      external: ["postgres", "hono", "@hono/node-server", "jose", "zod"], logLevel: "silent",
    });
    const server = out.outputFiles.find((f) => f.path.endsWith("server.js"))!.text;
    expect(server).toContain("notify.drain");
    expect(server).toContain("notifyWorker");
  });

  it("the notify handler table holds notify.drain", () => {
    const handlers = notifyJobHandlers({ db: {}, log: { info() {}, error() {} }, config: {} } as unknown as Deps, new MockPush());
    expect(Object.keys(handlers)).toContain("notify.drain");
  });
});

describe("the upload route matches the phone", () => {
  it("serves POST /me/uploads and accepts the phone's exact body", () => {
    expect(routes.createUploadLink.path).toBe("/me/uploads");
    for (const purpose of ["take_photo", "profile_photo", "take_voice"]) {
      expect(CreateUploadBody.safeParse({ purpose, contentType: "image/jpeg", bytes: 245_000 }).success).toBe(true);
    }
    expect(CreateUploadBody.safeParse({ kind: "take_photo", contentType: "image/jpeg" }).success).toBe(false);
  });
});

describe("signed read links", () => {
  const path = "11111111-1111-4111-8111-111111111111/22222222-2222-4222-8222-222222222222.jpg";

  it("asks Storage to sign the object and returns an absolute, short-lived link", async () => {
    const calls: { url: string; body: string }[] = [];
    const f = (async (url: string, init: RequestInit) => {
      calls.push({ url, body: String(init.body) });
      return new Response(JSON.stringify({ signedURL: `/object/sign/takes/${path}?token=abc` }), { status: 200 });
    }) as unknown as typeof fetch;
    const link = await new SupabaseUploadSigner("http://storage.local", "service-key", f).signRead("takes", path, 3600);
    expect(link).toBe(`http://storage.local/storage/v1/object/sign/takes/${path}?token=abc`);
    expect(calls[0]).toEqual({ url: `http://storage.local/storage/v1/object/sign/takes/${path}`, body: '{"expiresIn":3600}' });
  });

  it("signedRead gives null with no Storage, a path that is not a user folder, or a Storage failure", async () => {
    const mem = new MemoryUploadSigner();
    expect(await signedRead(mem, "takes", path)).toContain("/object/sign/takes/");
    expect(await signedRead(null, "takes", path)).toBeNull();
    expect(await signedRead(mem, "takes", "../x.jpg")).toBeNull();
    expect(await signedRead(mem, "takes", "https://elsewhere/x.jpg")).toBeNull();
    const failing = { signUpload: async () => ({ url: "", expiresAt: new Date() }), signRead: async () => { throw new Error("down"); } };
    expect(await signedRead(failing, "takes", path)).toBeNull();
  });
});
