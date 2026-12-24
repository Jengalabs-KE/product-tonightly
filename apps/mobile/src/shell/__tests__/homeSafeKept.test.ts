/**
 * An "I'm home" the crew never had is never dropped without a word: refused in the background, a failed read at app
 * start, the app closed as the session ends, and one that is too old to send. Through the app's own start (`bootShell`),
 * with made-up accounts on a made-up API.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { crewNotToldYet, homeSafeRefusal, retryHomeSafe, stopHomeSafeRetries, tellCrewOutcome } from "@/src/features/night/data/homeSafeTell";
import { dismissNotTold, getNotTold, loadNotTold, NOT_TOLD_KEY, notToldText } from "@/src/features/night/data/notTold";
import { dropCard, loadHomeSafe, nightKeys, saveHomeSafe, sweepNight } from "@/src/features/night/data/store";
import { memoryKv, type Kv } from "../kv.web";
import { signedInAs } from "../session";
import { bootShell } from "../Shell";

const A = { id: "aaaaaaaa-0000-4000-8000-000000000001", phone: "+254000000001" };
const B = { id: "bbbbbbbb-0000-4000-8000-000000000002", phone: "+254000000002" };
const PLAN = "cccccccc-0000-4000-8000-000000000001";
const PLAN2 = "cccccccc-0000-4000-8000-000000000002";
const H = 3600_000;
const tap = (ago = 0) => ({ on: true, at: 1, homeAt: Date.now() - ago, snoozedAt: null, told: false });

type Answer = { status: number; body: string };
const ours = (status: number, code: string): Answer => ({ status, body: JSON.stringify({ error: { code, message: "No." } }) });
const OK: Answer = { status: 200, body: "{}" };
const DOWN = ours(503, "unavailable");
const NOT_ON = ours(409, "conflict");
const LEFT = ours(403, "forbidden");

/** The API: sign-in for two people, and what the home-safe route answers (`home`, or one answer for one plan). */
function net() {
  let n = 0;
  const live = new Map<string, string>();
  const n2 = {
    home: OK,
    plans: {} as Record<string, Answer>,
    sent: [] as string[],
    end: () => live.clear(),
    fetch: (async (url: string, init?: RequestInit) => {
      const path = new URL(url).pathname;
      const body = init?.body ? (JSON.parse(String(init.body)) as Record<string, string>) : {};
      const token = (init?.headers as Record<string, string>).authorization?.replace("Bearer ", "") ?? "";
      const reply = (a: Answer) => new Response(a.body, { status: a.status });
      const session = (id: string) => {
        const [a, r] = [`access-${++n}`, `refresh-${n}`];
        live.set(a, id).set(r, id);
        return reply({ status: 200, body: JSON.stringify({ accessToken: a, refreshToken: r, expiresAt: new Date(Date.now() + 900_000).toISOString(), sessionId: `s-${n}`, isNewAccount: false, user: { id, firstName: "Made-up" } }) });
      };
      if (path === "/auth/otp/verify") return session(body.phone === A.phone ? A.id : B.id);
      if (path === "/auth/refresh") {
        const id = live.get(body.refreshToken!);
        live.delete(body.refreshToken!);
        return id ? session(id) : reply(ours(401, "session_ended"));
      }
      if (path.startsWith("/auth/") || path.startsWith("/events")) return reply(OK);
      if (!live.has(token)) return reply(ours(401, "unauthorised"));
      if (!path.includes("home-safe")) return reply(OK);
      const answer = n2.plans[path.split("/")[2]!] ?? n2.home;
      if (answer.status === 200) n2.sent.push(live.get(token)!);
      return reply(answer);
    }) as typeof fetch,
  };
  return n2;
}

