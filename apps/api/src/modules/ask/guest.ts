/**
 * Ask Tilly for a guest on a plan link (plan/19 1.1). The same finder as signed-in Tilly, over the
 * same listings, built for one question with everything that costs or writes switched off:
 *
 * - **No model host.** The question is read with the finder's rules, in this process. The area and
 *   the time are then set to the plan's own, whatever the question says.
 * - **Nobody's profile.** The finder gets no limits, no account and no member: only the guest's
 *   words, the plan's area and its time. Limits typed into the question still count.
 * - **Nothing written or booked.** No demand signal, no queue item, no stored text, no run record,
 *   no live web. The cards go out without their actions.
 */
import type { GuestAskResult } from "@tonightly/contracts";
import { ruleTopic } from "../../../../../services/agents/src/finder/level1";
import { searchable } from "../../../../../services/agents/src/finder/rules";
import type { Deps } from "../../deps";
import {
  COPY,
  DEFAULT_TAGS,
  Finder,
  AuditLog,
  NAIROBI,
  ruleParse,
  asksInSwahili,
  goodToKnow,
  saysWhyNoBars,
  type FinderAnswer, type FinderOption,
  type ModelProvider,
  type StructuredQuery,
} from "./agents";
import { askRuntime } from "./runtime";
import { stillShowable } from "./stream";

/** What of the plan Tilly may use. Nothing about any person is here on purpose. */
export interface PlanSetting {
  planId: string;
  area: string | null;
  /** The plan's time (its window, else its date). */
  start: Date | null;
  end: Date | null;
  date: string | null;
}

type When = NonNullable<StructuredQuery["when"]>;

const UNSURE = "I'm not sure what you're after. Try a food or something to do, like \"nyama choma\" or \"go-karting\".";

/** The plan's time as the finder's "when": the city's date and the part of the day it starts in. */
export function whenOf(s: Pick<PlanSetting, "start" | "date">): When | undefined {
  if (!s.start) return s.date ? { kind: "date", date: s.date } : undefined;
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Nairobi", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", hourCycle: "h23",
  }).formatToParts(s.start);
  const get = (t: string) => parts.find((p) => p.type === t)!.value;
  const hour = Number(get("hour"));
  let date = `${get("year")}-${get("month")}-${get("day")}`;
  // The city day starts at 05:00: 01:00 on Sunday is still Saturday night.
  if (hour < 5) date = new Date(Date.parse(`${date}T00:00:00Z`) - 86_400_000).toISOString().slice(0, 10);
  const partOfDay: When["partOfDay"] = hour < 5 || hour >= 23 ? "late" : hour >= 17 ? "night" : hour >= 12 ? "afternoon" : "morning";
  return { kind: "date", date, partOfDay };
}

const pickOf = (o: FinderOption) => ({
  kind: o.kind === "event" ? ("event" as const) : ("place" as const),
  refId: o.refId,
  name: o.title,
  meta: o.why || null,
  cautions: o.cautions,
});

const hubOptions = (os: FinderOption[]) => os.filter((o) => o.origin === "database" && /^[0-9a-f-]{36}$/i.test(o.refId)).slice(0, 5);
const hubOnly = (os: FinderOption[]) => hubOptions(os).map(pickOf);

/** Nothing fits the guest's question: the closest, or the places to check for a food need, never "there is none". */
export function guestNothing(answer: FinderAnswer, where: string): { message: string; picks: ReturnType<typeof pickOf>[] } {
  const none = answer.kind === "no_results" ? answer : undefined;
  const toCheck = hubOnly(none?.toCheck ?? []);
  if (toCheck.length > 0) return { message: `No place${where} is confirmed to fit yet. These are places to check with them first.`, picks: toCheck };
  const closest = hubOnly(none?.closest ?? []);
  const message =
    closest.length > 0
      ? `I couldn't find that${where} for this plan's time. These are the closest on our list.`
      : `I don't know of anything like that${where} for this plan's time. Try other words.`;
  return { message, picks: closest };
}

