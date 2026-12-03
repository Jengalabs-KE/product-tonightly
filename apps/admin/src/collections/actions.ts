"use server";

import { revalidatePath } from "next/cache";
import type { AdminResponse } from "../contract/admin.ts";
import { requireStaff } from "../server/session.ts";
import { runCollectionAction } from "./run.ts";

/**
 * The one door for the collections screen's buttons. The signed-in staff member comes from the
 * session (never from the form); the role, the input and every collection rule are checked again
 * in run.ts and in the database.
 */
export async function runCollectionForm(name: string, input: unknown): Promise<AdminResponse> {
  const staff = await requireStaff();
  const result = await runCollectionAction(staff, name, input);
  if (result.ok) revalidatePath("/collections", "layout");
  return result;
}
