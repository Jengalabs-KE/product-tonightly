import { Fire } from "phosphor-react-native";
import { Linking, View } from "react-native";
import { Pressable } from "../v2/press";
import { badgeColors } from "../components/Badge";
import { Button } from "../components/Button";
import { Icon } from "../components/Icon";
import { Sheet } from "../components/Sheet";
import { Text } from "../components/Text";
import { fontFor, useTheme } from "../theme";
import type { BuzzIconKind, BuzzSheetLike, BuzzTextLike } from "./types";

/* B46 buzz (docs/product/19, card spec). A neutral pill ("promo" tone), never the brand accent, so it never
 * reads as an ad. The app passes ranking.buzzText() and ranking.buzzSheet(); no label means nothing drawn. */

function BuzzIcon({ kind, size, color }: { kind: BuzzIconKind; size: number; color: string }) {
  if (kind === "flame") {
    return (
      <View style={{ width: size, height: size }} aria-hidden importantForAccessibility="no-hide-descendants">
        <Fire size={size} weight="fill" color={color} />
      </View>
    );
  }
  return <Icon name={kind === "ticket" ? "ticket" : "bookmark-simple"} size={size} weight="fill" color={color} />;
}

export type BuzzPillProps = {
  /** ranking.buzzText(label), or null: then nothing is drawn. Leave it null on cards marked Sold out,
   * Cancelled or Not re-checked yet (ranking.buzzAllowedWith) and inside Huddle vote cards. */
  text: BuzzTextLike | null | undefined;
  testID?: string;
};

/** The label on a card, under the title line. Screen readers hear the full sentence. */
export function BuzzPill({ text, testID }: BuzzPillProps) {
  const theme = useTheme();
  if (!text) return null;
  const { bg, fg } = badgeColors(theme.colors, "promo");
  return (
    <View accessible aria-label={text.spoken} testID={testID} data-buzz={text.icon}
      style={{ flexDirection: "row", alignItems: "center", gap: 4, minHeight: 22, paddingHorizontal: 8, borderRadius: 999, backgroundColor: bg, alignSelf: "flex-start" }}>
      <BuzzIcon kind={text.icon} size={13} color={fg} />
      <Text variant="caption" color="inherit" style={[fontFor(theme, "body", 700), { color: fg, fontSize: 11, lineHeight: 14, letterSpacing: 0.3 }]}>{text.pill}</Text>
    </View>
  );
}

export type BuzzLineProps = {
  text: BuzzTextLike | null | undefined;
  /** Opens the "Where this buzz comes from" sheet. */
  onOpen: () => void;
};

/** The detail page line under the title. Tapping it opens the sheet. */
export function BuzzLine({ text, onOpen }: BuzzLineProps) {
  const theme = useTheme();
  if (!text) return null;
  return (
    <Pressable role="button" aria-label={`${text.spoken} Where this buzz comes from`} aria-haspopup="dialog" onPress={onOpen} hitSlop={12}
      style={{ flexDirection: "row", alignItems: "center", gap: 6, alignSelf: "flex-start" }}>
      <BuzzIcon kind={text.icon} size={15} color={theme.colors["text-muted"]} />
      <Text variant="caption" color="muted">{text.line}</Text>
    </Pressable>
  );
}

export type BuzzSheetProps = {
  /** ranking.buzzSheet(label, sources, now), or null: then nothing is drawn. */
  sheet: BuzzSheetLike | null | undefined;
  open: boolean;
  onClose: () => void;
  /** For Selling fast: the ticket page. */
  ticketHref?: string;
  inline?: boolean;
};

/** "Where this buzz comes from": one line per family, credit links, and how it is counted. */
export function BuzzSheet({ sheet, open, onClose, ticketHref, inline }: BuzzSheetProps) {
  if (!sheet) return null;
  return (
    <Sheet open={open} title={sheet.title} onClose={onClose} inline={inline}>
      <View style={{ gap: 12 }}>
        <Text variant="body">{sheet.text.line}</Text>
        {sheet.ticketLine ? (
          <View style={{ gap: 8 }}>
            <Text variant="body">{sheet.ticketLine}</Text>
            {ticketHref ? <Button size="sm" icon="ticket" onPress={() => Linking.openURL(ticketHref)}>Get tickets</Button> : null}
          </View>
        ) : null}
        {sheet.families.length ? (
          <View style={{ gap: 4 }}>
            {sheet.families.map((f) => (
              <Text key={f.family} variant="body">{`• ${f.text}`}</Text>
            ))}
          </View>
        ) : null}
        {sheet.links.length ? (
          <View aria-label="Sources" style={{ gap: 6 }}>
            {sheet.links.map((l) => (
              <View key={`${l.url}|${l.when}`} style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 4 }}>
                <Text variant="caption" color="muted">{`${l.source} · ${l.when}`}</Text>
                <Pressable role="link" aria-label={`Open source: ${l.source}`} onPress={() => Linking.openURL(l.url)} hitSlop={14}>
                  <Text variant="caption" color="primary" weight={700}>Open source</Text>
                </Pressable>
              </View>
            ))}
          </View>
        ) : null}
        <Text variant="caption" color="muted">{sheet.footer}</Text>
        <Button variant="secondary" size="sm" onPress={onClose}>Done</Button>
      </View>
    </Sheet>
  );
}

