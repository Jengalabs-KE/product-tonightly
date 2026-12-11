/**
 * What a tap on a card does. Records open their own pages (B13); a live find opens its source. "Plan
 * this" opens New plan with the records; a live find cannot start a Plan until it is a record (it has
 * no ID yet).
 */
import type { Analytics } from "@tonightly/analytics";
import type { Client } from "@tonightly/contracts";
import { Linking } from "react-native";
import { messageFor } from "@/src/shell/api";
import type { AskOption } from "../model/contract";

export interface Nav {
  push(href: string): void;
}

/** Only web links leave the app; anything else in a source field is ignored. */
export function safeUrl(u: string | undefined): string | null {
  return u && /^https:\/\/[^\s]+$/.test(u) ? u : null;
}

export function openLink(url: string | undefined): void {
  const u = safeUrl(url);
  if (u) void Linking.openURL(u).catch(() => undefined);
}

/** New plan with these pitched: one record as `placeId` or `eventId`, several as `cards=place:<id>,event:<id>`. */
export function planHref(options: AskOption[]): string {
  const records = options.filter((o) => o.origin === "database").slice(0, 3);
  const [first] = records;
  const query = records.length === 1 && first
    ? `${first.kind}Id=${encodeURIComponent(first.refId)}`
    : `cards=${encodeURIComponent(records.map((o) => `${o.kind}:${o.refId}`).join(","))}`;
  return `/crew/pick/new-plan?${query}`;
}

export function openOption(d: { nav: Nav; analytics: Analytics }, o: AskOption, position: number, runId: string | undefined): void {
  if (runId && /^[0-9a-f-]{36}$/i.test(runId)) d.analytics.track("ask_result_tapped", { run_id: runId, position, label: o.trust });
  if (o.origin === "database") d.nav.push(o.kind === "place" ? `/place/${o.refId}` : `/event/${o.refId}`);
  else openLink(o.sources[0]?.url);
}

/** Saves a record for a member. Returns an error sentence, or null when saved. */
export async function saveOption(api: Client, o: AskOption): Promise<string | null> {
  if (o.origin !== "database") return "Live finds can be saved once our team has checked them.";
  try {
    await api.call("createSave", { body: o.kind === "place" ? { placeId: o.refId } : { eventId: o.refId } });
    return null;
  } catch (e) {
    return messageFor(e);
  }
}
