import { createHash } from "node:crypto";
import { expect, type Page } from "@playwright/test";

const MAIL = process.env.TONIGHTLY_MAIL_URL ?? "http://127.0.0.1:54424";

export const STAFF = {
  curator: "rehema@staff.tonightly.test",
  moderator: "tom@staff.tonightly.test",
  ops: "wairimu@staff.tonightly.test",
  founder: "jabari@staff.tonightly.test",
  member: "amani@staff.tonightly.test",
} as const;
export type Who = keyof typeof STAFF;

/**
 * The code a person types. The local email holds only the link, and the link's token is the sign-in service's
 * hash of the address and the code, so the six digits are found by trying them (about a second).
 */
export async function latestCode(email: string, since: number): Promise<string> {
  const token = await latestToken(email, since);
  for (let n = 0; n < 1_000_000; n++) {
    const code = String(n).padStart(6, "0");
    if (createHash("sha224").update(email + code).digest("hex") === token) return code;
  }
  throw new Error("the link's token is not made from a six-digit code");
}

/** The newest sign-in email for an address that arrived after `since`, from the local inbox. */
async function latestToken(email: string, since: number): Promise<string> {
  for (let i = 0; i < 40; i++) {
    const res = await fetch(`${MAIL}/api/v1/search?query=${encodeURIComponent(`to:${email}`)}&limit=5`);
    const body = (await res.json()) as { messages: { ID: string; Created: string }[] };
    const fresh = body.messages.find((m) => new Date(m.Created).getTime() >= since - 2_000);
    if (fresh) {
      const msg = (await (await fetch(`${MAIL}/api/v1/message/${fresh.ID}`)).json()) as { Text: string; HTML: string };
      const m = /[?&]token=([A-Za-z0-9_-]+)/.exec(`${msg.Text} ${msg.HTML}`);
      if (m?.[1]) return m[1];
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`no sign-in email for ${email}`);
}

/**
 * Signs in through the real form: asks for the email, then follows the link from the email to
 * the console's own link route (what a staff member does when they click it).
 */
export async function signIn(page: Page, who: Who | { email: string }): Promise<void> {
  const email = typeof who === "string" ? STAFF[who] : who.email;
  await page.context().clearCookies();
  await page.goto("/sign-in");
  await page.getByLabel("Work email").fill(email);
  const since = Date.now();
  await page.getByRole("button", { name: "Send me a code" }).click();
  await expect(page.getByText("an email is on its way")).toBeVisible();
  const token = await latestToken(email, since);
  await page.goto(`/sign-in/link?token_hash=${token}&type=magiclink`);
  await page.waitForLoadState("networkidle");
}

export const nav = (page: Page) => page.getByRole("navigation", { name: "Screens" });
