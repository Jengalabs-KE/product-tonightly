/**
 * pxterms: proof of who agreed to which terms, and when (`public.terms_records`, append-only).
 * The database sets the time and keeps one row per account, document and version, so an app may send the
 * same answer again after a lost reply. An account without a record is asked at its next sign-in
 * (`askTerms`, auth/sessions.ts).
 */
import type { TermsDocument } from "@tonightly/contracts";
import { isoReq } from "../../lib/db";
import { handler, type Handlers } from "../../lib/http";

export const termsHandlers: Handlers = {
  recordTerms: handler("recordTerms", ({ deps, user, body }) =>
    deps.db.service(user.userId, async (tx) => {
      await tx`
        insert into public.terms_records (user_id, document, version) values (${user.userId}, ${body.document}, ${body.version})
        on conflict (user_id, document, version) do nothing`;
      const [r] = await tx<{ document: TermsDocument; version: string; createdAt: Date }[]>`
        select document, version, created_at from public.terms_records
         where user_id = ${user.userId} and document = ${body.document} and version = ${body.version}`;
      return { record: { document: r!.document, version: r!.version, at: isoReq(r!.createdAt) } };
    }),
  ),
};
