/**
 * Ask level 1, answered from our own hub with no paid key (B28, plan/13 section 3.3).
 *
 * One route, two readers:
 *
 * - **No model host switched on** (`TILLY_MODEL_PROVIDER` unset, `fixture` or `off`): the finder's rules
 *   read the Ask and our places and events answer it. Nothing is booked against the person's month or
 *   the company breakers, because nothing is paid, and level 2 (the live web) does not run on this route.
 * - **A model host switched on** (`TILLY_MODEL_PROVIDER=http` or `openai-compat`, with its key; on staging the
 *   free-host chain, `TILLY_MODEL_CHAIN=groq,cerebras,gemini`, plan/19 row 1.11): the same call goes through
 *   the model's parse behind the existing switch, the per-person month and the company breakers
 *   (router.ts `paidStep`). If the breaker trips, or every free host is at its limit, the finder falls back
 *   to the rules by itself. A chain with no host that has both a key and a model counts as `off`: rules.
 *
 * Adding a key later changes only the settings. Either way every card is a hub record: its place or
 * event id and the date it was checked, never anything made up (`verifyCards`). Level 2 (the live web)
 * is the finder's own next step and is not decided here.
 *
 * The one line `stream.ts` needs (listed in the hand-over; this part does not edit that file): replace
 *
 *   const answer = await rt.tilly.finder.ask(asker.user, text, { requestId: runId, previous, signal, onEvent });
 *
 * with
 *
 *   const { answer } = await askLevel1(rt, asker.user, text, { requestId: runId, previous, signal, onEvent });
 */
import type { AskOptions } from "../../../../../services/agents/src/finder/router";
import type { FinderAnswer } from "../../../../../services/agents/src/finder/answer";
import { capMessage, verifyCards, type CardCheck } from "../../../../../services/agents/src/finder/level1";
import type { UserContext } from "../../../../../services/agents/src/types";

/** Signed-out visitors get 10 Asks a day (stream.ts ANON_ASKS); members and Plan guests get the finder's own cap. */
export const ANON_ASKS_PER_DAY = 10;

export type Level1Route = "rules" | "model";

/** The parts of the Ask runtime this file reads, so a test can pass a finder and nothing else. */
export interface Level1Runtime {
  tilly: { finder: { ask(user: UserContext, text: string, opts?: AskOptions): Promise<FinderAnswer> } };
  setup: { modes: { model: "fixture" | "live" | "off" } };
  limits: { requestsPerDay: number };
}

/** The model is used only when a host is switched on; every other setting means the rules. */
export function level1Route(modelMode: "fixture" | "live" | "off"): Level1Route {
  return modelMode === "live" ? "model" : "rules";
}

export interface Level1Result {
  answer: FinderAnswer;
  route: Level1Route;
  /** Cards kept and dropped by the hub check (dropped should always be 0). */
  check: CardCheck;
}

export async function askLevel1(rt: Level1Runtime, user: UserContext, text: string, opts: AskOptions = {}): Promise<Level1Result> {
  const route = level1Route(rt.setup.modes.model);
  const raw = await rt.tilly.finder.ask(user, text, { ...opts, rulesOnly: opts.rulesOnly || route === "rules" });
  const { answer, check } = verifyCards(raw, { allowLive: route === "model" });
  if (answer.kind === "rate_limited") {
    // The line says the real cap for this person: 20 for members and Plan guests, 10 for visitors.
    const perDay = user.signedIn ? rt.limits.requestsPerDay : ANON_ASKS_PER_DAY;
    return { answer: { ...answer, message: capMessage(perDay, user.signedIn) }, route, check };
  }
  return { answer, route, check };
}
