"use server";

import type { AdminResponse } from "../contract/admin.ts";
import { requireStaff } from "../server/session.ts";
import { runTesterAction } from "./run.ts";

/** The testers screen's buttons. Who is asking comes from the session, never from the form. */
export async function makeTesterCode(input: { label: string; phone: string; endsOn: string }): Promise<AdminResponse> {
  return runTesterAction(await requireStaff("testers"), "tester.make", input);
}

export async function cancelTester(id: string): Promise<AdminResponse> {
  return runTesterAction(await requireStaff("testers"), "tester.cancel", { id });
}
