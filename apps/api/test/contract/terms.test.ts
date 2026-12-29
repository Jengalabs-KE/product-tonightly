/** pxterms: the record of agreeing to the terms, and who is asked at sign-in. */
import { RecordTermsBody, routes, TERMS_VERSIONS } from "@tonightly/contracts";
import { readFileSync } from "node:fs";
import { inflateRawSync } from "node:zlib";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { caller, expectApiError, fakePhone, signIn, testEnv, type TestEnv } from "../helpers";

let env: TestEnv;
beforeAll(async () => void (env = await testEnv()));
afterAll(() => env.close());
beforeEach(() => env.admin.sql`delete from public.rate_limits`.then(() => undefined));

const TOU = { document: "terms_of_use", version: "TOU-1" } as const;
const rowsOf = (userId: string) => env.admin.sql<{ document: string; version: string; createdAt: Date }[]>`
  select document, version, created_at from public.terms_records where user_id = ${userId} order by document`;
/** The same number signs in again (the wait between codes is skipped). */
async function again(phone: string, guest?: string) {
  await env.admin.sql`delete from public.rate_limits`;
  return signIn(env, { phone, guest });
}

describe("recording", () => {
  it("keeps account, document, version and the server's time; a repeat adds nothing and says the first time", async () => {
    const a = await signIn(env);
    const before = Date.now();
    const { record } = await a.client.call("recordTerms", { body: TOU });
    expect(record).toMatchObject(TOU);
    expect(Math.abs(Date.parse(record.at) - before)).toBeLessThan(10_000);
    // Two at once (two tabs), and one later.
    const more = await Promise.all([1, 2, 3].map(() => a.client.call("recordTerms", { body: TOU })));
    for (const m of more) expect(m.record).toEqual(record);
    await a.client.call("recordTerms", { body: { document: "privacy_notice", version: "PN-1" } });
    expect((await rowsOf(a.userId)).map((r) => `${r.document} ${r.version}`)).toEqual(["privacy_notice PN-1", "terms_of_use TOU-1"]);
  });

  it("first answers sent at the same moment still make one record", async () => {
    const a = await signIn(env);
    await Promise.all([1, 2, 3, 4].map(() => a.client.call("recordTerms", { body: TOU })));
    expect(await rowsOf(a.userId)).toHaveLength(1);
  });

  it("refuses a time from the caller, an unknown version or document, the signed out and a web guest", async () => {
    const a = await signIn(env);
    for (const body of [{ ...TOU, at: "2020-01-01T00:00:00Z" }, { ...TOU, userId: a.userId }, { ...TOU, version: "TOU-99" }, { document: "terms_of_use", version: "PN-1" }, { document: "other", version: "TOU-1" }, {}])
      expect((await a.raw("POST", "/me/terms", body)).status, JSON.stringify(body)).toBe(400);
    expect((await caller(env).raw("POST", "/me/terms", TOU)).status).toBe(401);
    const g = await signIn(env, { guest: "Wanjiru" });
    await expectApiError(g.client.call("recordTerms", { body: TOU }), 403, "guest_not_allowed");
    expect([...(await rowsOf(a.userId)), ...(await rowsOf(g.userId))]).toEqual([]);
  });

  it("the versions it knows include the ones in the documents people read", () => {
    const mark = (f: string) => /\*\*Version:\*\* \[([^\]]+)\]/.exec(readFileSync(new URL(`../../../../docs/legal/${f}`, import.meta.url), "utf8"))![1]!;
    expect(TERMS_VERSIONS.terms_of_use).toContain(mark("02-terms-of-use.md"));
    expect(TERMS_VERSIONS.privacy_notice).toContain(mark("01-privacy-notice.md"));
    expect(RecordTermsBody.safeParse(TOU).success).toBe(true);
  });
});

