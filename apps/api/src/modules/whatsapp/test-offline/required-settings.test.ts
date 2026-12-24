/** Settings are required, no defaults. Needs no database: the API is started for real and answers without one. */
import { type ChildProcess, spawn } from "node:child_process";
import { readdirSync, readFileSync } from "node:fs";
import { createServer } from "node:net";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it } from "vitest";
import type { Config } from "../../../config";
import { WA_TEST_KEYS } from "../../../../test/wa-keys";
import { loadWhatsappConfig } from "../config";
import { testConfig } from "../lib";

const API_DIR = fileURLToPath(new URL("../../../../", import.meta.url));
const ROOT = fileURLToPath(new URL("../../../../../../", import.meta.url));
const PEPPER = "WA_PHONE_HASH_PEPPER";
const VAULT = "WA_CONTACT_VAULT_KEY";

const running: ChildProcess[] = [];
afterEach(async () => {
  for (const c of running.splice(0)) {
    if (c.exitCode !== null || c.signalCode !== null) continue;
    const gone = new Promise((r) => c.once("exit", r));
    c.kill("SIGKILL");
    await gone;
  }
});

/** A free port in the range the repository allows. */
async function freePort(): Promise<number> {
  for (let port = 5189; port >= 5180; port--) {
    const ok = await new Promise<boolean>((r) => {
      const s = createServer();
      s.once("error", () => r(false));
      s.listen(port, "127.0.0.1", () => s.close(() => r(true)));
    });
    if (ok) return port;
  }
  throw new Error("no free port in 5180-5189");
}

/** Starts src/server-main.ts, the file staging runs. Resolves when it listens or when it has stopped. */
async function startApi(env: Record<string, string>): Promise<{ url: string; out: string; code: number | null }> {
  const port = await freePort();
  const child = spawn(process.execPath, ["--import", "tsx", "src/server-main.ts"], {
    cwd: API_DIR,
    // Only what is named here: a setting in the shell can't change the result.
    env: {
      PATH: process.env.PATH ?? "", TONIGHTLY_ENV: "staging", API_PORT: String(port), NOTIFY_WORKER: "0", TRUST_PROXY: "1",
      SUPABASE_JWT_SECRET: "j".repeat(40), API_HASH_KEY: "h".repeat(40), DATABASE_URL: "postgresql://nobody@127.0.0.1:1/none", ...env,
    },
  });
  running.push(child);
  let out = "";
  return new Promise((resolve) => {
    const read = (b: Buffer) => {
      out += b.toString();
      if (out.includes("api listening")) resolve({ url: `http://127.0.0.1:${port}`, out, code: null });
    };
    child.stdout!.on("data", read);
    child.stderr!.on("data", read);
    child.once("close", (code) => resolve({ url: "", out, code }));
  });
}

describe("the API with WA_WITH_API=1", () => {
  // As staging sets it: the routes are mounted, WhatsApp itself is off.
  const on = { WA_WITH_API: "1", WA_ENABLED: "0" };

  it.each([PEPPER, VAULT] as const)("does not start without %s, and names it", async (missing) => {
    const other = missing === PEPPER ? VAULT : PEPPER;
    for (const empty of [{}, { [missing]: "" }, { [missing]: "  " }]) {
      const r = await startApi({ ...on, [other]: WA_TEST_KEYS[other], ...empty });
      expect(r.code, r.out).toBe(1);
      expect(r.out).toContain(`refusing to start WhatsApp: set ${missing}`);
      expect(r.out).not.toContain(WA_TEST_KEYS[other]);
    }
  });

  it("names both when both are missing", async () => {
    const r = await startApi(on);
    expect(r.code, r.out).toBe(1);
    expect(r.out).toContain(`set ${PEPPER}, ${VAULT}`);
  });

  it("starts with both, and the venue claim route is there", async () => {
    const r = await startApi({ ...on, ...WA_TEST_KEYS });
    expect(r.code, r.out).toBeNull();
    expect((await fetch(`${r.url}/venue-claims`, { method: "POST" })).status).toBe(401);
    expect((await fetch(`${r.url}/staff/venue-claims`)).status).toBe(401);
  });
});

