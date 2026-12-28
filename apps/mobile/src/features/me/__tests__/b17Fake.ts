/**
 * A stand-in for the API routes B17's screens call, over fetch, in front of the shell's fakeApi
 * (which keeps sign-in, consents and the sensitive profile). Shapes follow B30's and B24's
 * contracts and B17's proposed routes. Every call is logged; `notServed` makes a route answer as
 * the real API does for a route it does not have yet. Made-up people and places only.
 */
import type { ActivityItem, Comment, Notice, NotificationSettings, Take } from "../data/types";

export const ME = "7d4e79da-7d92-406c-b496-ccbc7378f047";
export const FRIEND = "96d06c21-7050-5976-a9af-ce397f19d5fd";
export const PLACE = "8aae4e99-d26a-5382-8c56-7474b0ac7af4";
export const TAKE = "c92f13e5-b18c-552b-993d-5f8804c69ada";
export const MY_TAKE = "d54ec9ce-7154-5dc0-a3ce-23cdbc73061f";
export const NOTICE = "11111111-2222-4333-8444-000000000001";
export const PLAN = "77777777-7777-4777-8777-000000000001";
export const PITCH = "77777777-7777-4777-8777-000000000002";
export const CREW_A = "66666666-6666-4666-8666-000000000001";
export const CREW_B = "66666666-6666-4666-8666-000000000002";

const iso = (minsAgo: number) => new Date(Date.now() - minsAgo * 60_000).toISOString();
let seq = 0;
const uuid = () => `00000000-0000-4000-8000-${String(++seq).padStart(12, "0")}`;

export function take(o: Partial<Take> & { id: string }): Take {
  return {
    target: { kind: "place", placeId: PLACE },
    author: { id: FRIEND, handle: "wanjiru.ke", firstName: "Wanjiru", photoPath: null },
    formerUser: false, mine: false, overall: 4, criteria: { food: 4 }, text: "The vegan menu is short but every dish is good.", language: "en",
    tags: ["vegan-options"], customTags: [], photos: [], verification: { level: "v2", badge: "Booked with Tonightly" }, isSafetyReport: false,
    status: "live", commentsOff: false, commentCount: 1, reactions: { counts: { yummy: 2 }, mine: [] }, reply: null, createdAt: iso(60), editedAt: null,
    ...o,
  };
}