export async function askForPlan(deps: Deps, setting: PlanSetting, question: string): Promise<GuestAskResult> {
  const rt = await askRuntime(deps);
  const now = rt.clock.now();
  if (setting.end && setting.end <= now) return { kind: "nothing", message: "This plan's time has passed.", picks: [] };

  const areas = await rt.catalog.areaRows();
  const area = setting.area && setting.area.length <= 40 ? setting.area : undefined;
  const near = area ? await rt.catalog.nearAreas(area) : [];
  const vocabulary = { areas: areas.flatMap((a) => [a.name, ...a.aliases]), tags: DEFAULT_TAGS };

  const read = ruleParse(question, vocabulary);
  const query: StructuredQuery = {
    ...read,
    topic: ruleTopic(question, read) === "off_topic" ? "off_topic" : "going_out",
    // The plan's own area and time, never the question's.
    area,
    near: true,
    nearMe: undefined,
    when: whenOf(setting),
    clarify: searchable(read) ? undefined : { question: "vague", options: ["Food", "Something to do"] },
  };
  // The finder's reading step, answered here: no host is called and nothing leaves the process.
  const reader: ModelProvider = {
    name: "plan-reader",
    complete: async () => ({
      text: JSON.stringify(query), usage: { inputTokens: 0, outputTokens: 0 }, model: "rules", tier: "small", costUsd: 0,
    }),
  };
  const finder = new Finder({
    model: reader,
    tools: { ...rt.tilly.tools, queue: { insert: async () => ({ queueId: "" }) } },
    clock: rt.clock,
    ids: { next: (prefix: string) => `${prefix}_guest` },
    audit: new AuditLog(rt.clock, 20),
    tz: NAIROBI,
    vocabulary,
    nearAreas: () => near,
    liveWeb: false,
    // Every question goes to the reader above: a rules-first read would keep the question's area and time.
    rulesFirst: false,
  });
  const answer = await stillShowable(
    deps,
    await finder.ask(
      {
        userId: `plan-guest:${setting.planId}`, city: "Nairobi", channel: "web",
        limits: { diet: [], allergies: [], noAlcohol: false }, signedIn: false, phoneVerified: false, liveWebAllowed: false,
      },
      question,
      // `planId`: picks for a plan, so no card carries one person's reason.
      { planId: setting.planId },
    ),
  );

  // The way home is said also when it was asked for together with a place.
  /** The lines under the picks, from the picks that are shown. */
  const under = (shown: FinderOption[]) => {
    const lines = goodToKnow(shown, "notes" in answer ? answer.notes : [], asksInSwahili(question), question);
    return lines.length ? { goodToKnow: lines } : {};
  };
  const ride = "notes" in answer && answer.notes.includes(COPY.goingHome) ? ` ${COPY.goingHome}` : "";
  // Why no bar is among the picks, when somebody under 18 comes along.
  const age = ("notes" in answer ? answer.notes : []).filter(saysWhyNoBars).map((n) => ` ${n}`).join("");
  if (answer.kind === "options") {
    const picks = hubOnly(answer.options);
    if (picks.length > 0) return { kind: "picks", message: `${answer.intro}${ride}${age}`, picks, ...under(hubOptions(answer.options)) };
  }
  if (answer.kind === "options" || answer.kind === "no_results") {
    const where = area ? ` around ${area}` : "";
    // An area staff have left out for the plan's time says so first, as it does to a member.
    const from = setting.start ?? (setting.date ? new Date(`${setting.date}T18:00:00+03:00`) : now);
    const hidden = area ? await rt.catalog.hiddenArea([area], { from, to: setting.end ?? from }) : undefined;
    const none = guestNothing(answer, where);
    return { kind: "nothing", message: `${hidden ? hidden.sentence : none.message}${ride}${age}`, picks: none.picks, ...under(answer.kind === "no_results" ? [...(answer.toCheck ?? []), ...answer.closest].filter((o) => none.picks.some((p) => p.refId === o.refId)) : []) };
  }
  if (answer.kind === "off_topic" || answer.kind === "refused") return { kind: "refused", message: answer.message, picks: [] };
  const ownWords = under([]).goodToKnow;
  return { kind: "unsure", message: ownWords ? `${UNSURE} ${ownWords[0]}` : UNSURE, picks: [] };
}
