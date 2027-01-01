import { View } from "react-native";
import { useTheme } from "../theme";
import { Button } from "./Button";
import { Icon, type IconName } from "./Icon";
import { Text } from "./Text";
import { EMPTY_COPY, ERROR_COPY, type EmptyKind, type ErrorKind } from "../lib/copy";

export type EmptyStateProps = { kind: EmptyKind; onAction?: () => void; title?: string; body?: string; action?: string };

const emptyIcon: Record<EmptyKind, IconName> = { "no-plans": "calendar-check", "quiet-feed": "users-three", "no-results": "magnifying-glass", "blank-huddle": "map-pin" };

/** Empty state: one neutral glyph on a 64 px quiet disc, the brand copy, one button. No illustration (design fix spec rule 8). */
export function EmptyState({ kind, onAction, title, body, action }: EmptyStateProps) {
  const c = useTheme().colors;
  const e = EMPTY_COPY[kind];
  return (
    <View style={{ alignItems: "center", gap: 8, paddingVertical: 24, paddingHorizontal: 20 }}>
      <View aria-hidden style={{ width: 64, height: 64, borderRadius: 32, backgroundColor: c["surface-2"], alignItems: "center", justifyContent: "center", marginBottom: 4 }}>
        <Icon name={emptyIcon[kind]} size={28} color={c["text-muted"]} />
      </View>
      <Text variant="title-3" style={{ textAlign: "center" }}>{title ?? e.title}</Text>
      <Text variant="body" color="text-2" style={{ textAlign: "center" }}>{body ?? e.body}</Text>
      {onAction ? <Button size="sm" onPress={onAction} style={{ alignSelf: "center", marginTop: 8 }}>{action ?? e.action}</Button> : null}
    </View>
  );
}

const errorIcon: Record<ErrorKind, IconName> = { network: "wifi-slash", "booking-failed": "calendar-x", "payment-declined": "warning-circle", broke: "warning-circle" };

/** `title` and `body`: the page's own words ("We couldn't load this plan"); left out, the kind's. */
export type ErrorStateProps = { kind: ErrorKind; title?: string; body?: string; onAction?: (index: number) => void; actions?: string[]; /** What is safe, on its own line: only the page knows whether it is so for this person. */ safe?: string };

export function ErrorState({ kind, title, body, onAction, actions, safe }: ErrorStateProps) {
  const c = useTheme().colors;
  const e = ERROR_COPY[kind];
  const labels = actions ?? [...e.actions];
  return (
    <View style={{ alignItems: "center", gap: 8, paddingVertical: 24, paddingHorizontal: 20 }}>
      <View aria-hidden style={{ width: 56, height: 56, borderRadius: 28, backgroundColor: c["error-soft"], alignItems: "center", justifyContent: "center", marginBottom: 4 }}>
        <Icon name={errorIcon[kind]} size={28} weight="fill" color={c["error-strong"]} />
      </View>
      {/* Only the message is one announced element; the actions stay separate so screen readers can reach them. */}
      <View accessible role="alert" style={{ alignItems: "center", gap: 8 }}>
        <Text variant="title-3" style={{ textAlign: "center" }}>{title ?? e.title}</Text>
        <Text variant="body" color="text-2" style={{ textAlign: "center" }}>{body ?? e.body}</Text>
        {safe ? <Text variant="body" color="text-2" style={{ textAlign: "center" }}>{safe}</Text> : null}
      </View>
      {onAction ? (
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10, justifyContent: "center", marginTop: 8 }}>
          {labels.map((l, i) => <Button key={l} size="sm" variant={i === 0 ? "primary" : "ghost"} onPress={() => onAction(i)}>{l}</Button>)}
        </View>
      ) : null}
    </View>
  );
}
