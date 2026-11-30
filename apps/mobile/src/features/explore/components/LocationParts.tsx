/** The "where from" chip, the area picker, and the in-context location ask (C-LOC). */
import { Button, Chip, ChipRow, Icon, Notice, Sheet, Text, useTheme } from "@tonightly/ui-native";
import { useState } from "react";
import { Pressable, View } from "react-native";
import { ConsentCard } from "@/src/shell/ConsentCard";
import { C_LOC, DPA_RIGHTS } from "@/src/shell/consents";
import { AREA_CHOICES, useHubLocation } from "../hub/location";

/** Header chip: "Westlands ▾". Opens the picker. */
export function WhereChip({ testID = "where-chip" }: { testID?: string }) {
  const loc = useHubLocation();
  const [open, setOpen] = useState(false);
  const c = useTheme().colors;
  return (
    <>
      <Pressable role="button" testID={testID} onPress={() => setOpen(true)} hitSlop={10} aria-label={loc.label === "Near you" ? "Showing places near you. Change" : `Showing places for ${loc.label}. Change`}
        style={{ flexDirection: "row", alignItems: "center", gap: 4, minHeight: 32, alignSelf: "flex-start" }}>
        <Icon name="map-pin" size={16} weight="fill" color={c["primary-text"]} />
        <Text variant="label" heading>{loc.label}</Text>
        <Icon name="caret-right" size={14} color={c["text-muted"]} />
      </Pressable>
      <WhereSheet open={open} onClose={() => setOpen(false)} />
    </>
  );
}

export function WhereSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const loc = useHubLocation();
  const s = loc.state;
  const picked = s.kind === "area" ? s.name : null;
  return (
    <Sheet open={open} title="Where from?" onClose={onClose}>
      <View style={{ gap: 14, paddingBottom: 8 }}>
        {loc.shouldAsk ? (
          <LocationAsk compact />
        ) : loc.canUseDevice ? (
          <Button variant={s.kind === "device" ? "secondary" : "primary"} icon="navigation-arrow" loading={loc.busy} onPress={() => void loc.locateMe().then(onClose)} testID="use-my-location">
            {s.kind === "device" ? "Using your location" : "Use my location"}
          </Button>
        ) : loc.consent === "no" ? (
          <Text variant="body" color="text-2">You said no to location. Pick an area, or change your answer in Settings.</Text>
        ) : !loc.signedIn ? (
          <Text variant="body" color="text-2">Sign in to use your location. Until then, pick an area.</Text>
        ) : (
          <Text variant="body" color="text-2">We couldn't check your location setting just now. Pick an area, or try again later.</Text>
        )}
        {loc.note ? <Notice tone="warning" icon="warning">{loc.note}</Notice> : null}
        <Text variant="label" heading>Or pick an area</Text>
        <ChipRow label="Areas">
          {AREA_CHOICES.map((a) => (
            <Chip key={a.name} selected={picked === a.name} onPress={() => void loc.pickArea(picked === a.name ? null : a.name).then(onClose)}>{a.name}</Chip>
          ))}
        </ChipRow>
        <Text variant="caption" color="muted">An area you pick stays on this phone. We never keep a history of where you've been.</Text>
      </View>
    </Sheet>
  );
}

/** After a no to location (or the phone refusing): say what still works, and offer the areas. */
export function PickAreaHint() {
  const loc = useHubLocation();
  const [open, setOpen] = useState(false);
  const s = loc.state;
  if (s.kind !== "none" || s.reason === "signed_out") return null;
  return (
    <View style={{ gap: 8 }} testID="pick-area-hint">
      <Text variant="caption" color="text-2">{s.reason === "declined" ? C_LOC.ifNo : "Location is off for Plansy on this phone. Pick an area instead."}</Text>
      <View style={{ alignSelf: "flex-start" }}>
        <Button size="sm" variant="secondary" icon="map-pin" onPress={() => setOpen(true)}>Pick an area</Button>
      </View>
      <WhereSheet open={open} onClose={() => setOpen(false)} />
    </View>
  );
}

/** C-LOC asked in context (F-1 step 5: the first time someone taps Near me or Right Now). */
export function LocationAsk({ compact }: { compact?: boolean }) {
  const loc = useHubLocation();
  const [answer, setAnswer] = useState<boolean | null>(null);
  return (
    <View style={{ gap: 8 }} testID="location-ask">
      <ConsentCard
        words={C_LOC}
        icon="map-pin"
        answer={answer}
        busy={loc.busy}
        note={loc.note && answer !== null ? { text: loc.note, ok: false } : null}
        onAnswer={(yes) => {
          setAnswer(yes);
          // A failed save shows its note and the buttons again, so the person can try again.
          void loc.answer(yes).then((ok) => !ok && setAnswer(null));
        }}
      />
      {loc.note && answer === null ? <Notice tone="warning" icon="warning">{loc.note}</Notice> : null}
      {compact ? null : <Text variant="caption" color="muted">{DPA_RIGHTS}</Text>}
    </View>
  );
}
