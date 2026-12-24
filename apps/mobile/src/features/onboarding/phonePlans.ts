import { ApiCallError, KEPT_PLANS_MAX, moveKeptPlans, parseKeptPlan, type Client, type KeptPlan } from "@tonightly/contracts";
import type { Kv } from "@/src/shell/kv";

/**
 * No-account mode: plans kept on this phone (plan/24 row PF27), made into real plans at sign-up or sign-in. The
 * rules are in @tonightly/contracts (kept-plans.ts). One key per plan, because the phone's secure store takes
 * only small values.
 */
const slot = (i: number) => `plansy.phone.plan.${i}`;
export const PHONE_PLAN_KEYS: readonly string[] = Array.from({ length: KEPT_PLANS_MAX }, (_, i) => slot(i));

async function entries(kv: Kv): Promise<Array<{ key: string; plan: KeptPlan | null }>> {
  return Promise.all(PHONE_PLAN_KEYS.map(async (key) => {
    try {
      const raw = await kv.get(key);
      return { key, plan: raw ? parseKeptPlan(JSON.parse(raw)) : null };
    } catch {
      return { key, plan: null };
    }
  }));
}

/** Newest first. */
export async function readPhonePlans(kv: Kv): Promise<KeptPlan[]> {
  return (await entries(kv)).flatMap((e) => (e.plan ? [e.plan] : [])).sort((a, b) => b.savedAt.localeCompare(a.savedAt));
}

/** "full": the phone already keeps as many as it can. "failed": it would not store it. */
export async function keepPhonePlan(kv: Kv, plan: KeptPlan): Promise<"kept" | "full" | "failed"> {
  if (!parseKeptPlan(plan)) return "failed";
  const free = (await entries(kv)).find((e) => !e.plan);
  if (!free) return "full";
  try {
    await kv.set(free.key, JSON.stringify(plan));
    return "kept";
  } catch {
    return "failed";
  }
}

export async function removePhonePlan(kv: Kv, id: string): Promise<void> {
  const found = (await entries(kv)).find((e) => e.plan?.id === id);
  if (found) await kv.remove(found.key).catch(() => undefined);
}

/**
 * Takes the name and the pick off each kept plan whose place, event or thing to do is no longer listed (a takedown,
 * say). The plan and the person's own title stay. Stops at the first other failure (offline, too many calls); what was
 * not checked stays. Returns the list as it is now.
 */
export async function prunePhonePlans(api: Pick<Client, "call">, kv: Kv): Promise<KeptPlan[]> {
  const gone = new Set<string>();
  asking: for (const p of await readPhonePlans(kv)) {
    for (const c of p.cards) {
      const id = (c.placeId ?? c.eventId ?? c.activityId)!;
      try {
        if (c.placeId) await api.call("getPlace", { params: { placeId: id } });
        else if (c.eventId) await api.call("getEvent", { params: { eventId: id } });
        else await api.call("getActivity", { params: { activityId: id } });
      } catch (e) {
        // Only our API's own "not found": a wrong address or a proxy also answers 404.
        if (e instanceof ApiCallError && e.status === 404 && e.code === "not_found") gone.add(id);
        else break asking;
      }
    }
  }
  // Read again: a plan may have been kept, moved or removed while we were asking.
  if (gone.size) {
    for (const { key, plan } of await entries(kv)) {
      const cards = plan?.cards.filter((c) => !gone.has((c.placeId ?? c.eventId ?? c.activityId)!));
      if (plan && cards && cards.length < plan.cards.length) {
        await kv.set(key, JSON.stringify({ ...plan, cards, targetName: undefined })).catch(() => undefined);
      }
    }
  }
  return readPhonePlans(kv);
}

async function mark(kv: Kv, id: string, sentAt: string | undefined, still: () => boolean): Promise<void> {
  const found = (await entries(kv)).find((e) => e.plan?.id === id);
  // Looked at after the read: the phone is cleared as an account leaves, and nothing of theirs is written back.
  if (!still()) throw new Error("The account left this phone.");
  if (found?.plan) await kv.set(found.key, JSON.stringify({ ...found.plan, sentAt }));
}

/**
 * After sign-in: the kept plans (or just `only`) become plans in the account and leave the phone.
 * `again` is the person's yes to adding one the account seems to have already. `still`: false once the account has
 * left this phone; then nothing is sent or written.
 */
export async function movePhonePlans(api: Pick<Client, "call">, kv: Kv, only?: string, now = new Date(), again = false, still: () => boolean = () => true) {
  const plans = (await readPhonePlans(kv)).filter((p) => only === undefined || p.id === only);
  return moveKeptPlans({
    plans,
    read: async (id) => (await readPhonePlans(kv)).find((p) => p.id === id),
    create: (body) => api.call("createPlan", { body }),
    listPlans: () => api.call("listPlans"),
    onSending: (id, at) => mark(kv, id, at, still),
    onRefused: (id) => mark(kv, id, undefined, still).catch(() => undefined),
    onMoved: (id) => removePhonePlan(kv, id),
    again,
    now,
  });
}

/** "You have 1 plan and 2 saves on this phone. They move to your account." Null when nothing is kept. */
export function onPhoneLine(plans: number, saves: number): string | null {
  const count = (n: number, one: string) => (n > 0 ? `${n} ${one}${n === 1 ? "" : "s"}` : null);
  const what = [count(plans, "plan"), count(saves, "save")].filter(Boolean).join(" and ");
  if (!what) return null;
  return `You have ${what} on this phone. ${plans + saves === 1 ? "It moves" : "They move"} to your account.`;
}
