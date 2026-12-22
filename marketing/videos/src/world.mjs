/**
 * The made-up world the videos are filmed in: six made-up people, three made-up "(demo)" places and
 * the plans between them, all put in through the real API on this computer.
 *
 * Names follow docs/marketing/CONTENT-CALENDAR-2026-12-22.md. Phone numbers are in the reserved fake
 * range (+254 000 ...), which reaches nobody. SQL adds the places only: the API has no route for that.
 */
import { execFileSync } from "node:child_process";
import { randomInt, randomUUID } from "node:crypto";

export const APP = process.env.VIDEO_APP_URL ?? "http://127.0.0.1:5182";
export const WEB = process.env.VIDEO_WEB_URL ?? "http://127.0.0.1:5183";
const DB = "plansy_videos_test";
const HOUR = 3600_000;
const DAY = 24 * HOUR;

/**
 * "hospitality", not "food": the app draws a food place with half-full glasses on the table, which could be
 * taken for alcohol. The hospitality drawing is a breakfast table with orange juice.
 */
/** The same ids every run, so the drawings (picked from the id) never change between runs. */
export const PLACES = [
  { id: "7a000000-0000-4000-8000-000000000001", name: "The Tin Giraffe (demo)", category: "hospitality", sub: "Kenyan", price: 1800, address: "Demo Lane 1, Nairobi" },
  { id: "7a000000-0000-4000-8000-000000000002", name: "Mango Steps (demo)", category: "hospitality", sub: "Swahili", price: 1500, address: "Demo Lane 2, Nairobi" },
  { id: "7a000000-0000-4000-8000-000000000003", name: "Blue Kettle Yard (demo)", category: "hospitality", sub: "Cafe", price: 1200, address: "Demo Lane 3, Nairobi" },
];

/**
 * The Friday of the plan: the first one at least two weeks away, so the server always has time for a
 * vote, whatever day the videos are made. The screens' own clock is set to the days around it.
 */
export function calendar(now = Date.now()) {
  const nairobi = new Date(now + 3 * HOUR + 14 * DAY);
  const add = (5 - nairobi.getUTCDay() + 7) % 7;
  const friday = new Date(nairobi.getTime() + add * DAY).toISOString().slice(0, 10);
  const at = (hhmm, days = 0) => new Date(Date.parse(`${friday}T${hhmm}:00+03:00`) + days * DAY);
  return { friday, at, wednesdayLunch: at("12:40", -2), start: at("19:30"), end: at("22:00") };
}

export function psql(sql) {
  return execFileSync("docker", ["exec", "-i", "supabase_db_tonightly", "psql", "-X", "-q", "-tA", "-v", "ON_ERROR_STOP=1", "-U", "postgres", "-d", DB], { input: sql, encoding: "utf8" });
}