type Net = ReturnType<typeof net>;
type Shell = Awaited<ReturnType<typeof bootShell>>;
const start = (kv: Kv, api: Net) => bootShell({ kv, fetch: api.fetch, baseUrl: "http://api.test" });
const signIn = (s: Shell, who = A) => s.session.verifyPhone(who.phone, "123456");
/** The app is closed and opened again. */
const restart = (kv: Kv, api: Net) => {
  stopHomeSafeRetries();
  return start(kv, api);
};
const retry = (s: Shell) => retryHomeSafe(s.api, s.kv, A.id, signedInAs(s.session, A.id));
const said = (s: Shell) => {
  const st = s.session.getState();
  return notToldText(getNotTold(), st.status === "signedIn" ? st.user.id : null)?.text ?? null;
};
const settle = () => new Promise((r) => setTimeout(r, 25));

/** Signed in, with a tap that is waiting for a connection. */
async function waiting(ago = 0) {
  const api = net();
  const data = memoryKv();
  api.home = DOWN;
  const s = await start(data, api);
  await signIn(s);
  await saveHomeSafe(s.kv, A.id, PLAN, tap(ago));
  return { api, data, s };
}

beforeEach(() => loadNotTold(memoryKv()));
afterEach(() => {
  vi.restoreAllMocks();
  stopHomeSafeRetries();
});

describe("a message refused in the background", () => {
  it.each([[NOT_ON, "This plan isn't on right now"], [LEFT, "You're no longer on this plan"]])("is said on every screen, once (%o)", async (answer, words) => {
    const { api, data, s } = await waiting();
    expect(await retry(s)).toBe(false);
    expect(said(s)).toBeNull(); // still trying, as the night screen said at the tap
    api.home = answer;
    await retry(s);
    expect(said(s)).toContain(words);
    expect(said(s)).toContain("wasn't told you're home");
    // Not read yet: said again after the app was closed.
    const again = await restart(data, api);
    await vi.waitFor(() => expect(said(again)).toContain(words));
    await dismissNotTold(again.kv);
    expect(said(again)).toBeNull();
    // Read: refused again at the next start, and not said again.
    const third = await restart(data, api);
    await vi.waitFor(() => expect(homeSafeRefusal(A.id, PLAN)).not.toBeNull());
    await settle();
    expect(said(third)).toBeNull();
    // It is still on the phone, and goes out if the plan takes it after all.
    api.home = OK;
    await restart(data, api);
    await vi.waitFor(() => expect(api.sent).toEqual([A.id]));
  });

  it("is kept when the server then ends the session, and sent when the same person signs in again", async () => {
    const { api, data, s } = await waiting();
    api.home = NOT_ON;
    await retry(s);
    api.end();
    await s.session.refresh();
    expect(said(s)).toContain("hasn't been told you're home");
    expect(data.data[NOT_TOLD_KEY]).toContain(PLAN);
    api.home = OK;
    await signIn(s);
    await vi.waitFor(() => expect(api.sent).toEqual([A.id]));
  });

  it("the same for one refused at the tap itself", async () => {
    const { api, s } = await waiting();
    api.home = NOT_ON;
    expect(await tellCrewOutcome(s.api, s.kv, A.id, PLAN)).toBe("not-on");
    expect(said(s)).toBeNull(); // the screen they tapped on says it
    api.end();
    await s.session.refresh();
    expect(said(s)).toContain("hasn't been told you're home");
  });

  it.each([
    [{ status: 403, body: "<html>Log in to the wifi</html>" }], [{ status: 404, body: "" }], [{ status: 409, body: "<html></html>" }],
    [{ status: 403, body: '{"message":"blocked"}' }], [{ status: 404, body: '{"error":"not found"}' }],
  ])("an answer that is not our server's is no refusal: it keeps trying (%o)", async (answer) => {
    const { api, s } = await waiting();
    api.home = answer;
    expect(await retry(s)).toBe(false);
    expect(homeSafeRefusal(A.id, PLAN)).toBeNull();
    api.home = OK;
    expect(await retry(s)).toBe(true);
    expect(api.sent).toEqual([A.id]);
  });

  it("two plans: the refused one is said while the other is still trying, and 'Got it' does not lose either", async () => {
    const { api, s } = await waiting();
    await saveHomeSafe(s.kv, A.id, PLAN2, tap());
    api.plans[PLAN] = NOT_ON;
    await retry(s);
    expect(said(s)).toContain("This plan isn't on right now");
    await dismissNotTold(s.kv);
    expect(said(s)).toBeNull();
    api.home = LEFT;
    await retry(s);
    expect(said(s)).toContain("You're no longer on this plan");
  });

  it("the plan is closed to them before a retry gets there: said, not deleted with the saved card", async () => {
    const { s } = await waiting();
    await dropCard(s.kv, A.id, PLAN);
    expect(said(s)).toContain("You're no longer on this plan");
    expect((await loadHomeSafe(s.kv, A.id, PLAN)).homeAt).not.toBeNull();
    // Once read, it goes with the card.
    await dismissNotTold(s.kv);
    await dropCard(s.kv, A.id, PLAN);
    await expect(s.kv.get(nightKeys.homeSafe(A.id, PLAN))).resolves.toBeNull();
  });

  it("the plan is closed to them and the phone will not read the message: it is not deleted", async () => {
    const { data, s } = await waiting();
    const key = nightKeys.homeSafe(A.id, PLAN);
    const get = vi.spyOn(data, "get").mockImplementation(async (k) => { if (k === key) throw new Error("keychain"); return data.data[k] ?? null; });
    await dropCard(s.kv, A.id, PLAN);
    get.mockRestore();
    expect(data.data[key]).toBeDefined();
  });

  it("a kept message with no card does not stay on the phone for ever", async () => {
    const { s } = await waiting(8 * 24 * H);
    await sweepNight(s.kv, A.id, Date.now());
    expect(await s.kv.get(nightKeys.homeSafe(A.id, PLAN))).toBeNull();
  });

  it("refused by the last try before a sign-out: the person is asked before it is lost", async () => {
    const { api, s } = await waiting();
    api.home = NOT_ON;
    expect(await crewNotToldYet(s.api, s.kv, A.id, signedInAs(s.session, A.id))).toBe(true);
    // Said already: not asked twice.
    expect(await crewNotToldYet(s.api, s.kv, A.id, signedInAs(s.session, A.id))).toBe(false);
  });
});

