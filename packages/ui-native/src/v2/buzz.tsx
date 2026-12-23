import { Linking, View } from "react-native";
import type { BuzzIconKind, BuzzSheetLike, BuzzTextLike } from "../buzz/types";
import { Button, Icon, Tag, Text, type IconName } from "./base";
import { Pressable } from "./press";
import { GroupedList, Sheet } from "./structure";
import { tokens } from "./tokens";
import { useTheme } from "./theme";

/* Buzz on v2 tokens (docs/product/19, UI plan 2.0). The pill is the neutral `pri` tag tone (soft Cobalt fill,
 * Cobalt text): never Jacaranda, never a red or warning colour, so it never looks like an ad. The app passes
 * ranking.buzzText() and ranking.buzzSheet(); the kit draws what it is given and decides nothing about buzz.
 * No label means nothing drawn. Posts are linked, never copied: the kit fetches nothing and shows no post
 * text or image. */

export type { BuzzIconKind, BuzzSheetLike, BuzzTextLike };

const ICON: Record<BuzzIconKind, IconName> = { flame: "fire", ticket: "ticket", bookmark: "bookmark-simple" };
const iconFor = (kind: BuzzIconKind): IconName => ICON[kind] ?? "fire";

/** The smallest tap target (44 by 44), from the tokens. */
const HIT = tokens.space["cell-min"];

/** Characters no one can see: the upper control characters, the soft hyphen, zero-width and text-direction marks. */
const UNSEEN = /[\u007f-\u009f\u00ad\u200b-\u200f\u2028-\u202e\u2060-\u2069\ufeff]/;

