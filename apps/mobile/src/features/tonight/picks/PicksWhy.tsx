/**
 * "Why Tilly showed this" for one pick (UI plan 2.2, C5): every reason it may show, where the facts came
 * from, the personalisation state, and Not for me. Built from v2 kit parts. The personalisation switch is not
 * here: turning it on records a consent, and that is asked with its words in Settings, so this sheet links there.
 * `pex40` / `pui30` own the shared Why sheet; this one is replaced when they land.
 */
<<<<<<< HEAD
import {
  Button,
  GroupedList,
  Icon,
  Sheet,
  Text,
  safeHref,
  shownReasons,
  sourceText,
  tokens,
  useTheme,
} from "@tonightly/ui-native/v2";
=======
import { Button, GroupedList, Icon, Sheet, Text, shownReasons, tokens, useTheme } from "@tonightly/ui-native/v2";
import { sourceText, safeHref } from "@/src/ui";
>>>>>>> origin/main
import { Linking, Pressable, View } from "react-native";
import type { PicksAudience } from "./model";
import type { PicksCard } from "./port";

export const WHY_TITLE = "Why Tilly showed this";
export const WHY_FOOTER = "Venues can't pay to appear here or change these reasons.";

export function PicksWhy({ card, audience, open, onClose, onSettings, onNotForMe }: {
  card: PicksCard | null;
  audience: PicksAudience;
  open: boolean;
  onClose: () => void;
  /** Opens Settings where the personalisation consent is asked. */
  onSettings: () => void;
  onNotForMe?: () => void;
}) {
  const c = useTheme().colors;
  if (!card) return null;
  const reasons = shownReasons(card.reasons, { shared: false, personalised: audience.personalised, locationOn: audience.locationOn });
  return (
    <Sheet open={open} title={WHY_TITLE} onClose={onClose} grouped>
      <View style={{ gap: tokens.space[4], paddingTop: tokens.space[2], paddingBottom: tokens.space[2] }}>
        {reasons.length ? (
          <GroupedList inset={tokens.space[10]}>
            {reasons.map((r, i) => (
              <View key={`${r.code ?? r.text}-${i}`} style={{ flexDirection: "row", alignItems: "center", gap: tokens.space[3], minHeight: 44, paddingVertical: 10, paddingHorizontal: tokens.space[4] }}>
                <Icon name="check" size={18} color={c["primary-text"]} />
                <Text variant="body-lg" style={{ flex: 1 }}>{r.text}</Text>
              </View>
            ))}
          </GroupedList>
        ) : (
          <Text variant="body" color="text-2" style={{ paddingHorizontal: tokens.space.gutter }}>Nothing special: it is open and near what you picked.</Text>
        )}
        {card.sources.length ? (
          <View style={{ gap: tokens.space[2], paddingHorizontal: tokens.space.gutter }}>
            <Text variant="footnote" color="text-muted">Where this came from</Text>
            {card.sources.map((s, i) => {
              const href = safeHref(s.href);
              const line = sourceText(s.name, s.checked);
              return href ? (
                <Pressable key={`${s.name}-${i}`} role="link" aria-label={line} onPress={() => void Linking.openURL(href)} style={{ minHeight: 44, justifyContent: "center" }}>
                  <Text variant="body" color="primary-text">{line}</Text>
                </Pressable>
              ) : (
                <Text key={`${s.name}-${i}`} variant="body">{line}</Text>
              );
            })}
          </View>
        ) : null}
        <View style={{ gap: tokens.space[1], paddingHorizontal: tokens.space.gutter }}>
          <Text variant="body-lg" weight={600}>{audience.personalised ? "Personalised picks are on" : "Personalised picks are off"}</Text>
          <Text variant="footnote" color="text-muted">
            {audience.personalised ? "These picks use what you save, vote for and book." : "Everyone sees the same order. Nothing personal is used."}
          </Text>
          <Button kind="plain" onPress={onSettings}>{audience.personalised ? "Change in Settings" : "Turn on in Settings"}</Button>
        </View>
        {onNotForMe ? (
          <Pressable role="button" aria-label="Not for me" onPress={() => { onNotForMe(); onClose(); }} style={{ minHeight: 44, justifyContent: "center", paddingHorizontal: tokens.space.gutter }}>
            <Text variant="body-lg" style={{ color: c.error }}>Not for me</Text>
          </Pressable>
        ) : null}
        <Text variant="footnote" color="text-muted" style={{ paddingHorizontal: tokens.space.gutter }}>{WHY_FOOTER}</Text>
      </View>
    </Sheet>
  );
}
