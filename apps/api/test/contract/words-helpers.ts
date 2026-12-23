import type { TestEnv } from "../helpers";

/** Runs the nightly retention job, as the worker does, and checks that the named step ran without failing. */
export async function sweepStep(env: TestEnv, step: string): Promise<void> {
  const [r] = await env.deps.db.service(null, (tx) => tx<{ r: Record<string, unknown> }[]>`select private.retention_sweep() as r`);
  if (!(step in r!.r) || String(r!.r[step]).startsWith("failed")) throw new Error(`${step}: ${String(r!.r[step])}`);
}
