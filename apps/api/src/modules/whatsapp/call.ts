import { Context } from "hono";
import { routes, type ResponseOf, type RouteName } from "@tonightly/contracts";
import type { Deps } from "../../deps";
import { bad } from "../../lib/errors";
import type { Handler, HandlerCtx } from "../../lib/http";
import { planHandlers } from "../plans/routes";
import { userHandlers } from "../users/routes";
import { voteHandlers } from "../votes/routes";

/** B09's handlers the WhatsApp adapters call, so a vote or a join on WhatsApp follows exactly the app's rules. */
const HANDLERS = { ...planHandlers, ...voteHandlers, updateMe: userHandlers.updateMe };

export interface Caller {
  userId: string;
  kind: "member" | "guest";
}

/**
 * Calls a B09 route handler in process, as this person, with its input checked against the
 * contract first. No HTTP, no rate-limit class (the WhatsApp number has its own limits); the
 * handler's own rules and checks all apply.
 *
 * There is no web request, so the handler gets an empty one: any header it reads is simply not there. For a
 * join that means no guest token, so it adds or finds the member and never moves a guest place (plans/guest-place.ts).
 */
export async function callAs<N extends RouteName>(
  deps: Deps,
  name: N,
  who: Caller,
  input: { params?: Record<string, string>; body?: unknown } = {},
): Promise<ResponseOf<N>> {
  const def = routes[name] as { params?: { safeParse(v: unknown): { success: boolean; data?: unknown } }; body?: { safeParse(v: unknown): { success: boolean; data?: unknown } } };
  const fn = (HANDLERS as Record<string, Handler<RouteName> | undefined>)[name];
  if (!fn) throw new Error(`no handler for ${name}`);
  const parse = (schema: typeof def.params, value: unknown, where: string) => {
    if (!schema) return where === "body" ? undefined : {};
    const r = schema.safeParse(value);
    if (!r.success) throw bad(`Check the ${where}.`);
    return r.data;
  };
  const auth = { userId: who.userId, sessionId: "whatsapp", kind: who.kind };
  const ctx = {
    deps,
    auth,
    user: auth,
    ip: "whatsapp",
    deviceId: null,
    c: new Context(new Request("http://whatsapp.invalid/")),
    params: parse(def.params, input.params ?? {}, "params"),
    query: {},
    body: parse(def.body, input.body, "body"),
  } as unknown as HandlerCtx<RouteName>;
  return (await fn(ctx)) as ResponseOf<N>;
}