export async function api(path, { method = "GET", body, token, guest } = {}) {
  const r = await fetch(`${APP}/api${path}`, {
    method,
    headers: { "content-type": "application/json", "x-device-id": "plansy-videos", ...(token ? { authorization: `Bearer ${token}` } : {}), ...(guest ? { "x-guest-token": guest } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(`${method} ${path}: ${r.status} ${JSON.stringify(j).slice(0, 400)}`), { status: r.status, retry: j?.error?.details?.retryAfterSeconds ?? j?.error?.retryAfterSeconds });
  return j;
}

export async function signIn(firstName) {
  // This private test database only: filming signs in more people in a minute than one address should.
  psql("delete from public.rate_limits;");
  const phone = `+254000${String(randomInt(1_000_000)).padStart(6, "0")}`;
  await api("/auth/otp/start", { method: "POST", body: { phone } });
  const { code } = await (await fetch(`${APP}/__dev/last-code?phone=${encodeURIComponent(phone)}`)).json();
  const s = await api("/auth/otp/verify", { method: "POST", body: { phone, code } });
  await api("/me", { method: "PATCH", body: { firstName }, token: s.accessToken });
  return { name: firstName, id: s.user.id, phone, token: s.accessToken, saved: { refreshToken: s.refreshToken, sessionId: s.sessionId, user: { ...s.user, firstName } } };
}

export function seedPlaces() {
  const hours = JSON.stringify(Object.fromEntries([0, 1, 2, 3, 4, 5, 6].map((d) => [d, ["08:00-23:30"]])));
  psql(PLACES.map((p, i) => `
    insert into public.places (id, name, category, subcategory, location, address, locality, country, phone, whatsapp, hours, price_band, price_per_head_minor, currency, booking_method, group_capacity, description, status, listing_status, confidence, last_verified, city_id, source_ids)
    values ('${p.id}', '${p.name}', '${p.category}', '${p.sub}', extensions.st_setsrid(extensions.st_makepoint(${36.8 + i * 0.01}, -1.27), 4326)::extensions.geography, '${p.address}', 'Nairobi', 'KE',
      '+254000900${i}00', '+254000900${i}00', '${hours}'::jsonb, 2, ${p.price * 100}, 'KES', 'call', 40, 'A made-up place for the videos.', 'open', 'live', 1, now(), (select id from public.cities where slug = 'nairobi'), '{"fixture":"videos-${i}"}')
    on conflict (id) do update set category = excluded.category;`).join("\n"));
}

/** A plan by the organiser: dinner on the Friday, 7:30 to 10pm, with some of the three places pitched. */
export async function makePlan(cal, organiser, { mode = "open", pitches = 3, members = [], occasion = "dinner" } = {}) {
  const { plan } = await api("/plans", {
    method: "POST", token: organiser.token,
    body: { occasion, mode, planDate: cal.friday, proposedWindow: { start: cal.start.toISOString(), end: cal.end.toISOString() }, deadline: cal.at("16:30").toISOString(), settings: { tillyPicks: false } },
  });
  const ids = [];
  for (const p of PLACES.slice(0, pitches)) ids.push((await api(`/plans/${plan.id}/pitches`, { method: "POST", token: organiser.token, body: { placeId: p.id, source: "search" } })).pitch.id);
  for (const m of members) await api("/plans/join", { method: "POST", token: m.token, body: { keycode: plan.keycode } });
  return { id: plan.id, code: plan.linkCode, keycode: plan.keycode, pitches: ids };
}

/** A friend who opened the link: no account, just a first name. */
export async function guestJoin(plan, firstName) {
  const r = await api(`/guest/plans/${plan.code}/join`, { method: "POST", body: { firstName } });
  return { name: firstName, token: r.token };
}
export const guestVote = (plan, g, i, value) => api(`/guest/plans/${plan.code}/vote`, { method: "PUT", guest: g.token, body: { pitchId: plan.pitches[i], value } });
export const memberVote = (plan, m, i, value) => api(`/plans/${plan.id}/pitches/${plan.pitches[i]}/vote`, { method: "PUT", token: m.token, body: { value } });
export const lock = (plan, m) => api(`/plans/${plan.id}/lock`, { method: "POST", token: m.token });
export const newId = () => randomUUID();

/** The browser of a friend who already joined: the site keeps the guest's token in a cookie per plan. */
export const keepGuest = (ctx, plan, token) => ctx.addCookies([{ name: `pgt_${plan.code}`, value: token, url: WEB, httpOnly: true, sameSite: "Lax" }]);

/** An even split of a bill, shared by the person who paid it. The number is in the fake range. */
export async function shareSplit(plan, payer, people, shillings) {
  await api(`/plans/${plan.id}/square-up`, {
    method: "POST", token: payer.token,
    body: { split: { mode: "even", members: people.map((p) => p.id), totalCents: shillings * 100 }, payToNumber: "+254000900456", shareNumber: true, venueName: PLACES[0].name },
  });
}
