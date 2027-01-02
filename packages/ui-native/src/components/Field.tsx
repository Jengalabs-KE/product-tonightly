import { useId, useState, type ComponentRef, type ReactNode } from "react";
import { TextInput, View, type TextInputProps } from "react-native";
import { Pressable, usePressTarget } from "../v2/press";
import { fontFor, useTheme } from "../theme";
import { shadow } from "../lib/util";
import { Icon, type IconName } from "./Icon";
import { Text } from "./Text";

export type TextFieldProps = Omit<TextInputProps, "style"> & {
  label: string;
  hideLabel?: boolean;
  hint?: string;
  error?: string;
  icon?: IconName;
  /** Outlined on a card; filled (soft surface) on the page. */
  outline?: boolean;
  trailing?: ReactNode;
};

export function TextField({ label, hideLabel, hint, error, icon, outline, trailing, onFocus, onBlur, ...rest }: TextFieldProps) {
  const theme = useTheme();
  const c = theme.colors;
  const [focus, setFocus] = useState(false);
  const id = useId();
  const box = usePressTarget<ComponentRef<typeof TextInput>>(rest.testID ?? label, false);
  const border = error ? c.error : focus ? c.primary : outline ? c.line : "transparent";
  return (
    <View style={{ gap: 6 }}>
      {hideLabel ? null : <Text variant="caption" color="muted" weight={700} testID={`${id}-label`}>{label}</Text>}
      <View style={{ minHeight: 52, borderRadius: 16, backgroundColor: outline ? c.surface : c["surface-2"], flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 16, borderWidth: error || focus ? 2 : 1.5, borderColor: border }}>
        {icon ? <Icon name={icon} size={20} color={c["text-muted"]} /> : null}
        <TextInput
          ref={box}
          aria-label={label}
          accessibilityHint={error ?? hint}
          placeholderTextColor={c["text-2"]}
          allowFontScaling
          onFocus={(e) => { setFocus(true); onFocus?.(e); }}
          onBlur={(e) => { setFocus(false); onBlur?.(e); }}
          style={[fontFor(theme, "body", 500), { flex: 1, minWidth: 0, color: c.text, fontSize: 15, paddingVertical: 14, outlineWidth: 0, outlineStyle: "solid" }]}
          {...rest}
        />
        {trailing}
      </View>
      {error ? (
        <View accessible style={{ flexDirection: "row", gap: 4, alignItems: "center" }} role="alert">
          <Icon name="warning-circle" size={14} weight="fill" color={c.error} />
          <Text variant="caption" color="error" weight={600}>{error}</Text>
        </View>
      ) : hint ? <Text variant="caption" color="muted">{hint}</Text> : null}
    </View>
  );
}

export type AskBarProps = { placeholder?: string; onOpen?: () => void; onVoice?: () => void };

/** The Ask bar: 58px, sparkle, example query, voice button in Dusk. */
export function AskBar({ placeholder = "Dinner for 6 in Westlands, halal, under KSh 2,500", onOpen, onVoice }: AskBarProps) {
  const theme = useTheme();
  const c = theme.colors;
  return (
    <View style={[{ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 58, paddingLeft: 16, paddingRight: 8, borderRadius: 20, backgroundColor: c.surface, borderWidth: 1.5, borderColor: c["primary-soft"] }, shadow(theme, "lg")]}>
      <Pressable role="button" aria-label={`Ask Tilly. For example: ${placeholder}`} onPress={onOpen} style={{ flex: 1, flexDirection: "row", alignItems: "center", gap: 10, minHeight: 44 }}>
        <Icon name="sparkle" weight="fill" size={22} color={c["primary-text"]} />
        <Text variant="body" color="muted" weight={500} truncate style={{ flex: 1 }}>{placeholder}</Text>
      </Pressable>
      <Pressable role="button" aria-label="Ask by voice" onPress={onVoice} hitSlop={2}
        style={{ width: 42, height: 42, borderRadius: 14, backgroundColor: c.primary, alignItems: "center", justifyContent: "center" }}>
        <Icon name="microphone" weight="fill" size={20} color={c["on-primary"]} />
      </Pressable>
    </View>
  );
}
