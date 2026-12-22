/**
 * A plan kept on the device by someone with no account (F4; plan/24 row PF27). It is only what the New plan form
 * held: nothing is on the server, so no friend can see it or join it, and nothing about the person is in it. At
 * sign-up or sign-in it becomes a real plan through `createPlan` and leaves the device.
 *
 * The apps keep the list their own way (the phone's secure store, the browser's storage). The rules are here.
 */
import { z } from "zod";
import { IsoDate, IsoTime, TimeRange } from "./common";
import { CreatePlanBody, Occasion, PlanMode, RequestCardInput } from "./plans";

/** The most one device keeps. A new one past this is refused, so nothing is dropped unseen. */
export const KEPT_PLANS_MAX = 5;

export const KeptPlan = z.strictObject({
  /** Made on the device. Never sent to the server. */
  id: z.string().regex(/^[A-Za-z0-9-]{4,40}$/),
  /** Only what the person typed. */
  title: z.string().trim().min(1).max(80).optional(),
  /** The name of what it starts from, to show in the list. Never sent: a takedown must be able to remove it. */
  targetName: z.string().max(80).optional(),
  occasion: Occasion,
  mode: PlanMode,
  tillyPicks: z.boolean(),
  planDate: IsoDate,
  window: TimeRange,
  /** The place, event or thing to do it starts from (or an Ask's list): IDs only. */
  cards: z.array(RequestCardInput).max(3),
  savedAt: IsoTime,
});
export type KeptPlan = z.infer<typeof KeptPlan>;

export function parseKeptPlan(x: unknown): KeptPlan | null {
  const p = KeptPlan.safeParse(x);
  return p.success ? p.data : null;
}

/** The name to show: what they typed, else "Plan with <place>", else the occasion's own word. */
export function keptPlanTitle(p: Pick<KeptPlan, "title" | "targetName">, occasionWord: string): string {
  return p.title ?? (p.targetName ? `Plan with ${p.targetName}` : occasionWord);
}

/** Its start time has gone by, so it cannot become a plan as it stands. */
export function keptPlanPassed(p: Pick<KeptPlan, "window">, now: Date): boolean {
  return Date.parse(p.window.start) <= now.getTime();
}

/** What `createPlan` is sent. The open vote or Simply decide is always said, so a plan link works on it. */
export function keptPlanBody(p: KeptPlan, withCards = true): z.input<typeof CreatePlanBody> {
  return {
    occasion: p.occasion,
    mode: p.mode,
    ...(p.title ? { title: p.title } : {}),
    ...(withCards && p.cards.length
      ? { request: { planDate: p.planDate, window: p.window, cards: p.cards } }
      : { planDate: p.planDate, proposedWindow: p.window }),
    settings: { tillyPicks: p.tillyPicks },
  };
}

export interface MovedPlan {
  plan: KeptPlan;
  planId: string;
  /** The plan was made, but what it started from is no longer listed. */
  pitchMissing: boolean;
}

const statusOf = (e: unknown): number => {
  const s = (e as { status?: unknown } | null)?.status;
  return typeof s === "number" ? s : 0;
};

/**
 * Makes each kept plan in the signed-in account, one at a time. `onMoved` is awaited after each, so the device
 * forgets it before the next is sent and an interrupted move never makes a plan twice.
 *
 * Kept (in `left`) for another try: a start time that has passed, and any failure. Offline, a server error or a
 * rate limit stops the run, so the rest are not sent into the same wall. A refused first pick (a place that has
 * closed, an event that is over) must not strand the plan: it is made without it.
 */
export async function moveKeptPlans(opts: {
  plans: KeptPlan[];
  create: (body: z.input<typeof CreatePlanBody>) => Promise<{ plan: { id: string } }>;
  onMoved: (id: string) => void | Promise<void>;
  now: Date;
}): Promise<{ moved: MovedPlan[]; left: KeptPlan[] }> {
  const moved: MovedPlan[] = [];
  const left: KeptPlan[] = [];
  let stopped = false;
  for (const plan of opts.plans) {
    if (stopped || keptPlanPassed(plan, opts.now)) {
      left.push(plan);
      continue;
    }
    let pitchMissing = false;
    let made: { plan: { id: string } };
    try {
      try {
        made = await opts.create(keptPlanBody(plan));
      } catch (e) {
        if (!plan.cards.length || ![400, 404, 409].includes(statusOf(e))) throw e;
        made = await opts.create(keptPlanBody(plan, false));
        pitchMissing = true;
      }
    } catch (e) {
      const status = statusOf(e);
      if (status === 0 || status === 429 || status >= 500) stopped = true;
      left.push(plan);
      continue;
    }
    await opts.onMoved(plan.id);
    moved.push({ plan, planId: made.plan.id, pitchMissing });
  }
  return { moved, left };
}
