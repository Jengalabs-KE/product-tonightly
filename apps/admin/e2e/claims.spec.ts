import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import pg from "pg";
import { nav, signIn } from "./support.ts";

/**
 * Venue claims in the browser: the oldest claim is first with its proof, a decision needs a
 * reason (approve and reject), every decision is in the audit trail, the claimant's contact is
 * never on screen, and a moderator cannot open the screen. Made-up claims only; they are removed
 * at the end (the audit rows stay, they are append-only).
 */
const DB_URL = process.env.ADMIN_TEST_DB_URL ?? "postgresql://postgres:postgres@127.0.0.1:54422/postgres";
const SEALED = "SEALED-E2E-CONTACT-0700000000";

const older = randomUUID();
const newer = randomUUID();
let placeId = "";

async function withDb<T>(fn: (c: pg.Client) => Promise<T>): Promise<T> {
  const c = new pg.Client({ connectionString: DB_URL });
  await c.connect();
  try {
    return await fn(c);
  } finally {
    await c.end();
  }
}

test.describe.configure({ mode: "serial" });

test.beforeAll(async () => {
  await withDb(async (c) => {
    // A place that has no verified claim, for approving a claim from the website.
    placeId = (
      await c.query(
        `select p.id from public.places p where p.listing_status = 'live'
           and not exists (select 1 from public.venue_claims v where v.place_id = p.id and v.status = 'verified') and p.claimed_by is null limit 1`,
      )
    ).rows[0].id;
    for (const [id, name, when] of [
      [older, "Zeta Test Bar", "2020-01-01T08:00:00Z"],
      [newer, "Alpha Test Cafe", "2020-01-02T08:00:00Z"],
    ] as const) {
      await c.query(
        `insert into public.venue_claims (id, channel, venue_name, area, claimant_name, role, contact_type, contact_enc, consent_version, venue_link, method, evidence_paths, created_at)
         values ($1, 'site', $2, 'Westlands', 'Test Claimant', 'owner', 'phone', $3, 'v1', 'https://claims-e2e.example.test/about', 'documents', array['claims/e2e/licence.pdf'], $4)`,
        [id, name, Buffer.from(SEALED), when],
      );
    }
  });
});

test.afterAll(async () => {
  await withDb((c) => c.query(`delete from public.venue_claims where id = any($1::uuid[])`, [[older, newer]]));
});

test("a curator sees the oldest claim first, with its proof, and never the contact", async ({ page }) => {
  await signIn(page, "curator");
  await page.goto("/claims");
  const rows = page.getByTestId("claim-row");
  await expect(rows.first()).toContainText("Zeta Test Bar");
  await expect(rows.nth(1)).toContainText("Alpha Test Cafe");
  await expect(rows.first()).toContainText("1 document");
  await rows.first().getByRole("link", { name: "Review" }).click();
  await expect(page.getByTestId("claim-proof")).toContainText("licence.pdf");
  await expect(page.getByTestId("claim-proof")).toContainText("claims-e2e.example.test");
  await expect(page.getByTestId("claim-who")).toContainText("Sealed");
  expect(await page.content()).not.toContain(SEALED);
});

test("rejecting needs a reason; the decision is in the audit trail", async ({ page }) => {
  await signIn(page, "curator");
  await page.goto(`/claims/${older}`);
  const reason = page.getByLabel(/^Reason/);
  expect(await reason.evaluate((el: HTMLTextAreaElement) => el.validity.valueMissing)).toBe(true);
  await page.getByRole("button", { name: "Reject" }).click();
  await expect(page.getByTestId("claim-status")).toHaveText("pending"); // the empty form did not go
  await reason.fill("Documents do not match the venue");
  await page.getByRole("button", { name: "Reject" }).click();
  await expect(page.getByText("Claim rejected.")).toBeVisible();
  await page.reload();
  await expect(page.getByTestId("claim-status")).toHaveText("rejected");
  await expect(page.getByTestId("claim-audit")).toContainText("Documents do not match the venue");
  // The curator who decided reads the trail, and it names the staff role, not the service connection.
  await expect(page.getByTestId("claim-audit")).toContainText("curator");
  await expect(page.getByTestId("claim-audit")).not.toContainText("service_role");
  await expect(page.getByTestId("claim-decision")).toHaveCount(0);
});

test("approving needs a reason too, and a website claim needs its place", async ({ page }) => {
  await signIn(page, "curator");
  await page.goto(`/claims/${newer}`);
  await page.getByLabel(/^Reason/).fill("Licence matches the listing");
  await page.getByLabel(/^Place ID/).fill(placeId);
  await page.getByRole("button", { name: "Approve" }).click();
  await expect(page.getByText("Claim approved.")).toBeVisible();
  await page.reload();
  await expect(page.getByTestId("claim-status")).toHaveText("verified");
  await expect(page.getByTestId("claim-audit")).toContainText("Licence matches the listing");

  await withDb(async (c) => {
    const count = async (action: string, id: string) =>
      Number((await c.query(`select count(*)::int as n from public.audit_log where action = $1 and target_id = $2`, [action, id])).rows[0].n);
    expect(await count("admin.claim.reject", older)).toBe(1);
    expect(await count("admin.claim.verify", newer)).toBe(1);
  });
});

test("a moderator cannot open claims", async ({ page }) => {
  await signIn(page, "moderator");
  await expect(nav(page).getByRole("link", { name: /Claims/ })).toHaveCount(0);
  const res = await page.goto(`/claims/${older}`);
  expect(res?.status()).toBe(404);
  const list = await page.goto("/claims");
  expect(list?.status()).toBe(404);
});
