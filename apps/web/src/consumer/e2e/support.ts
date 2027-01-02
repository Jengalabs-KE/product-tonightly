// Shared helpers for the consumer web flows.
import { expect, type Browser, type Page } from "@playwright/test";
import { buildWorld } from "@tonightly/fixtures";
import { readFileSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const API_LOG = process.env.E2E_API_LOG ?? join(tmpdir(), "tonightly-web-e2e-api.log");
export const API = process.env.E2E_API_URL ?? "http://127.0.0.1:5187";

/** A visitor who said yes to Tilly in this browser before (src/consumer/me/tillyAnswer.ts), so a question goes out at once. */
export const saidYesToTilly = (page: Page) => page.addInitScript(() => localStorage.setItem("tonightly.ask.visitor", "yes:c-ai-1"));

let world: ReturnType<typeof buildWorld> | null = null;
/** The made-up Nairobi the test database was built from (ids are stable). */
export function fixtures() {
  world ??= buildWorld();
  return world.tables;
}

/** A number in the reserved fake range, new for each run so per-number limits never bite. */
export function fakePhone(): string {
  return `+254000${String(Math.floor(Math.random() * 1_000_000)).padStart(6, "0")}`;
}

function logSize(): number {
  try {
    return statSync(API_LOG).size;
  } catch {
    return 0;
  }
}

/** The next sign-in code the mock SMS provider logs after `from` (a byte offset). */
async function codeAfter(from: number): Promise<string> {
  for (let i = 0; i < 50; i++) {
    const text = readFileSync(API_LOG).subarray(from).toString("utf8");
    for (const line of text.split("\n").reverse()) {
      if (!line.includes('"mock sms"')) continue;
      try {
        const m = /\b(\d{6})\b/.exec((JSON.parse(line) as { body?: string }).body ?? "");
        if (m) return m[1]!;
      } catch {
        // a line still being written
      }
    }
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error(`no sign-in code in ${API_LOG}`);
}

/** Signs in through the real screens with a fake number; names a new account. */
export async function signIn(page: Page, opts: { firstName: string; next?: string }): Promise<string> {
  const phone = fakePhone();
  await page.goto(`/sign-in${opts.next ? `?next=${encodeURIComponent(opts.next)}` : ""}`);
  await page.getByLabel("Mobile number").fill(phone);
  const from = logSize();
  await page.getByRole("button", { name: "Send code" }).click();
  await expect(page.getByRole("heading", { name: "Enter the code" })).toBeVisible();
  await page.getByLabel("Six-digit code").fill(await codeAfter(from));
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("heading", { name: "What should friends call you?" })).toBeVisible();
  await page.getByLabel("First name").fill(opts.firstName);
  await page.getByRole("checkbox", { name: /I agree to the terms of use/ }).check();
  await page.getByRole("button", { name: "Next", exact: true }).click();
  // Taste and food needs are optional: skip both.
  await expect(page.getByRole("heading", { name: "What do you like?" })).toBeVisible();
  await page.getByRole("button", { name: "Skip" }).click();
  await page.getByRole("button", { name: /^(Go to Today|Go on)$/ }).click();
  return phone;
}

export async function newPerson(browser: Browser, firstName: string, next?: string): Promise<Page> {
  const ctx = await browser.newContext({ locale: "en-KE", timezoneId: "Africa/Nairobi" });
  const page = await ctx.newPage();
  await signIn(page, { firstName, next });
  return page;
}

/** Throttles CPU and network like a low-end Android phone on 3G (Chromium only). */
export async function lowEnd(page: Page) {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
  await cdp.send("Network.enable");
  await cdp.send("Network.emulateNetworkConditions", { offline: false, latency: 150, downloadThroughput: (1.6 * 1024 * 1024) / 8, uploadThroughput: (750 * 1024) / 8 });
}