describe("reading your own record", () => {
  it("says yes or no and which version, and nothing more", async () => {
    const a = await signIn(env);
    const read = async () => (await a.raw("GET", "/me/terms")).json();
    expect(await a.client.call("getMyTerms")).toEqual({ agreed: false, version: null });
    // The notice alone is not the terms.
    await a.client.call("recordTerms", { body: { document: "privacy_notice", version: "PN-1" } });
    expect(await read()).toEqual({ agreed: false, version: null });
    await a.client.call("recordTerms", { body: TOU });
    expect(await read()).toEqual({ agreed: true, version: "TOU-1" });
    // Asking records nothing.
    expect(await rowsOf(a.userId)).toHaveLength(2);
  });

  it("names the newest version on record", async () => {
    const a = await signIn(env);
    await a.client.call("recordTerms", { body: TOU });
    await env.admin.sql`insert into public.terms_records (user_id, document, version) values (${a.userId}, 'terms_of_use', 'TOU-2')`;
    expect(await a.client.call("getMyTerms")).toEqual({ agreed: true, version: "TOU-2" });
  });

  it("never says anything about somebody else, whatever is asked", async () => {
    const [a, b] = [await signIn(env), await signIn(env)];
    await a.client.call("recordTerms", { body: TOU });
    for (const path of ["/me/terms", `/me/terms?userId=${a.userId}`, `/me/terms?user_id=${a.userId}`]) {
      const res = await b.raw("GET", path);
      if (res.status === 200) expect(await res.json(), path).toEqual({ agreed: false, version: null });
      else expect(res.status, path).toBe(400);
    }
  });

  it("refuses the signed out, a web guest, a sign-in that has ended and an account waiting to be deleted", async () => {
    expect((await caller(env).raw("GET", "/me/terms")).status).toBe(401);
    const g = await signIn(env, { guest: "Wanjiru" });
    await expectApiError(g.client.call("getMyTerms"), 403, "guest_not_allowed");
    const a = await signIn(env);
    await a.client.call("recordTerms", { body: TOU });
    await a.client.call("signOut");
    expect((await a.raw("GET", "/me/terms")).status).toBe(401);
    const b = await signIn(env);
    await env.admin.sql`update public.users set deleted_at = now() + interval '7 days' where id = ${b.userId}`;
    expect((await b.raw("GET", "/me/terms")).status).toBe(401);
  });
});

describe("who is asked", () => {
  it("an account with no record at each sign-in until there is one, never at a refresh", async () => {
    const a = await signIn(env);
    expect(a.session.askTerms).toBe(true);
    const renewed = await a.client.call("refresh", { body: { refreshToken: a.session.refreshToken } });
    expect(renewed).not.toHaveProperty("askTerms");
    // The notice alone is not the terms.
    a.token = renewed.accessToken;
    await a.client.call("recordTerms", { body: { document: "privacy_notice", version: "PN-1" } });
    const b = await again(a.phone!);
    expect(b.session.askTerms).toBe(true);
    await b.client.call("recordTerms", { body: TOU });
    const c = await again(a.phone!);
    expect(c.userId).toBe(a.userId);
    expect(c.session.askTerms).toBe(false);
  });

  it("a web guest is not asked; once a full account, they are", async () => {
    const phone = fakePhone();
    const g = await signIn(env, { phone, guest: "Wanjiru" });
    expect(g.session).not.toHaveProperty("askTerms");
    const m = await again(phone);
    expect(m.userId).toBe(g.userId);
    expect(m.session.askTerms).toBe(true);
  });

  it("an installed app from before reads the same answer: the new field is an extra it does not know", async () => {
    const a = await signIn(env);
    const old = routes.otpVerify.response.omit({ askTerms: true });
    expect(old.parse(a.session)).toMatchObject({ sessionId: a.session.sessionId, user: { id: a.userId } });
    // One that knows the field asks when it is true, and only then: "there is a record", now said in words, asks nobody.
    await a.client.call("recordTerms", { body: TOU });
    const b = await again(a.phone!);
    expect(b.session.askTerms ? "asked" : "goes on").toBe("goes on");
    // It never sends a record, and everything else goes on working.
    expect((await a.client.call("updateMe", { body: { firstName: "Amani" } })).firstName).toBe("Amani");
  });
});

describe("the person's rights", () => {
  it("the record is in the download, and stays as a bare ID when the account is deleted", async () => {
    const a = await signIn(env);
    await a.client.call("recordTerms", { body: TOU });
    const zip = Buffer.from(await (await a.raw("GET", "/me/data-export")).arrayBuffer());
    // data.json: the second entry of the central directory.
    const texts: string[] = [];
    for (let p = zip.readUInt32LE(zip.lastIndexOf(Buffer.from([0x50, 0x4b, 5, 6])) + 16); zip.readUInt32LE(p) === 0x02014b50; p += 46 + zip.readUInt16LE(p + 28) + zip.readUInt16LE(p + 30) + zip.readUInt16LE(p + 32)) {
      const at = zip.readUInt32LE(p + 42);
      const from = at + 30 + zip.readUInt16LE(at + 26) + zip.readUInt16LE(at + 28);
      const raw = zip.subarray(from, from + zip.readUInt32LE(p + 20));
      texts.push((zip.readUInt16LE(p + 10) === 8 ? inflateRawSync(raw) : raw).toString("utf8"));
    }
    const doc = JSON.parse(texts[1]!) as { tables: Record<string, unknown[]> };
    expect(doc.tables["terms_records.user_id"]).toMatchObject([{ user_id: a.userId, ...TOU }]);
    await env.admin.sql`select private.delete_account(${a.userId}, false)`;
    expect(await rowsOf(a.userId)).toHaveLength(1);
  });
});
