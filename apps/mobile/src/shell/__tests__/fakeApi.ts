import { fakePhone } from "@tonightly/fixtures";

/**
 * A stand-in for apps/api over fetch: phone sign-in with a code, single-use refresh tokens, and a
 * log of every call. Numbers are from the fixtures' fake range. Answers follow packages/contracts.
 */
export interface Call {
  method: string;
  path: string;
  body: unknown;
  auth: string | null;
  deviceId: string | null;
}

const NOTHING_SAVED = { allergies: [], intolerances: [], diet: [], faithRules: [], dateOfBirth: null, usualStartAreas: [], usualSpendMinor: null, currency: null, maxSpendMinor: null, cantTravelAreaIds: [] };

/** The launch areas with made-up IDs, and one area the app has no chip for. */
export const FAKE_AREAS = ["Westlands", "Kilimani", "Lavington", "Karen", "CBD", "Kileleshwa", "Parklands", "Gigiri", "South B/C", "Kasarani"].map((name, i) => ({
  id: `a0000000-0000-4000-8000-${String(i + 1).padStart(12, "0")}`,
  name,
  slug: name.toLowerCase().replace(/[ /]/g, "-"),
}));
export const fakeAreaId = (slug: string) => FAKE_AREAS.find((a) => a.slug === slug)!.id;

/** `askTerms`: true, no record of the terms yet; false, there is one; left out, an API from before that says nothing.
 * `termsRead`: the API can be asked whether there is a record. Left out, one from before that cannot. */