/** Only web links open. Anything else (javascript:, data:, tel:, a path, a space, control or unseen character inside) is no link. */
function webUrl(url: string | null | undefined): string | null {
  if (typeof url !== "string") return null;
  const u = url.trim();
  if (/\s/.test(u) || UNSEEN.test(u) || Array.from(u).some((ch) => ch.charCodeAt(0) < 32)) return null;
  return /^https?:\/\/[^/?#]+/i.test(u) ? u : null;
}

const openUrl = (url: string) => {
  Linking.openURL(url).catch(() => undefined);
};

export type BuzzPillProps = {
  /** ranking.buzzText(label), or null: then nothing is drawn. Leave it null on a card that shows a warning. */
  text: BuzzTextLike | null | undefined;
  /** On a photo: the kit's glass tag look, over a second layer of the same glass so it reads on a white photo. */
  onPhoto?: boolean;
  testID?: string;
};

/** The label on a card. Screen readers hear the full sentence. */
export function BuzzPill({ text, onPhoto, testID }: BuzzPillProps) {
  const theme = useTheme();
  if (!text || !text.pill) return null;
  const backing = onPhoto ? { backgroundColor: theme.colors["photo-glass"], borderRadius: tokens.radius.pill } : null;
  return (
    <View accessible aria-label={text.spoken} testID={testID} style={[{ alignSelf: "flex-start" }, backing]}>
      <Tag kind={onPhoto ? "glass" : "new"} icon={iconFor(text.icon)}>{text.pill}</Tag>
    </View>
  );
}

export type BuzzLineProps = {
  text: BuzzTextLike | null | undefined;
  /** Opens the "Where this buzz comes from" sheet. */
  onOpen: () => void;
};

/** The detail page line under the title. A tap opens the sheet. */
export function BuzzLine({ text, onOpen }: BuzzLineProps) {
  const theme = useTheme();
  if (!text || !text.line) return null;
  const muted = theme.colors["text-muted"];
  return (
    <Pressable role="button" aria-label={`${text.spoken} Where this buzz comes from`} onPress={onOpen}
      style={{ minHeight: HIT, minWidth: HIT, flexDirection: "row", alignItems: "center", gap: 6, alignSelf: "flex-start", maxWidth: "100%" }}>
      <Icon name={iconFor(text.icon)} size={15} color={muted} fill />
      <Text variant="footnote" color="text-muted" style={{ flexShrink: 1 }}>{text.line}</Text>
      <Icon name="caret-right" size={13} color={muted} />
    </Pressable>
  );
}

export type BuzzSheetProps = {
  /** ranking.buzzSheet(label, sources, now), or null: then nothing is drawn. */
  sheet: BuzzSheetLike | null | undefined;
  open: boolean;
  onClose: () => void;
  /** For Selling fast: the ticket page. Only an http or https link shows the button. */
  ticketHref?: string;
  /** Draw in place instead of over the screen (stories, tests). */
  inline?: boolean;
};

type SourceLink = BuzzSheetLike["links"][number];

/** What a screen reader calls each link: its source and time, numbered when two would still sound the same. */
function spokenNames(links: readonly SourceLink[]): Map<SourceLink, string> {
  const shown = links.filter((l) => webUrl(l.url));
  const base = (l: SourceLink) => `${l.source}, ${l.when}`;
  return new Map(shown.map((l) => {
    const same = shown.filter((o) => base(o) === base(l));
    return [l, same.length > 1 ? `${base(l)}, link ${same.indexOf(l) + 1}` : base(l)];
  }));
}

/** One counted source: its name and time, and a link out when the link is a web link. */
function SourceLine({ link, name }: { link: SourceLink; name?: string }) {
  const url = webUrl(link.url);
  return (
    <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
      <Text variant="footnote" color="text-muted" style={{ flex: 1 }}>{`${link.source} · ${link.when}`}</Text>
      {url ? (
        <Pressable role="link" aria-label={`Open source: ${name}`} onPress={() => openUrl(url)}
          style={{ minHeight: HIT, minWidth: HIT, alignItems: "flex-end", justifyContent: "center" }}>
          <Text variant="label" color="primary-text">Open source</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

/** "Where this buzz comes from": the label, one line per source family with its links, and how it is counted. */
export function BuzzSheet({ sheet, open, onClose, ticketHref, inline }: BuzzSheetProps) {
  if (!sheet) return null;
  const pad = { paddingHorizontal: tokens.space.gutter };
  const row = { paddingHorizontal: tokens.space.gutter, paddingVertical: 11, gap: 2 };
  const ticket = sheet.ticketLine ? webUrl(ticketHref) : null;
  const families = sheet.families ?? [];
  const links = sheet.links ?? [];
  const known = new Set(families.map((f) => f.family));
  const loose = links.filter((l) => !known.has(l.family));
  const names = spokenNames(links);
  const line = (l: SourceLink, i: number) => <SourceLine key={`${i}|${l.url}`} link={l} name={names.get(l)} />;
  const rows = families.map((f) => (
    <View key={f.family} style={row}>
      <Text variant="body">{f.text}</Text>
      {links.filter((l) => l.family === f.family).map(line)}
    </View>
  ));
  if (loose.length) {
    rows.push(<View key="|loose" style={row}>{loose.map(line)}</View>);
  }
  return (
    // Source rows do not fit in half a screen: open tall, so the footer and Done are in view.
    <Sheet open={open} title={sheet.title} onClose={onClose} inline={inline} grouped detent={rows.length ? "large" : "medium"}>
      <View style={{ gap: 12, paddingTop: 8 }}>
        {sheet.text ? (
          <View style={[pad, { gap: 8 }]}>
            <BuzzPill text={sheet.text} />
            <Text variant="body" color="text-2">{sheet.text.line}</Text>
          </View>
        ) : null}
        {sheet.ticketLine ? (
          <View style={[pad, { gap: 8 }]}>
            <Text variant="body">{sheet.ticketLine}</Text>
            {ticket ? <Button size="sm" icon="ticket" onPress={() => openUrl(ticket)}>Get tickets</Button> : null}
          </View>
        ) : null}
        {rows.length ? <GroupedList inset={tokens.space.gutter}>{rows}</GroupedList> : null}
        <Text variant="footnote" color="text-muted" style={pad}>{sheet.footer}</Text>
        <View style={pad}><Button kind="tinted" full onPress={onClose}>Done</Button></View>
      </View>
    </Sheet>
  );
}
