import type { ReactNode } from "react";
import { View, type DimensionValue } from "react-native";
import { Pressable } from "../v2/press";
import type { ArtKind } from "../art/svg";
import { tokens } from "../tokens/generated";
import { useTheme } from "../theme";
import { shadow } from "../lib/util";
import { Illustration } from "./Art";
import { Avatar, AvatarStack, type Person } from "./Avatar";
import { Badge, Freshness, TrustLabel } from "./Badge";
import { Button, IconButton } from "./Button";
import { GradientFill } from "./Gradient";
import { Icon, type IconName } from "./Icon";
import { Text } from "./Text";
import { Chip } from "./Chip";
import { a11yText } from "../lib/a11yText";

/** Card surface: white on paper with a hairline and soft shadow; lighter grey in dark, no shadow. */
export function Card({ children, flat, width, style }: { children: ReactNode; flat?: boolean; width?: DimensionValue; style?: object }) {
  const theme = useTheme();
  const c = theme.colors;
  return (
    <View style={[{ backgroundColor: c.surface, borderRadius: tokens.radius.lg, borderWidth: 1, borderColor: c.line, overflow: "hidden", width }, flat ? null : shadow(theme, "md"), style]}>
      {children}
    </View>
  );
}

function Press({ onPress, label, children }: { onPress?: () => void; label: string; children: ReactNode }) {
  const { reduceMotion } = useTheme();
  if (!onPress) return <>{children}</>;
  return <Pressable role="button" aria-label={label} onPress={onPress} reduceMotion={reduceMotion || undefined}>{children}</Pressable>;
}

export type PlaceCardProps = {
  name: string; meta: string; art: ArtKind; artVariant?: number; badges?: ReactNode; why?: string; footer?: ReactNode;
  width?: DimensionValue; onPress?: () => void;
};

export function PlaceCard({ name, meta, art, artVariant, badges, why, footer, width = 200, onPress }: PlaceCardProps) {
  const c = useTheme().colors;
  return (
    <Card width={width}>
      <Press onPress={onPress} label={[name, meta, why, a11yText(badges)].filter(Boolean).join(". ")}>
        <Illustration kind={art} variant={artVariant} style={{ height: 120 }} topLeft={badges} />
        <View style={{ paddingHorizontal: 13, paddingTop: 11, paddingBottom: 13 }}>
          <Text variant="label" truncate heading style={{ fontSize: 15 }}>{name}</Text>
          <Text variant="caption" color="muted" truncate style={{ marginTop: 2 }}>{meta}</Text>
          {why ? (
            <View style={{ flexDirection: "row", gap: 6, marginTop: 6, alignItems: "flex-start" }}>
              <Icon name="check-circle" weight="fill" size={15} color={c.success} />
              <Text variant="caption" weight={500} style={{ flex: 1, fontSize: 13, lineHeight: 18 }}>{why}</Text>
            </View>
          ) : null}
        </View>
      </Press>
      {/* Outside the pressable, so a source link in the footer stays reachable on iOS. */}
      {footer ? <View style={{ paddingHorizontal: 13, paddingBottom: 13, marginTop: -5 }}>{footer}</View> : null}
    </Card>
  );
}

export type EventCardProps = {
  when: string; name: string; where: string; price: string; art: ArtKind; artVariant?: number; badges?: ReactNode;
  checked?: string; stale?: boolean; saved?: boolean; onSave?: () => void; width?: DimensionValue; onPress?: () => void;
};

export function EventCard({ when, name, where, price, art, artVariant, badges, checked, stale, saved, onSave, width = 240, onPress }: EventCardProps) {
  return (
    <Card width={width}>
      <Press onPress={onPress} label={[name, when, where, price, a11yText(badges), checked ? `${checked}${stale ? ", may be out of date" : ""}` : ""].filter(Boolean).join(". ")}>
        <Illustration kind={art} variant={artVariant} style={{ height: 136 }} topLeft={badges} />
        <View style={{ paddingHorizontal: 14, paddingTop: 12, paddingBottom: 14 }}>
          <Text variant="overline" color="accent" style={{ marginBottom: 4 }}>{when}</Text>
          <Text variant="title-3" truncate>{name}</Text>
          <Text variant="caption" color="muted" truncate style={{ marginTop: 2 }}>{where}</Text>
          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginTop: 10 }}>
            <Text variant="label">{price}</Text>
            {checked ? <Freshness stale={stale}>{checked}</Freshness> : null}
          </View>
        </View>
      </Press>
      {onSave ? (
        <View style={{ position: "absolute", right: 10, top: 10 }}>
          <IconButton icon="heart" iconWeight={saved ? "fill" : "regular"} variant="glass" size={34} label={saved ? `Saved ${name}` : `Save ${name}`} selected={saved} onPress={onSave} />
        </View>
      ) : null}
    </Card>
  );
}

