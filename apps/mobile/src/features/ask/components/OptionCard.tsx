import { Pressable, View } from "react-native";
import { Button, Icon, IconButton, Photo, ProofLine, SourceLine, Surface, Tag, Text, TrustMark, radius, space, useTheme } from "@/src/shell/ui";
import type { AskOption } from "../model/contract";
import { isStale, metaLine, sentence } from "./format";
import { safeUrl } from "./actions";

export interface CardHandlers {
  onOpen: (o: AskOption) => void;
  onPlan?: (o: AskOption) => void;
  onSave?: (o: AskOption) => void;
  onLink: (url: string) => void;
  saved?: boolean;
}

/** "Their Instagram" → "their Instagram"; "Ticket page" → "the ticket page". */
export function sourceWords(label: string): string {
  return /^their /i.test(label) ? label.replace(/^Their/, "their") : `the ${label.charAt(0).toLowerCase()}${label.slice(1)}`;
}

/** The thumbnail beside a row: no photo in the data yet, so a quiet plain square (never a stock picture). */
const THUMB = space[16] + space[2];
const THUMB_COMPACT = space[12] + space[2];

function Proof({ o, now }: { o: AskOption; now: number }) {
  const src = o.sources[0];
  if (o.origin === "live" || o.trust !== "verified") {
    return src ? <SourceLine source={sourceWords(src.label)} checked={o.freshness.label.replace(/^checked /, "")} href={safeUrl(src.url) ?? undefined} verb={o.origin === "live" ? "Found on" : "From"} /> : <ProofLine text={sentence(o.freshness.label)} stale={isStale(o, now)} />;
  }
  return <ProofLine text={sentence(o.freshness.label)} stale={isStale(o, now)} />;
}

/** Short cautions (an age limit, "Sold out") read as a line, never hidden behind a tag; one tag per card is the kit's rule. */
const isShort = (t: string) => /^\d+\+$/.test(t) || t === "Sold out";

function Cautions({ o }: { o: AskOption }) {
  const short = o.cautions.filter(isShort);
  if (!short.length) return null;
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", columnGap: space[3] }}>
      {short.map((t) => <Text key={t} variant="footnote" color={t === "Sold out" ? "warning" : "text-2"} weight={600}>{t}</Text>)}
    </View>
  );
}

/** Longer cautions read as a line ("Allergy info not confirmed by the venue"). */
function CautionLines({ o }: { o: AskOption }) {
  const lines = o.cautions.filter((t) => !isShort(t));
  if (!lines.length) return null;
  return (
    <View style={{ gap: space[1] }}>
      {lines.map((t) => <Text key={t} variant="footnote" color="warning" weight={600}>{t}</Text>)}
    </View>
  );
}

/** Tilly's pick: the big card (prototype screen "Ask results"). */
export function PickCard({ o, now, h }: { o: AskOption; now: number; h: CardHandlers }) {
  const c = useTheme().colors;
  const canPlan = o.actions.some((a) => a.kind === "plan_this") && h.onPlan;
  const tickets = o.actions.find((a) => a.kind === "tickets") as { url: string } | undefined;
  return (
    <Surface>
      <Pressable role="button" aria-label={`${o.title}. ${metaLine(o, now)}. ${o.why}. Open`} onPress={() => h.onOpen(o)} testID={`option-${o.refId}`}>
        <Photo height={space[16] * 2 + space[6]} radius={space[0]} alt={o.title}>
          <View style={{ position: "absolute", top: space[3], left: space[3] }}><Tag kind="glass" icon="sparkle">My pick</Tag></View>
        </Photo>
      </Pressable>
      <View style={{ paddingHorizontal: space[4], paddingTop: space[3], paddingBottom: space[4], gap: space[2] }}>
        <Text variant="title-3" heading>{o.title}</Text>
        <Text variant="footnote" color="text-muted">{metaLine(o, now)}</Text>
        <TrustMark kind={o.trust} />
        {o.why ? (
          <View style={{ flexDirection: "row", gap: space[2], alignItems: "flex-start" }}>
            {/* A tick only for our own records: a web find's facts are not checked yet (G4, G8). */}
            <Icon name={o.origin === "database" ? "check-circle" : "info"} fill size={16} color={o.origin === "database" ? c.success : c["text-muted"]} />
            <Text variant="callout" style={{ flex: 1 }}>{o.why}</Text>
          </View>
        ) : null}
        <Cautions o={o} />
        <CautionLines o={o} />
        <Proof o={o} now={now} />
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space[2], marginTop: space[2], alignItems: "center" }}>
          {canPlan ? <View style={{ flexGrow: 1, minWidth: space[16] * 2 }}><Button size="sm" kind="tinted" icon="users-three" full onPress={() => h.onPlan!(o)} testID="plan-this">Plan this</Button></View> : null}
          {tickets ? <View style={{ flexGrow: 1, minWidth: space[16] * 2 }}><Button size="sm" kind="plain" icon="ticket" full onPress={() => h.onLink(tickets.url)}>Get tickets</Button></View> : null}
          <Button size="sm" kind="plain" onPress={() => h.onOpen(o)} label={o.origin === "live" ? `Open the source for ${o.title}` : `Details for ${o.title}`}>{o.origin === "live" ? "Source" : "Details"}</Button>
          {h.onSave && o.origin === "database" ? <IconButton icon="bookmark-simple" selected={h.saved} label={h.saved ? `Saved ${o.title}` : `Save ${o.title}`} onPress={() => h.onSave!(o)} /> : null}
        </View>
      </View>
    </Surface>
  );
}

/** The other results: a flat row (prototype "Ask results", cards two and three). */
export function OptionRow({ o, now, h, compact }: { o: AskOption; now: number; h: CardHandlers; compact?: boolean }) {
  const size = compact ? THUMB_COMPACT : THUMB;
  const pad = space[3];
  return (
    <Surface flat>
      <View style={{ flexDirection: "row", gap: space[3], padding: pad, alignItems: "flex-start" }}>
        <Pressable role="button" aria-label={`${o.title}. ${metaLine(o, now)}. ${o.trust}. Open`} onPress={() => h.onOpen(o)} style={{ flexDirection: "row", gap: space[3], flex: 1, alignItems: "flex-start", minHeight: size }} testID={`option-${o.refId}`}>
          <Photo quiet width={size} height={size} radius={radius.md} />
          <View style={{ flex: 1, gap: space[1] }}>
            <Text variant="headline" heading lines={1}>{o.title}</Text>
            <Text variant="footnote" color="text-muted">{metaLine(o, now)}</Text>
            {compact && o.why ? <Text variant="footnote" color={o.origin === "database" ? "success" : "text-2"} weight={600} lines={1}>{o.why}</Text> : null}
            <TrustMark kind={o.trust} />
            <Cautions o={o} />
          </View>
        </Pressable>
      </View>
      {/* Warnings always show, chat or not (plan/03 G4: unknown allergens read "not confirmed"). */}
      <View style={{ paddingHorizontal: pad, paddingBottom: pad, gap: space[1] }}>
        <CautionLines o={o} />
        {!compact || o.origin === "live" ? <Proof o={o} now={now} /> : null}
      </View>
    </Surface>
  );
}
