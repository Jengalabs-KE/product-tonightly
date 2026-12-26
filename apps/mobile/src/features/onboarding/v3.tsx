/**
 * Screen parts for the v3 account screens (pb2). They sit next to the screens on purpose: pb1 is
 * reworking the shared kit, so these use only kit parts and theme roles, and pb1 can fold them in.
 * - AuthPage: back button, title, lead, body, sticky bottom bar (v3 `navBar` + `t1` + dock).
 * - CodeCells: the six-cell code entry that checks itself at the sixth digit (v3 `.code`).
 * - TasteTile: a picture tile with a check (v3 `.tile.art-t`). The art is a stand-in icon until
 *   pb1's Nairobi art set lands; swap `ArtSlot` for it.
 */
import { Icon, IconButton, radius, space, TAP, Text, useTheme, type IconName } from "../me/kit";
import { useRef, type ReactNode } from "react";
import { Pressable, TextInput, useWindowDimensions, View } from "react-native";
import { Pressable as Tap, tileColumns } from "@/src/ui";
import { gutterFor, Screen } from "@/src/shell/Screen";
import { TASTES } from "./model";

export function AuthPage({ title, lead, onBack, right, bottom, children, testID }: {
  title: string;
  lead?: ReactNode;
  onBack?: () => void;
  right?: ReactNode;
  bottom?: ReactNode;
  children?: ReactNode;
  testID?: string;
}) {
  return (
    <Screen testID={testID} bottom={bottom}>
      <View style={{ minHeight: TAP, flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
        {onBack ? <IconButton icon="caret-left" label="Back" onPress={onBack} /> : <View style={{ width: TAP }} />}
        {right ?? null}
      </View>
      <Text variant="title-1" heading style={{ marginTop: space[3] }}>{title}</Text>
      {typeof lead === "string" ? <Text variant="body" color="text-2" style={{ marginTop: space[2] }}>{lead}</Text> : lead ?? null}
      <View style={{ marginTop: space[6] }}>{children}</View>
    </Screen>
  );
}

/** A plain text link that is still a 44-point tap target. */
export function TextLink({ children, onPress, testID }: { children: string; onPress: () => void; testID?: string }) {
  return (
    <Tap role="link" feedback="dim" onPress={onPress} hitSlop={space[2]} testID={testID} style={{ minHeight: TAP, justifyContent: "center", alignSelf: "flex-start" }}>
      <Text variant="label" color="primary">{children}</Text>
    </Tap>
  );
}

/** Six cells over one hidden field, so paste, autofill and the SMS code suggestion all work. */
export function CodeCells({ value, onChange, error, disabled, testID = "code-input" }: {
  value: string;
  onChange: (v: string) => void;
  error?: boolean;
  disabled?: boolean;
  testID?: string;
}) {
  const c = useTheme().colors;
  const input = useRef<{ focus(): void } | null>(null);
  return (
    <Pressable onPress={() => input.current?.focus()} aria-label="6-digit code" style={{ position: "relative" }}>
      <View style={{ flexDirection: "row", gap: space[2], justifyContent: "space-between" }} aria-hidden>
        {[0, 1, 2, 3, 4, 5].map((i) => {
          const ch = value[i];
          const current = !error && i === value.length;
          return (
            <View key={i} testID={`code-cell-${i}`}
              style={{ flex: 1, height: space[12] + space[2], borderRadius: radius.md, alignItems: "center", justifyContent: "center", backgroundColor: c.fill,
                borderWidth: error || current ? 2 : 0, borderColor: error ? c.error : c.primary }}>
              <Text variant="title-1" color={error ? "error" : "text"}>{ch ?? ""}</Text>
            </View>
          );
        })}
      </View>
      <TextInput
        ref={input as never}
        value={value}
        onChangeText={(t) => onChange(t.replace(/\D/g, "").slice(0, 6))}
        keyboardType="number-pad"
        textContentType="oneTimeCode"
        autoComplete="sms-otp"
        autoFocus
        maxLength={6}
        editable={!disabled}
        aria-label="6-digit code"
        testID={testID}
        caretHidden
        style={{ position: "absolute", left: 0, right: 0, top: 0, bottom: 0, opacity: 0.02, color: "transparent" }}
      />
    </Pressable>
  );
}

/** Stand-in for the v3 art (pb1 supplies the Nairobi art set): a soft tile with the topic's icon. */
export function ArtSlot({ icon, height = space[16] + space[4] }: { icon: IconName; height?: number }) {
  const c = useTheme().colors;
  return (
    <View aria-hidden style={{ height, borderRadius: radius.md, backgroundColor: c["primary-soft"], alignItems: "center", justifyContent: "center" }}>
      <Icon name={icon} size={32} weight="fill" color={c["primary-text"]} />
    </View>
  );
}

const TILE_BASIS: Record<number, "30%" | "45%" | "100%"> = { 3: "30%", 2: "45%", 1: "100%" };

export function TasteTile({ label, icon, selected, onPress, testID }: { label: string; icon: IconName; selected: boolean; onPress: () => void; testID?: string }) {
  const c = useTheme().colors;
  const win = useWindowDimensions();
  // 12: the tile's own padding and its border when picked.
  const columns = tileColumns(TASTES.map((t) => t.label), win.width - gutterFor(win.width) * 2, win.fontScale, 12);
  return (
    <Tap role="checkbox" aria-checked={selected} aria-label={label} haptic="selection" onPress={onPress} testID={testID}
      style={{ flexBasis: TILE_BASIS[columns], flexGrow: 1, padding: space[1], borderRadius: radius.lg, backgroundColor: c.card,
        borderWidth: selected ? 2 : 0.5, borderColor: selected ? c.primary : c.hair }}>
      <ArtSlot icon={icon} />
      {selected ? (
        <View style={{ position: "absolute", top: space[2], right: space[2], width: space[6], height: space[6], borderRadius: radius.pill, backgroundColor: c.primary, alignItems: "center", justifyContent: "center" }}>
          <Icon name="check" size={14} weight="bold" color={c["on-primary"]} />
        </View>
      ) : null}
      <Text variant="label" style={{ paddingVertical: space[2], textAlign: "center" }}>{label}</Text>
    </Tap>
  );
}

export function Label({ children }: { children: string }) {
  return <Text variant="footnote" color="muted" weight={600} style={{ marginTop: space[6], marginBottom: space[2] }}>{children}</Text>;
}
