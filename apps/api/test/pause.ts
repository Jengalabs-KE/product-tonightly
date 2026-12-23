/** Test set-up for the console's pause switches: a row as `admin.set_pause` writes it. Made-up reason. */
import { randomUUID } from "node:crypto";
import type { TestEnv } from "./helpers";

type Scope = "all" | "agent" | "venue" | "city";

export async function pause(env: TestEnv, scope: Scope, target: string | null = null): Promise<void> {
  await env.admin.sql`insert into public.agent_pauses (scope, target, set_by, reason) values (${scope}, ${target}, ${randomUUID()}, 'Made-up reason nobody outside reads')`;
}

/** Lifts every pause as the console does (the end is set to now; the row stays as the record). */
export async function lift(env: TestEnv): Promise<void> {
  await env.admin.sql`update public.agent_pauses set until = now() - interval '1 second' where until is null or until > now()`;
}
