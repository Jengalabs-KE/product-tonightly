/** The reads that show a protecting choice (me/data/choices.ts), kept level with what the server has just taken. */
import { PLATFORM } from "@/src/shell/config";
import { useAnalytics, useApi } from "@/src/shell/Shell";
import { choose, useKept, useWanted } from "../me/data/choices";
import { useLoad } from "../me/data/load";
import { latestConsents, SETTINGS_LINES, type ConsentType } from "./consents";

/** Your profile with "who sees what". */
export function useMyProfile() {
  const api = useApi();
  const profile = useLoad(() => api.call("getMyProfile"), "my-profile");
  useKept("profile", (next) => profile.write(() => next as NonNullable<typeof profile.data>), profile.reload);
  return profile;
}

const NAME: Partial<Record<ConsentType, string>> = { sensitive_profile: "health facts" };
const nameOf = (type: ConsentType) => NAME[type] ?? SETTINGS_LINES.find((l) => l.type === type)?.label ?? "a permission";

/** Your consents, the withdrawals on their way, and how to send one. */
export function useConsents(opts: { onFocus?: boolean; enabled?: boolean } = {}) {
  const api = useApi();
  const analytics = useAnalytics();
  const consents = useLoad(() => api.call("listConsents"), "consents", opts.enabled ?? true, { onFocus: opts.onFocus });
  type Row = NonNullable<typeof consents.data>["consents"][number];
  useKept("consent", (row) => consents.write((d) => ({ ...d, consents: [...d.consents.filter((r) => !(r.type === row.type && r.at === row.at)), row as Row] })), consents.reload);
  const latest = latestConsents(consents.data?.consents ?? []);
  const wanted = useWanted("consent");
  return {
    consents,
    latest,
    saving: (type: ConsentType) => wanted(type) !== undefined,
    /** A yes on record that is not being taken back. */
    granted: (type: ConsentType) => wanted(type) ?? latest.get(type)?.granted === true,
    /** A withdrawal is its own row, against the words that were agreed to (docs/legal/07 rule 7). */
    withdraw: (type: ConsentType, wordingVersion: string) => choose({
      about: "consent",
      field: type,
      value: false,
      what: `turning off ${nameOf(type)}`,
      // Each consent is its own record: none waits for another, so each goes out in its own tap.
      queue: type,
      unsure: true,
      run: async () => (await api.call("recordConsent", { body: { type, granted: false, wordingVersion, surface: `${PLATFORM}.settings` } })).consent,
      ok: () => analytics.track("consent_declined", { type }),
    }),
  };
}