export function b17World() {
  const takes = new Map<string, Take>([
    [TAKE, take({ id: TAKE })],
    [MY_TAKE, take({ id: MY_TAKE, mine: true, author: { id: ME, handle: null, firstName: "Asha", photoPath: null }, verification: { level: "v0", badge: null }, commentCount: 1 })],
  ]);
  const comments = new Map<string, Comment[]>([
    [TAKE, [{ id: uuid(), takeId: TAKE, parentId: null, author: { id: ME, handle: null, firstName: "Asha", photoPath: null }, byTakeAuthor: false, body: "Did you book?", up: 1, down: 0, myVote: 0, status: "live", createdAt: iso(30) }]],
    [MY_TAKE, [{ id: "22222222-2222-4222-8222-000000000001", takeId: MY_TAKE, parentId: null, author: { id: FRIEND, handle: null, firstName: "Wanjiru", photoPath: null }, byTakeAuthor: false, body: "Was the band on?", up: 0, down: 0, myVote: 0, status: "live", createdAt: iso(20) }]],
  ]);
  const notices: Notice[] = [{
    id: NOTICE, targetType: "take", targetId: MY_TAKE, action: "hide", category: "harm", auto: true, message: "We hid your Take because it has a phone number in it.",
    createdAt: iso(120), appeal: { state: "none", canAppeal: true, until: iso(-60 * 24 * 7), text: null, decidedAt: null },
  }];
  const activity: ActivityItem[] = [
    { id: "33333333-3333-4333-8333-000000000001", type: "plan_pitch", title: "Wanjiru pitched Kiko's Kitchen.", body: "You in?", url: "tonightly://plan/00000000-0000-4000-8000-000000000001/vote", at: iso(5), opened: false },
    { id: "33333333-3333-4333-8333-000000000002", type: "take_comment", title: "Wanjiru commented on your Take.", body: "", url: `tonightly://take/${MY_TAKE}`, at: iso(60 * 30), opened: true },
  ];
  let settings: NotificationSettings = {
    all: { push: true, whatsapp: true, quietHours: null },
    types: [{ type: "plan_invite", label: "Invites to a plan", group: "plans", push: true, whatsapp: true }, { type: "thursday_plan", label: "Thursday weekend ideas", group: "ideas", push: true, whatsapp: false }],
    mutedCrews: [],
  };
  const blocks = new Set<string>();
  /** My plans and crews that a person leaves when I block them, as the block sheet asks. */
  const blockEffects = { plans: [] as Array<{ planId: string; title: string | null; planDate: string | null; booked: boolean; bill?: boolean }>, crews: [] as Array<{ crewId: string; name: string }> };
  let deleted: Record<string, unknown> | null = null;
  /** The API's privacy routes (GET/POST/DELETE /me/account-deletion). */
  let deletion: { scheduled: boolean; deleteAt: string | null; keepTakes: boolean; dueBy: string | null } = { scheduled: false, deleteAt: null, keepTakes: false, dueBy: null };
  /** The delete routes refuse, as when the session has ended. */
  let deletionRefused = false;
  /** POST /me/account-deletion waits for this before answering. */
  let deletionGate: Promise<void> | null = null;
  let signedOutEverywhere = 0;
  const notServed = new Set<string>();
  /** pb7 tests: the friends' feed answers with nothing. */
  let seenEmpty = false;
  /** pb7 tests: DELETE /takes/:id waits for this before answering (a slow Undo). */
  let deleteGate: Promise<void> | null = null;
  /** pb7 tests: the friends' feed answers in this many pages; page 1 holds one older friend's Take. */
  let seenPages = 1;
  /** pb7 tests: pages of the friends' feed, each a list of ["take" | "visit", id]; page p answers script[p], next page is p + 1. */
  let seenScript: Array<Array<["take" | "visit", string]>> | null = null;
  /** pb7 tests: routes that answer 500, as "DELETE /takes/:id" or "GET /me/seen?page=1". */
  const failing = new Set<string>();
  /** pxbill: the next POST /takes finds the files of these photos (by place in what was sent) cleared. */
  const cleared: number[] = [];
  const profilePrivacy: { takes: "everyone" | "friends" | "only_me" } = { takes: "everyone" };
  const calls: Array<{ method: string; path: string; body: unknown }> = [];
  let plusAskedAt: string | null = null;
  const plan = { asksUsedToday: 8 as number | null };
  const myPlan = () => ({ tier: "free", asksUsedToday: plan.asksUsedToday, asksPerDay: 20, remindPerPlan: 15, resetsAt: "2027-02-05T21:00:00.000Z", notifyWhenOpenAt: plusAskedAt });
  const saves: Array<{ id: string; placeId: string | null; eventId: string | null; activityId?: string; collectionId: null; folder: string | null; createdAt: string }> =
    [{ id: uuid(), placeId: PLACE, eventId: null, collectionId: null, folder: "Date night", createdAt: iso(100) }];
  /** pf23: the listed things to do that have a save, by ID. */
  const things = new Map<string, string>();

  const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
  const err = (status: number, code: string, message: string) => json(status, { error: { code, message } });

  /** Answers B17's routes; null when the path is not one of them (the shell's fake answers). */
  async function handle(method: string, path: string, query: URLSearchParams, body: Record<string, unknown> | undefined): Promise<Response | null> {
    const key = `${method} ${path.replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/g, ":id")}`;
    if (notServed.has(key)) return err(404, "not_found", "No such endpoint.");
    if (failing.has(key) || (query.has("page") && failing.has(`${key}?page=${query.get("page")}`))) return err(500, "internal", "Something went wrong.");
    let m: RegExpExecArray | null;
    if (method === "GET" && path === "/criteria") return json(200, { set: "restaurant", criteria: [{ key: "food", label: "Food" }, { key: "service", label: "Service" }, { key: "vibe", label: "Vibe" }, { key: "value", label: "Value" }], optional: [{ key: "authenticity", label: "Authenticity" }] });
    if (method === "GET" && path === "/tags") return json(200, { groups: [{ group: "taste", tags: [{ slug: "delicious", label: "Delicious" }] }, { group: "vibe", tags: [{ slug: "chill", label: "Chill" }] }, { group: "music", tags: [{ slug: "live-music", label: "Live music" }] }] });
    if (method === "GET" && (m = /^\/places\/([^/]+)$/.exec(path))) return json(200, { place: { id: m[1], name: "Saffron Yard", category: "food", subcategory: "grill", location: { lat: -1.26, lng: 36.8 }, areaId: null, priceBand: 2, pricePerHeadMinor: null, currency: "KES", status: "open", isClaimed: false, distanceM: null, address: null, cityId: null, phone: null, whatsapp: null, website: null, instagram: null, hours: null, bookingMethod: null, groupCapacity: null, ageLimit: null, description: null, opensOn: null, lastVerified: null, lastSeen: null, credits: [] } });
    if (method === "POST" && path === "/takes") {
      // pxbill: as the API, a photo whose file was cleared is refused and named by its place in what was sent.
      const at = cleared.splice(0);
      if (at.length) return json(400, { error: { code: "bad_request", message: "A photo waited too long and was cleared. Remove it and add it again.", issues: at.map((i) => ({ path: `body.photos.${i}.path`, message: "Add this photo again." })) } });
      const t = take({ id: uuid(), mine: true, overall: Number(body!.overall), text: (body!.text as string) ?? null, author: { id: ME, handle: null, firstName: "Asha", photoPath: null }, commentCount: 0, reactions: { counts: {}, mine: [] } });
      takes.set(t.id, t);
      comments.set(t.id, []);
      return json(201, { take: t });
    }
    if (method === "POST" && path === "/takes/drafts") {
      return json(201, { draft: { id: "55555555-5555-4555-8555-555555555555", transcript: "Eh the nyama was soft sana", text: "The nyama choma was really tender.", language: "en", suggested: { overall: 4.5, criteria: {}, tags: ["live-music"] }, expiresAt: iso(-60 * 24 * 7) } });
    }
    if ((m = /^\/takes\/([^/]+)$/.exec(path))) {
      const t = takes.get(m[1]!);
      if (!t) return err(404, "not_found", "This Take isn't available.");
      if (method === "GET") return json(200, { take: t });
      if (method === "PATCH") {
        const next = { ...t, ...(body as Partial<Take>), editedAt: new Date().toISOString() };
        takes.set(t.id, next);
        return json(200, { take: next });
      }
      if (method === "DELETE") {
        if (deleteGate) await deleteGate;
        takes.delete(t.id);
        return json(200, { ok: true });
      }
    }
    if ((m = /^\/takes\/([^/]+)\/reactions\/([a-z_]+)$/.exec(path))) {
      const t = takes.get(m[1]!)!;
      const kind = m[2]!;
      const counts = { ...t.reactions.counts };
      const mine = new Set(t.reactions.mine);
      if (method === "PUT" && !mine.has(kind as never)) { mine.add(kind as never); counts[kind] = (counts[kind] ?? 0) + 1; }
      if (method === "DELETE" && mine.has(kind as never)) { mine.delete(kind as never); counts[kind] = (counts[kind] ?? 1) - 1; }
      t.reactions = { counts, mine: [...mine] };
      return json(200, t.reactions);
    }
    if ((m = /^\/takes\/([^/]+)\/comments$/.exec(path))) {
      const list = comments.get(m[1]!) ?? [];
      if (method === "GET") return json(200, { comments: list, nextAfter: null });
      const t = takes.get(m[1]!)!;
      if (body!.parentId && !t.mine) return err(403, "forbidden", "Only the Take's author can reply to a comment.");
      const c: Comment = { id: uuid(), takeId: t.id, parentId: (body!.parentId as string) ?? null, author: { id: ME, handle: null, firstName: "Asha", photoPath: null }, byTakeAuthor: t.mine, body: String(body!.body), up: 0, down: 0, myVote: 0, status: "live", createdAt: new Date().toISOString() };
      list.push(c);
      comments.set(t.id, list);
      return json(201, { comment: c });
    }
    if (method === "GET" && path === "/me/takes") return json(200, { takes: [...takes.values()].filter((t) => t.mine), nextBefore: null });
    if (method === "GET" && (m = /^\/places\/([^/]+)\/takes$/.exec(path))) {
      const view = query.get("view") ?? "all";
      return json(200, { takes: view === "network" ? [] : [...takes.values()], nextBefore: null });
    }
    if (method === "POST" && path === "/me/uploads") {
      const up = { uploadUrl: "https://uploads.test/put", method: "PUT", headers: {}, path: `${ME}/${uuid()}.${body!.contentType === "image/jpeg" ? "jpg" : "m4a"}`, expiresAt: new Date(Date.now() + 600_000).toISOString() };
      return json(200, up);
    }
    if (method === "GET" && (m = /^\/users\/([^/]+)$/.exec(path))) return json(200, { id: m[1], handle: "wanjiru.ke", firstName: "Wanjiru", photoPath: null, cityId: null, kind: "member", bio: "Out most Fridays.", favouriteCuisine: null, persona: null });
    if (method === "GET" && (m = /^\/users\/([^/]+)\/takes$/.exec(path))) return json(200, { takes: [...takes.values()].filter((t) => t.author?.id === m![1]), nextBefore: null });
    if (method === "POST" && path === "/reports") return json(201, { report: { id: uuid(), status: "open", createdAt: new Date().toISOString() } });
    if (method === "GET" && path === "/me/moderation-notices") return json(200, { notices });
    if (method === "POST" && (m = /^\/me\/moderation-notices\/([^/]+)\/appeal$/.exec(path))) {
      const n = notices.find((x) => x.id === m![1])!;
      n.appeal = { ...n.appeal, state: "requested", canAppeal: false, text: String(body!.text) };
      return json(200, { notice: n });
    }
    if (method === "GET" && path === "/me/activity") return json(200, { items: activity, nextBefore: null });
    if (method === "POST" && /^\/me\/notifications\/[^/]+\/opened$/.test(path)) return json(200, { ok: true });
    if (method === "GET" && path === "/me/notification-settings") return json(200, settings);
    if (method === "PUT" && (m = /^\/me\/notification-settings\/([a-z_]+)$/.exec(path))) {
      // B24's rule (services/notify/src/api.ts): push off also turns WhatsApp off; push on alone leaves it.
      const b = body as { push?: boolean; whatsapp?: boolean; quietHours?: unknown };
      const wa = b.whatsapp ?? (b.push === false ? false : undefined);
      const apply = <T extends { push: boolean; whatsapp: boolean }>(x: T): T => ({ ...x, ...(b.push !== undefined ? { push: b.push } : {}), ...(wa !== undefined ? { whatsapp: wa } : {}) });
      if (m[1] === "all") settings = { ...settings, all: { ...apply(settings.all), ...(b.quietHours !== undefined ? { quietHours: b.quietHours as null } : {}) } };
      else settings = { ...settings, types: settings.types.map((t) => (t.type === m![1] ? apply(t) : t)) };
      return json(200, settings);
    }
    // As the API does: a saved thing is sent only to an app that asks for things.
    if (method === "GET" && path === "/me/saves") return json(200, { saves: saves.filter((s) => !s.activityId || query.get("things") === "1") });
    // A second save of the same thing keeps its row and changes its list, as the API does.
    if (method === "PUT" && path === "/me/saves") {
      const t = body as { placeId?: string; eventId?: string; activityId?: string; folder?: string };
      const s = saves.find((x) => (t.placeId && x.placeId === t.placeId) || (t.eventId && x.eventId === t.eventId) || (t.activityId && x.activityId === t.activityId));
      if (!s) return null;
      s.folder = t.folder ?? s.folder;
      return json(200, { save: s });
    }
    if (method === "GET" && things.has(path.replace("/activities/", ""))) {
      const id = path.replace("/activities/", "");
      return json(200, { activity: { id, title: things.get(id), kind: "outdoors", kindName: "Outdoors", areaName: "Test Area", placeName: null } });
    }
    if (method === "GET" && (path === "/me/following" || path === "/me/followers")) return json(200, { users: [{ id: FRIEND, handle: "wanjiru.ke", firstName: "Wanjiru", photoPath: null, cityId: null, kind: "member", bio: null, favouriteCuisine: null, persona: null }] });
    if (method === "GET" && path === "/plans") return json(200, { plans: [] });
    if (method === "GET" && (m = /^\/plans\/([^/]+)\/result$/.exec(path))) {
      return json(200, { result: { planId: m[1], status: m[1] === PLAN ? "decided" : "no_pitches", winningPitchId: m[1] === PLAN ? PITCH : null, runnerUpIds: [], reasons: [], summary: null, help: null, lockedHow: "deadline", tieBreak: null, tieMessage: null } });
    }
    if (method === "GET" && /^\/plans\/[^/]+\/pitches$/.test(path)) {
      return json(200, { pitches: [{ id: PITCH, placeId: PLACE, eventId: null, byTilly: false, note: null, source: "search", reason: null, flags: [], status: "active", target: { name: "Saffron Yard" } }] });
    }
    if (method === "GET" && path === "/crews") return json(200, { crews: [{ id: CREW_A, name: "Friday crew", memberCount: 2, myRole: "owner" }, { id: CREW_B, name: "Book club", memberCount: 2, myRole: "member" }] });
    if (method === "GET" && (m = /^\/crews\/([^/]+)$/.exec(path))) {
      const a = m[1] === CREW_A;
      // Crew B answers slowly, so a stale Crew A would show meanwhile if the loader kept old data.
      if (!a) await new Promise((r) => setTimeout(r, 150));
      return json(200, { crew: { id: m[1], name: a ? "Friday crew" : "Book club", cityId: null, myRole: a ? "owner" : "member", createdAt: iso(500),
        members: [{ userId: ME, role: a ? "owner" : "member", firstName: "Asha", photoPath: null, joinedAt: iso(500) }, { userId: FRIEND, role: "member", firstName: a ? "Wanjiru" : "Zawadi", photoPath: null, joinedAt: iso(400) }] } });
    }
    // pb2b: the Plansy plan page and "Tell me when it opens" (sends nothing).
    if (method === "GET" && path === "/me/plan") return json(200, myPlan());
    if (method === "PUT" && path === "/me/plan/notify-when-open") {
      plusAskedAt ??= iso(0);
      return json(200, myPlan());
    }
    if (method === "GET" && path === "/me/profile") return json(200, { bio: null, favouriteCuisine: null, homeAreaId: null, persona: "student", privacy: { visits: "friends", plans: "friends", hideFromSearch: false, ...profilePrivacy } });
    if (method === "PATCH" && path === "/me/profile") return json(200, { bio: null, favouriteCuisine: null, homeAreaId: null, persona: "student", privacy: { visits: "friends", takes: "everyone", plans: "friends", hideFromSearch: false, ...((body!.privacy as object) ?? {}) } });
    if (path === "/me/account-deletion" && deletionRefused) return err(401, "session_ended", "You were signed out. Sign in again.");
    if (method === "GET" && path === "/me/account-deletion") return json(200, deletion);
    if (method === "POST" && path === "/me/account-deletion") {
      if (body!.confirm !== "DELETE") return err(400, "bad_request", "Check the body.");
      deleted = body!;
      if (!deletion.scheduled) deletion = { scheduled: true, deleteAt: "2026-12-15T09:00:00.000Z", keepTakes: body!.keepTakes === true, dueBy: "2026-12-16" };
      const answer = deletion;
      if (deletionGate) await deletionGate;
      return json(202, answer);
    }
    if (method === "DELETE" && path === "/me/account-deletion") {
      deletion = { scheduled: false, deleteAt: null, keepTakes: false, dueBy: null };
      return json(200, deletion);
    }
    if (method === "GET" && path === "/auth/sessions") {
      return json(200, { sessions: [
        { id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1", method: "phone", platform: "ios", createdAt: iso(500), lastUsedAt: iso(5), expiresAt: iso(-86400), current: true },
        { id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2", method: "phone", platform: "web", createdAt: iso(900), lastUsedAt: iso(60), expiresAt: iso(-86400), current: false },
      ] });
    }
    if (method === "POST" && path === "/auth/sign-out/everywhere") {
      signedOutEverywhere += 1;
      return json(200, { ended: 2 });
    }
    if ((m = /^\/users\/([^/]+)\/block$/.exec(path))) {
      if (method === "GET") return json(200, blockEffects);
      if (method === "PUT") blocks.add(m[1]!);
      else blocks.delete(m[1]!);
      return json(200, { blocked: method === "PUT" });
    }
    if (method === "GET" && path === "/me/blocks")
      return json(200, { blocked: [...blocks].map((id) => ({ id, handle: null, firstName: "Wanjiru", photoPath: null, blockedAt: iso(60) })) });
    if (method === "GET" && path === "/me/seen") {
      if (seenEmpty) return json(200, { items: [], coldStart: false, nextPage: null });
      // Friends' Takes (not mine), newest first, each with its place name.
      const row = (t: Take) => ({ kind: "take", id: t.id, at: t.createdAt, take: t, name: "Saffron Yard", category: "food", why: null });
      if (seenScript) {
        const p = Number(query.get("page") ?? 0);
        const items = (seenScript[p] ?? []).map(([kind, id]) => (kind === "take" ? row(take({ id })) : { kind: "visit", id, at: iso(10), name: "Kiko's Kitchen", category: "food", why: null }));
        return json(200, { items, coldStart: false, nextPage: p + 1 < seenScript.length ? p + 1 : null });
      }
      if (query.get("page") === "1") {
        const older = take({ id: "eeeeeeee-0000-4000-8000-000000000002", text: "An older one.", createdAt: iso(5000) });
        return json(200, { items: [row(older)], coldStart: false, nextPage: null });
      }
      const items = [...takes.values()].filter((t) => !t.mine).map(row);
      return json(200, { items, coldStart: false, nextPage: seenPages > 1 ? 1 : null });
    }
    return null;
  }

  return {
    takes, comments, notices, activity, blocks, blockEffects, calls, notServed, profilePrivacy, plan,
    saveEvent(id: string) {
      saves.push({ id: uuid(), placeId: null, eventId: id, collectionId: null, folder: null, createdAt: iso(1) });
    },
    saveThing(id: string, title: string) {
      things.set(id, title);
      saves.push({ id: uuid(), placeId: null, eventId: null, activityId: id, collectionId: null, folder: null, createdAt: iso(1) });
    },
    get plusAskedAt() { return plusAskedAt; },
    get settings() { return settings; },
    get deleted() { return deleted; },
    get deletion() { return deletion; },
    set deletion(v: typeof deletion) { deletion = v; },
    set deletionRefused(v: boolean) { deletionRefused = v; },
    set deletionGate(v: Promise<void> | null) { deletionGate = v; },
    get signedOutEverywhere() { return signedOutEverywhere; },
    get seenEmpty() { return seenEmpty; },
    set seenEmpty(v: boolean) { seenEmpty = v; },
    get deleteGate() { return deleteGate; },
    get seenPages() { return seenPages; },
    set seenPages(v: number) { seenPages = v; },
    get seenScript() { return seenScript; },
    set seenScript(v: Array<Array<["take" | "visit", string]>> | null) { seenScript = v; },
    failing, cleared,
    set deleteGate(v: Promise<void> | null) { deleteGate = v; },
    /** Wraps the shell's fake: B17's routes first, then everything else. */
    wrap(next: (url: string, init?: RequestInit) => Promise<Response>) {
      return (async (url: string, init?: RequestInit) => {
        const u = new URL(url, "http://api.test");
        const path = u.pathname.replace(/^\/api/, "");
        const method = init?.method ?? "GET";
        const body = init?.body ? JSON.parse(String(init.body)) : undefined;
        const r = await handle(method, path, u.searchParams, body);
        if (r) {
          calls.push({ method, path, body });
          return r;
        }
        return next(url, init);
      }) as typeof fetch;
    },
    callsTo: (method: string, path: string) => calls.filter((c) => c.method === method && c.path === path),
  };
}
