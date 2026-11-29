import { View } from "react-native";
import { useTheme } from "../theme";
import { CrewArt } from "./Art";
import { Button } from "./Button";
import { GradientFill } from "./Gradient";
import { Icon, type IconName } from "./Icon";
import { Text } from "./Text";
import { EMPTY_COPY, ERROR_COPY, type EmptyKind, type ErrorKind } from "../lib/copy";

export type EmptyStateProps = { kind: EmptyKind; onAction?: () => void; title?: string; body?: string; action?: string };

export function EmptyState({ kind, onAction, title, body, action }: EmptyStateProps) {
  const e = EMPTY_COPY[kind];
  return (
    <View style={{ alignItems: "center", gap: 8, paddingVertical: 24, paddingHorizontal: 20 }}>
      <View style={{ width: 176, aspectRatio: 353 / 300, borderRadius: 20, overflow: "hidden", marginBottom: 8, alignItems: "center", justifyContent: "flex-end" }}>
        <GradientFill name="night" />
        <CrewArt width={160} />
      </View>
      <Text variant="title-3" style={{ textAlign: "center" }}>{title ?? e.title}</Text>
      <Text variant="body" color="text-2" style={{ textAlign: "center" }}>{body ?? e.body}</Text>
      {onAction ? <Button size="sm" onPress={onAction} style={{ alignSelf: "center", marginTop: 8 }}>{action ?? e.action}</Button> : null}
    </View>
  );
}

const errorIcon: Record<ErrorKind, IconName> = { network: "wifi-slash", "booking-failed": "calendar-x", "payment-declined": "warning-circle", broke: "warning-circle" };

export type ErrorStateProps = { kind: ErrorKind; onAction?: (index: number) => void; actions?: string[] };

export function ErrorState({ kind, onAction, actions }: ErrorStateProps) {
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
        <Text variant="title-3" style={{ textAlign: "center" }}>{e.title}</Text>
        <Text variant="body" color="text-2" style={{ textAlign: "center" }}>{e.body}</Text>
      </View>
      {onAction ? (
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10, justifyContent: "center", marginTop: 8 }}>
          {labels.map((l, i) => <Button key={l} size="sm" variant={i === 0 ? "primary" : "ghost"} onPress={() => onAction(i)}>{l}</Button>)}
        </View>
      ) : null}
    </View>
  );
}