export function fakeApi(opts: { newAccount?: boolean; accessSeconds?: number; now?: () => number; firstName?: string; invite?: string; deleteAt?: string; askTerms?: boolean; termsRead?: boolean } = {}) {
  const now = opts.now ?? Date.now;
  const calls: Call[] = [];
  const codes = new Map<string, string>();
  let tokenN = 0;
  const live = new Set<string>();
  const refresh = new Set<string>();
  let failNext: { status: number; code: string; message: string } | null = null;
  /** The last renewal, until a call uses its access token: the old token gets the same answer again (pxrefresh). */
  let unseen: { old: string; answer: ReturnType<typeof session> } | null = null;
  let loseRefresh = false;
  /** Refresh tokens already swapped: using one again ends every session (B09's reuse rule). */
  const used = new Set<string>();
  const consents = new Map<string, unknown>();
  /** Terms the account agreed to, by document and version. */
  const terms = new Map<string, string>();
  let termsDown = false;
  let sensitive: Record<string, unknown> | null = null;
  /** The taste picks on the account. Null: none kept. */
  let tastes: string[] | null = null;
  let firstName: string | null = opts.firstName ?? null;
  let saidUnder18 = false;
  const saves = new Map<string, { id: string; placeId?: string; eventId?: string; activityId?: string }>();
  /** Targets the fake answers 404 for (a place that is gone). */
  const gone = new Set<string>();
  /** Calls on a slow connection: the first match waits, before or after the API has done its part. */
  const slow: Array<{ call: string; when: "before" | "after"; gate: Promise<void> }> = [];
  /** Calls the API carries out although the phone never gets the answer. */
  const lost: string[] = [];
  let refreshGate: Promise<void> | null = null;
  let userId = "7d4e79da-7d92-406c-b496-ccbc7378f047";
  const LIMITS = new Set(["maxSpendMinor", "currency", "cantTravelAreaIds"]);

  const session = (isNew: boolean) => {
    const n = ++tokenN;
    const access = `access-${n}-${"x".repeat(20)}`;
    const r = `refresh-${n}-${"y".repeat(30)}`;
    live.add(access);
    refresh.add(r);
    return {
      accessToken: access,
      refreshToken: r,
      expiresAt: new Date(now() + (opts.accessSeconds ?? 900) * 1000).toISOString(),
      sessionEndsAt: new Date(now() + 60 * 86400_000).toISOString(),
      sessionId: "5b1f6a9e-2c3d-4e5f-8a7b-9c0d1e2f3a4b",
      isNewAccount: isNew,
      user: { id: userId, kind: "member", firstName, handle: null, photoPath: null, cityId: null, language: "en", declared18Plus: false, saidUnder18, hasPhone: true, staffRoles: [], createdAt: new Date(now()).toISOString(), ...(opts.deleteAt ? { deleteAt: opts.deleteAt } : {}) },
    };
  };
  const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
  const err = (status: number, code: string, message: string) => json(status, { error: { code, message } });

  const waits = async (call: string, when: "before" | "after") => {
    const i = slow.findIndex((x) => x.call === call && x.when === when);
    if (i >= 0) await slow.splice(i, 1)[0]!.gate;
  };
  const fetchImpl = (async (url: string, init?: RequestInit) => {
    const call = `${init?.method ?? "GET"} ${new URL(url, "http://api.test").pathname.replace(/^\/api/, "")}`;
    await waits(call, "before");
    const res = await answer(url, init);
    await waits(call, "after");
    const i = lost.indexOf(call);
    if (i >= 0) {
      lost.splice(i, 1);
      throw new TypeError("Network request failed");
    }
    return res;
  }) as typeof fetch;
  const answer = (async (url: string, init?: RequestInit) => {
    const u = new URL(url, "http://api.test");
    const path = u.pathname.replace(/^\/api/, "");
    const headers = (init?.headers ?? {}) as Record<string, string>;
    const auth = headers.authorization?.replace(/^Bearer /, "") ?? null;
    const body = init?.body ? JSON.parse(String(init.body)) : undefined;
    const method = init?.method ?? "GET";
    calls.push({ method, path, body, auth, deviceId: headers["x-device-id"] ?? null });
    if (failNext) {
      const f = failNext;
      failNext = null;
      return err(f.status, f.code, f.message);
    }
    if (path === "/auth/otp/start") {
      codes.set(body.phone, opts.invite ?? "123456");
      return json(202, { sent: true, expiresInSeconds: 300, resendAfterSeconds: opts.invite ? 0 : 30, ...(opts.invite ? { codeKind: "invite" } : {}) });
    }
    if (path === "/auth/otp/verify") {
      if (codes.get(body.phone) !== body.code) return err(400, "bad_request", "That code didn't work. Check it, or ask for a new one.");
      return json(200, { ...session(opts.newAccount ?? true), ...(opts.askTerms === undefined ? {} : { askTerms: opts.askTerms && terms.size === 0 }) });
    }
    if (path === "/auth/refresh") {
      if (refreshGate) await refreshGate;
      if (unseen?.old === body.refreshToken) return json(200, unseen!.answer);
      if (used.has(body.refreshToken)) {
        live.clear();
        refresh.clear();
        return err(401, "session_ended", "You were signed out. Sign in again.");
      }
      if (!refresh.delete(body.refreshToken)) return err(401, "session_ended", "You were signed out. Sign in again.");
      used.add(body.refreshToken);
      unseen = { old: body.refreshToken, answer: session(false) };
      if (loseRefresh) {
        loseRefresh = false;
        throw new TypeError("Network request failed");
      }
      return json(200, unseen.answer);
    }
    if (unseen && auth === unseen.answer.accessToken) unseen = null;
    if (path === "/areas") return json(200, { areas: FAKE_AREAS });
    if (!auth || !live.has(auth)) return err(401, "unauthorised", "Sign in first.");
    if (path === "/auth/sign-out") {
      // Ends the whole session: the API checks the session on every call (apps/api README).
      live.clear();
      refresh.clear();
      return json(200, { ok: true });
    }
    if (path === "/me/devices" && method === "POST") return json(201, { device: { id: "7d1e2f3a-0000-4000-8000-000000000001", platform: body.platform } });
    if (path.startsWith("/me/devices/") && method === "DELETE") return json(200, { ok: true });
    if (path === "/me/consents" && method === "GET") return json(200, { consents: [...consents.values()] });
    if (path === "/me/consents") {
      const c = { ...body, at: new Date(now()).toISOString() };
      consents.set(body.type, c);
      // As the API: withdrawing sensitive_profile deletes the saved profile at once.
      if (body.type === "sensitive_profile" && !body.granted) sensitive = null;
      if (body.type === "personalisation" && !body.granted) tastes = null;
      return json(201, { consent: c });
    }
    if (path === "/me/terms" && method === "GET") {
      if (!opts.termsRead) return err(404, "not_found", "No such route.");
      const version = [...terms.keys()].filter((k) => k.startsWith("terms_of_use ")).pop()?.split(" ")[1] ?? null;
      return json(200, { agreed: version !== null, version });
    }
    if (path === "/me/terms") {
      if (termsDown) return err(503, "unavailable", "Try again.");
      const key = `${body.document} ${body.version}`;
      if (!terms.has(key)) terms.set(key, new Date(now()).toISOString());
      return json(201, { record: { document: body.document, version: body.version, at: terms.get(key) } });
    }
    if (path === "/me/profile") return json(200, { bio: null, favouriteCuisine: null, homeAreaId: null, persona: body.persona ?? null, privacy: { visits: "friends", takes: "everyone", plans: "friends", hideFromSearch: false } });
    if (path === "/me/sensitive" && method === "GET") return json(200, { sensitive });
    if (path === "/me/sensitive") {
      if (Object.keys(body).some((k) => k !== "was" && !LIMITS.has(k)) && !(consents.get("sensitive_profile") as { granted?: boolean } | undefined)?.granted) return err(403, "consent_needed", "Say yes first.");
      // As the API: a save based on food facts the account no longer holds is refused.
      const { was, ...fields } = body as { was?: Record<string, string[]> };
      const cur = { ...NOTHING_SAVED, ...(sensitive ?? {}) } as Record<string, unknown>;
      if (was && Object.entries(was).some(([k, v]) => [...v].sort().join() !== [...(cur[k] as string[])].sort().join())) return err(409, "conflict", "Your food needs changed somewhere else. Look at them again, then save.");
      sensitive = { ...cur, ...fields };
      return json(200, { sensitive });
    }
    if (path === "/me/taste" && method === "GET") return json(200, { tiles: tastes });
    if (path === "/me/taste") {
      const tiles = (body.tiles as string[]).filter((t) => ["rooftops", "nyama-choma", "live-music", "brunch", "gardens", "late-nights"].includes(t));
      const per = (consents.get("personalisation") as { granted?: boolean } | undefined)?.granted === true;
      // As the API: after a no the pick is not stored.
      if ((consents.get("personalisation") as { granted?: boolean } | undefined)?.granted === false) return json(200, { saved: false, categoryWeights: {}, topTags: tiles, personalised: false });
      tastes = tiles;
      return json(200, { saved: true, categoryWeights: tiles.length ? { food: 0.8 } : {}, topTags: tiles, personalised: per });
    }
    if (path === "/me/saves" && method === "PUT") {
      const key = body.placeId ?? body.eventId ?? body.activityId;
      if (gone.has(key)) return err(404, "not_found", "No such place.");
      const s = saves.get(key) ?? { id: `9a0b1c2d-0000-4000-8000-${String(saves.size + 1).padStart(12, "0")}`, ...body };
      saves.set(key, s);
      return json(200, { save: { id: s.id, placeId: s.placeId ?? null, eventId: s.eventId ?? null, activityId: s.activityId ?? null, collectionId: null, folder: null, createdAt: new Date(now()).toISOString() } });
    }
    if (path.startsWith("/me/saves/") && method === "DELETE") {
      for (const [k, s] of saves) if (path.endsWith(s.id)) saves.delete(k);
      return json(200, { ok: true });
    }
    if (path === "/me/saves" && method === "GET") return json(200, { saves: [...saves.values()].map((s) => ({ id: s.id, placeId: s.placeId ?? null, eventId: s.eventId ?? null, activityId: s.activityId ?? null, collectionId: null, folder: null, createdAt: new Date(now()).toISOString() })) });
    if (path === "/me" && method === "PATCH") {
      if (typeof body.firstName === "string") firstName = body.firstName;
      if (typeof body.saidUnder18 === "boolean") saidUnder18 = body.saidUnder18;
      return json(200, { ...session(false).user, firstName });
    }
    if (path === "/me") return json(200, { ...session(false).user, firstName });
    return err(404, "not_found", "No such route in the fake.");
  }) as typeof fetch;

  return {
    fetch: fetchImpl,
    calls,
    phone: fakePhone("person", 2),
    expire(token: string) {
      live.delete(token);
    },
    /** The next `call` ("PUT /me/sensitive") hangs until the returned function is called. */
    hold(call: string, when: "before" | "after" = "after"): () => void {
      let open!: () => void;
      slow.push({ call, when, gate: new Promise<void>((r) => (open = r)) });
      return open;
    },
    /** The next `call` is carried out, and its answer never arrives. */
    lose: (call: string) => void lost.push(call),
    consent: (type: string) => (consents.get(type) as { granted: boolean } | undefined)?.granted ?? null,
    /** Holds every refresh until the returned function is called. */
    holdRefresh(): () => void {
      let open!: () => void;
      refreshGate = new Promise<void>((r) => (open = r));
      return () => {
        refreshGate = null;
        open();
      };
    },
    /** The API does the next refresh, but the connection drops before its answer arrives. */
    loseRefreshAnswer: () => void (loseRefresh = true),
    liveTokens: () => live.size,
    terms: () => [...terms.keys()],
    /** The person ticked the box on another device. */
    agreeElsewhere: () => void terms.set("terms_of_use TOU-1", new Date(now()).toISOString()),
    /** How often the API was asked whether there is a record. */
    termsAsked: () => calls.filter((c) => c.path === "/me/terms" && c.method === "GET").length,
    /** The API refuses to keep terms for now. */
    termsDown: (down: boolean) => void (termsDown = down),
    savedSensitive: () => sensitive,
    /** An allergy or a diet added on another phone, whatever this phone's connection does. */
    addFood: (list: "allergies" | "diet", key: string) => {
      const cur = { ...NOTHING_SAVED, ...(sensitive ?? {}) } as Record<string, unknown>;
      sensitive = { ...cur, [list]: [...new Set([...(cur[list] as string[]), key])] };
    },
    addAllergy: (key: string) => {
      const cur = { ...NOTHING_SAVED, ...(sensitive ?? {}) } as Record<string, unknown>;
      sensitive = { ...cur, allergies: [...new Set([...(cur.allergies as string[]), key])] };
    },
    savedTastes: () => tastes,
    /** What the account already holds (picked on another phone, or before signing out). */
    keepTastes: (t: string[] | null) => void (tastes = t),
    /** The next sign-in is somebody else, with nothing in their account. */
    nextPerson() {
      userId = "8e5f8aeb-8ea3-417d-8507-ddcd8489f158";
      consents.clear();
      terms.clear();
      saves.clear();
      sensitive = null;
      tastes = null;
      firstName = null;
      saidUnder18 = false;
    },
    savedTargets: () => [...saves.keys()],
    markGone: (id: string) => void gone.add(id),
    /** Ends every session on the server (signed out elsewhere). */
    endAll() {
      live.clear();
      refresh.clear();
    },
    failNext(status: number, code: string, message: string) {
      failNext = { status, code, message };
    },
    /** Writes to a path (screens also read some of them). */
    callsTo: (path: string) => calls.filter((c) => c.path === path && c.method !== "GET"),
    writes: () => calls.filter((c) => c.method !== "GET"),
  };
}