describe("the phone's store fails a read of the kept message", () => {
  /** The server ended the session; then the app is opened again with a store that fails that key `times` times. */
  async function failing(times: number) {
    const { api, data, s } = await waiting();
    api.end();
    await s.session.refresh();
    const kept = data.data[NOT_TOLD_KEY]!;
    expect(kept).toContain(PLAN);
    let left = times;
    const kv: Kv = { get: async (k) => { if (k === NOT_TOLD_KEY && left-- > 0) throw new Error("keychain"); return data.get(k); }, set: data.set, remove: data.remove };
    api.home = OK;
    return { api, data, kept, again: await restart(kv, api) };
  }

  it("one failed read at start: nothing is deleted, it is said, and it is sent after sign-in", async () => {
    const { api, data, kept, again } = await failing(1);
    expect(data.data[NOT_TOLD_KEY]).toBe(kept);
    expect(said(again)).toContain("hasn't been told you're home");
    await signIn(again);
    await vi.waitFor(() => expect(api.sent).toEqual([A.id]));
  });

  it("every read at start fails: still not deleted, and read again at sign-in", async () => {
    const { api, data, kept, again } = await failing(2);
    expect(data.data[NOT_TOLD_KEY]).toBe(kept);
    await signIn(again);
    await vi.waitFor(() => expect(api.sent).toEqual([A.id]));
  });

  it("never readable in this run: the next start puts it right for the same person", async () => {
    const { api, data, kept, again } = await failing(Infinity);
    await signIn(again);
    expect(data.data[NOT_TOLD_KEY]).toBe(kept);
    await restart(data, api);
    await vi.waitFor(() => expect(api.sent).toEqual([A.id]));
  });

  it("and it is still deleted, never sent, once someone else is signed in", async () => {
    const { api, data, again } = await failing(Infinity);
    await signIn(again, B);
    const next = await restart(data, api);
    expect(data.data[NOT_TOLD_KEY]).toBeUndefined();
    expect(said(next)).toBeNull();
    await settle();
    expect(api.sent).toEqual([]);
  });

  it("choosing to sign out still deletes it", async () => {
    const { data, again } = await failing(Infinity);
    await signIn(again);
    await again.session.signOut();
    expect(data.data[NOT_TOLD_KEY]).toBeUndefined();
  });
});

