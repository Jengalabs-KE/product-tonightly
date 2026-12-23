/** Open minors of the WhatsApp gateway closed on 23 Dec 2026. Each test failed before its fix. */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { api, signIn, venueWithNumber, waEnv, type WaEnv } from "./wa-helpers";

let e: WaEnv;
beforeAll(async () => {
  e = await waEnv();
});
afterAll(async () => {
  await e.close();
});

async function claim(v: { placeId: string; digits: string }) {
  const owner = await signIn(e);
  const c = await api(owner, "POST", "/venue-claims", { placeId: v.placeId, method: "code", role: "owner", termsVersion: "v1", whatsappBookings: true });
  await e.say(v.digits, `CLAIM ${c.json.whatsappCode.code}`, { venueLine: true });
  return { ...v, owner };
}

describe("a venue claim and the number's own STOP", () => {
  it("the claim counts but the STOP stays, also after a restart; START turns booking requests on", async () => {
    const v = await venueWithNumber(e);
    await e.say(v.digits, "help");
    await e.say(v.digits, "STOP");
    const { owner } = await claim(v);
    const h = e.rt.gateway!.ctx.hasher.hash(v.digits);
    const stops = () => e.admin.sql`select 1 from public.whatsapp_optouts where phone_hash = ${h}`;
    expect(e.lastTo(v.digits)?.text).toContain("is confirmed");
    expect(await stops()).toHaveLength(1);
    const [row] = await e.admin.sql<{ optedOutAt: Date | null; offReason: string | null }[]>`
      select opted_out_at, off_reason from public.venue_messaging_optins where place_id = ${v.placeId}`;
    expect(row!.optedOutAt).not.toBeNull();
    expect(row!.offReason).toBe("stop");
    expect(await e.admin.sql`select 1 from public.whatsapp_consent_log where phone_hash = ${h} and granted and kind = 'venue_booking_requests'`).toHaveLength(0);
    expect((await api(owner, "GET", `/venues/${v.placeId}/whatsapp`)).json.whatsapp.state).toBe("stopped");
    await e.restart();
    await e.say(v.digits, "START", { venueLine: true });
    expect(await stops()).toHaveLength(0);
    expect((await api(owner, "GET", `/venues/${v.placeId}/whatsapp`)).json.whatsapp.state).toBe("on");
  });
});