export function Stars({ value, size = 16 }: { value: number; size?: number }) {
  const c = useTheme().colors;
  return (
    <View accessible role="img" aria-label={`${value} out of 5 stars`} style={{ flexDirection: "row", gap: 1 }}>
      {[1, 2, 3, 4, 5].map((i) => <Icon key={i} name="star" weight="fill" size={size} color={i <= Math.round(value) ? c["glow-text"] : c.line} />)}
    </View>
  );
}

export type TakeCardProps = {
  author: string; context: string; verifiedVisit?: boolean; rating: number; criteria?: string; text: string; art?: ArtKind; artVariant?: number;
  reactions?: Array<{ label: string; count?: number; icon: IconName; on?: boolean; onPress?: () => void }>;
};

export function TakeCard({ author, context, verifiedVisit, rating, criteria, text, art, artVariant, reactions }: TakeCardProps) {
  return (
    <Card>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 14, paddingTop: 14, paddingBottom: 10 }}>
        <Avatar name={author} size={38} decorative />
        <View style={{ flex: 1 }}>
          <Text variant="label" heading>{author} <Text variant="label" color="muted" weight={500} heading={false}>wrote a take</Text></Text>
          <Text variant="caption" color="muted">{context}</Text>
        </View>
        {verifiedVisit ? <TrustLabel kind="verified-visit" /> : null}
      </View>
      {art ? <Illustration kind={art} variant={artVariant} style={{ height: 170 }} /> : null}
      <View style={{ paddingHorizontal: 14, paddingTop: 12, paddingBottom: 14 }}>
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
          <Stars value={rating} />
          {criteria ? <Text variant="caption" color="muted">{criteria}</Text> : null}
        </View>
        <Text variant="body" style={{ marginTop: 8 }}>{text}</Text>
        {reactions?.length ? (
          <View role="group" aria-label="React to this take" style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 12 }}>
            {reactions.map((r) => (
              <Chip key={r.label} size="sm" icon={r.icon} selected={!!r.on} selectedLook="soft" onPress={r.onPress}>
                {`${r.label}${r.count !== undefined ? ` · ${r.count}` : ""}`}
              </Chip>
            ))}
          </View>
        ) : null}
      </View>
    </Card>
  );
}

export type PlanCardProps = {
  title: string; crew: string; when: string; deadline?: string; people: Person[]; status: string; actionLabel: string; onAction?: () => void;
};

/** Plan card: night gradient, deadline badge, voter faces, one action. */
export function PlanCard({ title, crew, when, deadline, people, status, actionLabel, onAction }: PlanCardProps) {
  return (
    <View style={{ borderRadius: tokens.radius.lg, overflow: "hidden", padding: 16, paddingHorizontal: 18, gap: 12, backgroundColor: tokens.color.brand.night }}>
      <GradientFill name="night" />
      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start", gap: 8 }}>
        <View style={{ flex: 1 }}>
          <Text variant="caption" color="inherit" style={{ color: tokens.color.neutral.line }}>{crew}</Text>
          <Text variant="title-2" color="inherit" style={{ color: "#FFFFFF" }}>{title}</Text>
          <Text variant="caption" color="inherit" style={{ color: "#FFFFFF", marginTop: 2 }}>{when}</Text>
        </View>
        {deadline ? <Badge tone="glow" icon="timer">{deadline}</Badge> : null}
      </View>
      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <AvatarStack people={people} size={28} ringColor={tokens.color.brand.night} />
          <Text variant="caption" color="inherit" style={{ color: "#FFFFFF" }}>{status}</Text>
        </View>
        <Button size="sm" variant="white" onPress={onAction}>{actionLabel}</Button>
      </View>
    </View>
  );
}
