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
  /** Set just before it is sent; cleared on a clear refusal. Still set means the account may already have it. */
  sentAt: IsoTime.optional(),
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

/** The account may already have this one: same day and occasion, and the same title when one was typed. */
function sameAs(p: KeptPlan) {
  return (s: AccountPlan) => s.planDate === p.planDate && s.occasion === p.occasion && (!p.title || s.title === p.title);
}

/** What `listPlans` says of a plan, as far as this file looks. */
export interface AccountPlan {
  title: string | null;
  occasion: string;
  planDate: string | null;
}

/**
 * Makes each kept plan in the signed-in account, one at a time. No plan is made twice by accident: `onSending`
 * marks it on the device before the call, `onRefused` takes the mark off after a clear refusal (4xx), and
 * `onMoved` removes it, each awaited. A plan that still has its mark (a lost reply, the app closed) is looked for
 * in the account first. If one like it is there it is not sent, but returned in `already`, to ask the person;
 * `again` is their yes. `read` gives the plan as the device has it now, or nothing when it has gone.
 *
 * Kept (in `left`) for another try: a start time that has passed, and any failure. Offline, a server error or a
 * rate limit stops the run, so the rest are not sent into the same wall. `unsure` are those that may or may not
 * have been made. A refused first pick (a place that has closed, an event that is over) must not strand the
 * plan: it is made without it.
 */
export async function moveKeptPlans(opts: {
  plans: KeptPlan[];
  create: (body: z.input<typeof CreatePlanBody>) => Promise<{ plan: { id: string } }>;
  onMoved: (id: string) => void | Promise<void>;
  onSending?: (id: string, at: string) => void | Promise<void>;
  onRefused?: (id: string) => void | Promise<void>;
  listPlans?: () => Promise<{ plans: AccountPlan[] }>;
  read?: (id: string) => KeptPlan | undefined | Promise<KeptPlan | undefined>;
  again?: boolean;
  now: Date;
}): Promise<{ moved: MovedPlan[]; left: KeptPlan[]; already: KeptPlan[]; unsure: KeptPlan[] }> {
  const moved: MovedPlan[] = [];
  const left: KeptPlan[] = [];
  const already: KeptPlan[] = [];
  const unsure: KeptPlan[] = [];
  let stopped = false;
  const stopOn = (status: number) => {
    if (status === 0 || status === 429 || status >= 500) stopped = true;
  };
  for (const listed of opts.plans) {
    if (stopped || keptPlanPassed(listed, opts.now)) {
      left.push(listed);
      continue;
    }
    const plan = opts.read ? await opts.read(listed.id) : listed;
    if (!plan) continue;
    if (plan.sentAt && !opts.again) {
      let there: boolean;
      try {
        if (!opts.listPlans) throw new Error("cannot look");
        there = (await opts.listPlans()).plans.some(sameAs(plan));
      } catch (e) {
        stopOn(statusOf(e));
        unsure.push(plan);
        left.push(plan);
        continue;
      }
      if (there) {
        already.push(plan);
        left.push(plan);
        continue;
      }
    }
    let pitchMissing = false;
    let made: { plan: { id: string } };
    try {
      await opts.onSending?.(plan.id, opts.now.toISOString());
      try {
        made = await opts.create(keptPlanBody(plan));
      } catch (e) {
        if (!plan.cards.length || ![400, 404, 409].includes(statusOf(e))) throw e;
        made = await opts.create(keptPlanBody(plan, false));
        pitchMissing = true;
      }
    } catch (e) {
      const status = statusOf(e);
      if (status >= 400 && status < 500 && status !== 408) await opts.onRefused?.(plan.id);
      else unsure.push(plan);
      stopOn(status);
      left.push(plan);
      continue;
    }
    await opts.onMoved(plan.id);
    moved.push({ plan, planId: made.plan.id, pitchMissing });
  }
  return { moved, left, already, unsure };
}
