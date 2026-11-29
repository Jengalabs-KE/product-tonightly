import type { ReactNode } from "react";
import { Pressable, View } from "react-native";
import { tokens } from "../tokens/generated";
import { useTheme } from "../theme";
import { GradientFill } from "./Gradient";
import { Icon, type IconName } from "./Icon";
import { Text } from "./Text";

export type NoticeTone = "warning" | "success" | "dusk" | "plain" | "error";
const noticeIcon: Record<NoticeTone, IconName> = { warning: "warning", success: "check-circle", dusk: "info", plain: "info", error: "warning-circle" };

export function Notice({ tone = "plain", icon, children }: { tone?: NoticeTone; icon?: IconName; children: ReactNode }) {
  const c = useTheme().colors;
  const look = {
    warning: { bg: c["warning-soft"], ic: c.warning, fg: c.text },
    success: { bg: c["success-soft"], ic: c.success, fg: c.text },
    dusk: { bg: c["primary-soft"], ic: c["primary-text"], fg: c.text },
    plain: { bg: c["surface-2"], ic: c["text-muted"], fg: c["text-2"] },
    error: { bg: c["error-soft"], ic: c["error-strong"], fg: c.text },
  }[tone];
  return (
    <View accessible={typeof children === "string"} role={tone === "error" || tone === "warning" ? "alert" : undefined} style={{ flexDirection: "row", gap: 10, paddingVertical: 12, paddingHorizontal: 14, borderRadius: 16, backgroundColor: look.bg }}>
      <Icon name={icon ?? noticeIcon[tone]} size={20} weight={tone === "plain" ? "regular" : "fill"} color={look.ic} />
      <View style={{ flex: 1 }}>
        {typeof children === "string" ? <Text variant="caption" color="inherit" weight={500} style={{ color: look.fg, fontSize: 13, lineHeight: 18 }}>{children}</Text> : children}
      </View>
    </View>
  );
}

export function Toggle({ checked, onChange, label, description, disabled }: { checked: boolean; onChange?: (v: boolean) => void; label: string; description?: string; disabled?: boolean }) {
  const theme = useTheme();
  const c = theme.colors;
  return (
    <Pressable role="switch" aria-checked={checked} aria-label={label} aria-disabled={disabled} disabled={disabled} onPress={() => onChange?.(!checked)}
      style={{ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 44 }}>
      <View style={{ flex: 1 }}>
        <Text variant="label">{label}</Text>
        {description ? <Text variant="caption" color="muted">{description}</Text> : null}
      </View>
      <View aria-hidden style={{ width: 51, height: 31, borderRadius: 16, backgroundColor: checked ? c.primary : c["text-muted"], justifyContent: "center", paddingHorizontal: 2, alignItems: checked ? "flex-end" : "flex-start" }}>
        <View style={{ width: 27, height: 27, borderRadius: 14, backgroundColor: "#FFFFFF", boxShadow: "0 2px 4px #00000033" } as object} />
      </View>
    </Pressable>
  );
}

export type StampKind = "glow" | "flare" | "dusk" | "success" | "locked";

/** Stamps: Glow for firsts, Flare for social, Dusk for streaks, success for verified, grey when locked. */
export function Stamp({ kind, icon, label, size = 84, locked }: { kind: StampKind; icon: IconName; label: string; size?: number; locked?: boolean }) {
  const c = useTheme().colors;
  const b = tokens.color;
  const k = locked ? "locked" : kind;
  const look = {
    glow: { bg: b.brand["glow-300"], fg: b.neutral.ink },
    flare: { bg: b.brand.flare, fg: b.neutral.ink },
    dusk: { bg: b.brand.dusk, fg: "#FFFFFF" },
    success: { bg: b.status.success, fg: "#FFFFFF" },
    locked: { bg: c["surface-2"], fg: c["text-muted"] },
  }[k];
  return (
    <View accessible style={{ alignItems: "center", gap: 6 }} role="img" aria-label={`${label} stamp${locked ? ", not earned yet" : ""}`}>
      <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: look.bg, alignItems: "center", justifyContent: "center" }}>
        <View style={{ position: "absolute", top: 5, left: 5, right: 5, bottom: 5, borderRadius: size, borderWidth: 2, borderColor: look.fg, opacity: 0.35 }} />
        <Icon name={icon} weight="fill" size={Math.round(size * 0.29)} color={look.fg} />
      </View>
      <Text variant="caption" weight={700}>{label}</Text>
    </View>
  );
}

/** Filled moon dots for used pitches: "1 pitch left". */
export function PitchCounter({ used, total }: { used: number; total: number }) {
  const c = useTheme().colors;
  const left = Math.max(0, total - used);
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
      <View style={{ flexDirection: "row", gap: 6 }} aria-hidden>
        {Array.from({ length: total }, (_, i) => (
          <View key={i} style={{ width: 30, height: 30, borderRadius: 15, alignItems: "center", justifyContent: "center", overflow: "hidden", borderWidth: i < used ? 0 : 2, borderColor: c.line }}>
            {i < used ? <GradientFill name="moon" /> : null}
            <Icon name={i < used ? "check" : "plus"} weight="bold" size={14} color={i < used ? tokens.color.neutral.ink : c["text-muted"]} />
          </View>
        ))}
      </View>
      <View style={{ flex: 1 }}>
        <Text variant="label">{left === 0 ? "No pitches left" : `${left} pitch${left === 1 ? "" : "es"} left`}</Text>
        <Text variant="caption" color="muted">Everyone gets {total}. Make it count.</Text>
      </View>
    </View>
  );
}