describe("the API with WA_WITH_API not set", () => {
  // The first has none of the WhatsApp settings at all; the others as compose hands them over, empty.
  const empty = { WA_ENABLED: "0", [PEPPER]: "", [VAULT]: "" };
  it.each<Record<string, string>>([{}, { ...empty, WA_WITH_API: "" }, { ...empty, WA_WITH_API: "0" }])("starts with neither setting: %o", async (env) => {
    const r = await startApi(env);
    expect(r.code, r.out).toBeNull();
    // The API answers, with what the venue pages read; the rest of WhatsApp is not there. That the pages are
    // told "not open" needs a database: test/runtime.test.ts.
    expect((await fetch(`${r.url}/me`)).status).toBe(401);
    expect((await fetch(`${r.url}/venue-claims`, { method: "POST" })).status).toBe(401);
    expect((await fetch(`${r.url}/me/venue-claims`)).status).toBe(401);
    expect((await fetch(`${r.url}/staff/venue-claims`)).status).toBe(404);
    expect((await fetch(`${r.url}/webhooks/whatsapp`)).status).toBe(404);
  });
});

describe("no value of our own", () => {
  const load = (env: Config["env"], e: Record<string, string>) => () => loadWhatsappConfig({ env, port: 5181 } as unknown as Config, e);

  it.each(["local", "test", "staging", "production"] as const)("both are required in %s, with WhatsApp on or off", (env) => {
    for (const WA_ENABLED of ["0", "1"]) {
      expect(load(env, { WA_ENABLED, [VAULT]: WA_TEST_KEYS[VAULT] })).toThrow(`set ${PEPPER}`);
      expect(load(env, { WA_ENABLED, [PEPPER]: WA_TEST_KEYS[PEPPER] })).toThrow(`set ${VAULT}`);
    }
  });

  it("a value that is too short or not random is refused, with WhatsApp off too", () => {
    const e = { WA_ENABLED: "0", ...WA_TEST_KEYS };
    expect(load("staging", e)).not.toThrow();
    expect(load("staging", { ...e, [PEPPER]: "p".repeat(31) })).toThrow(PEPPER);
    expect(load("staging", { ...e, [PEPPER]: "p".repeat(64) })).toThrow(PEPPER);
    for (const bad of ["abc", "0".repeat(64), "z".repeat(64), `${WA_TEST_KEYS[VAULT]}00`]) expect(load("staging", { ...e, [VAULT]: bad }), bad).toThrow(VAULT);
  });

  it("the gateway's made-up settings hold neither", () => {
    expect(testConfig()).not.toHaveProperty("phoneHashPepper");
    expect(testConfig()).not.toHaveProperty("contactVaultKey");
  });

  it("no file outside a test folder gives either a value", () => {
    const TEST_DIR = /(^|\/)(test|test-offline|_e2e|e2e|node_modules|dist|\.next|\.turbo)(\/|$)/;
    const files = ["apps/api", "apps/web", "services/whatsapp", "infra"].flatMap((d) =>
      readdirSync(join(ROOT, d), { recursive: true, withFileTypes: true })
        .filter((f) => f.isFile() && /\.(ts|tsx|js|mjs|sh|ya?ml|example|Dockerfile)$/.test(f.name))
        .map((f) => join(f.parentPath, f.name).slice(ROOT.length)))
      .filter((f) => !TEST_DIR.test(f));
    expect(files).toContain("infra/staging/compose.yaml");
    // A quoted or typed value straight after the name, or after ?? or || on the same line.
    const NAME = String.raw`(?:phoneHashPepper|contactVaultKey|(?:WA_)?PHONE_HASH_PEPPER|(?:WA_)?CONTACT_VAULT_KEY)["']?\]?`;
    const VALUE = [new RegExp(String.raw`${NAME}\s*[:=]\s*["'\x60][^"'\x60]`), new RegExp(String.raw`${NAME}.*(?:\?\?|\|\|)=?\s*["'\x60]`), new RegExp(String.raw`^\s*${NAME}=[^\s$]`), /:-[^}]+\}.*$/];
    const found = files.flatMap((f) => readFileSync(join(ROOT, f), "utf8").split("\n")
      .filter((l) => new RegExp(NAME).test(l) && VALUE.some((v) => v.test(l))).map((l) => `${f}: ${l.trim()}`));
    expect(found).toEqual([]);
  });
});
