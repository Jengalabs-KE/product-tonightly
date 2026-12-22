/**
 * The made-up people of one journey: each gets their own browser, so an account holder, a second
 * friend and a browser guest never share a session. Nothing may leave this machine: any request to
 * another host is answered with a blank page and written down.
 */
import { randomInt } from "node:crypto";
import { readFileSync } from "node:fs";
import { test as base, type Browser, type BrowserContext, type Page } from "@playwright/test";
import { API, SMS_FILE, WEB } from "./env";

export interface Person {
  name: string;
  page: Page;
  context: BrowserContext;
  /** Account holders only: a made-up Kenyan number, and the signed-in token once seen. */
  phone?: string;
  token?: string;
}

export class Crowd {
  /** Every address a browser asked for outside this machine. */
  readonly external: string[] = [];
  private readonly contexts: BrowserContext[] = [];

  constructor(private readonly browser: Browser) {}

  async account(name: string): Promise<Person> {
    const person = await this.open(name);
    person.phone = `+254000${String(randomInt(1_000_000)).padStart(6, "0")}`;
    person.page.on("request", (r) => {
      const auth = r.headers()["authorization"];
      if (r.url().startsWith(API) && auth?.startsWith("Bearer ")) person.token = auth.slice(7);
    });
    return person;
  }

  /** A friend who only ever has the link. */
  async guest(name: string): Promise<Person> {
    return this.open(name, { "x-forwarded-for": `10.${randomInt(256)}.${randomInt(256)}.${randomInt(1, 255)}` });
  }

  private async open(name: string, headers?: Record<string, string>): Promise<Person> {
    const context = await this.browser.newContext({
      baseURL: WEB,
      locale: "en-KE",
      timezoneId: "Africa/Nairobi",
      viewport: { width: 390, height: 844 },
      ...(headers ? { extraHTTPHeaders: headers } : {}),
    });
    this.contexts.push(context);
    await context.route(
      (url) => url.protocol.startsWith("http") && url.hostname !== "127.0.0.1",
      (route) => {
        this.external.push(route.request().url());
        return route.fulfill({ status: 200, contentType: "text/html", body: "<title>Not sent: test</title>" });
      },
    );
    const page = await context.newPage();
    return { name, page, context };
  }

  async close(): Promise<void> {
    await Promise.all(this.contexts.map((c) => c.close()));
  }
}

/** The six-digit code the test sender "texted" to this made-up number. */
export async function codeFor(phone: string): Promise<string> {
  const until = Date.now() + 15_000;
  while (Date.now() < until) {
    let lines: string[] = [];
    try {
      lines = readFileSync(SMS_FILE, "utf8").trim().split("\n");
    } catch {
      /* nothing sent yet */
    }
    const hit = lines.reverse().map((l) => JSON.parse(l) as { to: string; code?: string }).find((m) => m.to === phone && m.code);
    if (hit?.code) return hit.code;
    await new Promise((r) => setTimeout(r, 150));
  }
  throw new Error("no sign-in code reached the test sender");
}

export const test = base.extend<{ crowd: Crowd }>({
  crowd: async ({ browser }, provide) => {
    const crowd = new Crowd(browser);
    await provide(crowd);
    await crowd.close();
  },
});
export { expect } from "@playwright/test";
