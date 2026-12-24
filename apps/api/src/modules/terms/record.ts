import type { Tx } from "../../lib/db";

/** Whether the account has a record of agreeing to the terms of use, in any version. */
export async function hasAgreedToTerms(tx: Tx, userId: string): Promise<boolean> {
  const [r] = await tx<{ yes: boolean }[]>`
    select exists (select 1 from public.terms_records where user_id = ${userId} and document = 'terms_of_use') as yes`;
  return r!.yes;
}
