// pxterms: proof of which terms an account agreed to, and when. The apps send one record when the box is
// ticked; the server sets the time. The same account, document and version again adds nothing.
import { z } from "zod";
import { IsoTime } from "./common";
import type { RouteDef } from "./routes";

/** Every version a person may have agreed to, by document (docs/legal/02 and 01). A new version is added here
 * before an app sends it; the old ones stay, for installed apps from before. */
export const TERMS_VERSIONS = {
  terms_of_use: ["TOU-1"],
  privacy_notice: ["PN-1"],
} as const satisfies Record<string, readonly string[]>;
export const TermsDocument = z.enum(["terms_of_use", "privacy_notice"]);
export type TermsDocument = z.infer<typeof TermsDocument>;

export const RecordTermsBody = z
  .strictObject({ document: TermsDocument, version: z.string().max(20) })
  .refine((b) => (TERMS_VERSIONS[b.document] as readonly string[]).includes(b.version), { message: "That version isn't known.", path: ["version"] });
export type RecordTermsBody = z.infer<typeof RecordTermsBody>;

/** `at`: when the server first took it, also for a repeat. */
export const TermsRecord = z.object({ document: TermsDocument, version: z.string(), at: IsoTime });
export const TermsRecordResponse = z.object({ record: TermsRecord });

/** `agreed`: there is a record of the terms of use, in any version. `version`: the newest one on record. Nothing more. */
export const MyTermsResponse = z.object({ agreed: z.boolean(), version: z.string().nullable() });

const r = <const T extends RouteDef>(def: T): T => def;

export const termsRoutes = {
  getMyTerms: r({ method: "GET", path: "/me/terms", access: "member", limit: "read", response: MyTermsResponse, status: 200,
    summary: "Whether you have agreed to the terms of use, and to which version. Only your own record." }),
  recordTerms: r({ method: "POST", path: "/me/terms", access: "member", limit: "write", body: RecordTermsBody,
    response: TermsRecordResponse, status: 201,
    summary: "Keep that you agreed to a version of the terms. The server sets the time; a repeat adds nothing." }),
} as const;