describe.each([["waiting", DOWN], ["refused", NOT_ON]])("the app is closed at the moment the session ends, with a message that is %s", (_, answer) => {
  // Every point at which it can close: after the first `n` writes, nothing more reaches the store.
  it.each(Array.from({ length: 16 }, (_, n) => n))("after %i writes: signed out always comes with the note, and signed in still has the message", async (n) => {
    const { api, data, s: first } = await waiting();
    let left = Infinity;
    // A write after the app closed never lands. It ends once the test has moved on, as this file keeps one copy of the code.
    const stuck: Array<() => void> = [];
    const lost = () => new Promise<void>((go) => stuck.push(go));
    const kv: Kv = {
      get: data.get,
      set: (k, v) => (left-- > 0 ? data.set(k, v) : lost()),
      remove: (k) => (left-- > 0 ? data.remove(k) : lost()),
    };
    expect(first.session.getState().status).toBe("signedIn");
    api.home = answer;
    const s = await restart(kv, api);
    await settle();
    api.end();
    left = n;
    void s.session.refresh();
    await settle();
    const onPhone = { ...data.data };
    for (let i = 0; i < 20; i++) {
      stuck.splice(0).forEach((go) => go());
      await new Promise((r) => setTimeout(r, 0));
    }
    expect(data.data).toEqual(onPhone);
    const next = await restart(data, api);
    if (next.session.getState().status === "signedIn") await next.session.refresh();
    expect(next.session.getState().status).toBe("signedOut");
    expect(said(next)).toContain("hasn't been told you're home");
    api.home = OK;
    await signIn(next);
    await vi.waitFor(() => expect(api.sent).toEqual([A.id]));
  });
});

describe("the 12 hours, for ordinary retries too", () => {
  it("three days old, the session still good: not sent at start, and said once", async () => {
    const { api, data } = await waiting(72 * H);
    api.home = OK;
    const s = await restart(data, api);
    await vi.waitFor(() => expect(said(s)).toMatch(/more than 12 hours.*wasn't told you're home/));
    await dismissNotTold(s.kv);
    const again = await restart(data, api);
    await settle();
    expect(said(again)).toBeNull();
    expect(api.sent).toEqual([]);
  });

  it("just inside the 12 hours is sent", async () => {
    const { api, data } = await waiting(12 * H - 60_000);
    api.home = OK;
    await restart(data, api);
    await vi.waitFor(() => expect(api.sent).toEqual([A.id]));
  });

  it("the 12 hours pass while it is still trying, after signing in again: said, and not sent after that", async () => {
    const { api, s } = await waiting();
    api.end();
    await s.session.refresh();
    await signIn(s);
    await retry(s);
    expect(said(s)).toContain("We'll keep trying");
    const now = Date.now();
    vi.spyOn(Date, "now").mockImplementation(() => now + 12 * H + 60_000);
    api.home = OK;
    await s.session.refresh();
    expect(await retry(s)).toBe(true); // nothing left to try
    expect(said(s)).toContain("wasn't told you're home");
    expect(api.sent).toEqual([]);
  });

  it("the button does not send it late either", async () => {
    const { api, s } = await waiting(13 * H);
    api.home = OK;
    expect(await tellCrewOutcome(s.api, s.kv, A.id, PLAN)).toBe("late");
    expect(api.sent).toEqual([]);
  });

  it("too old and not said yet when the server ends the session: said then", async () => {
    const { api, s } = await waiting(13 * H);
    api.end();
    await s.session.refresh();
    expect(said(s)).toContain("never told");
  });
});
