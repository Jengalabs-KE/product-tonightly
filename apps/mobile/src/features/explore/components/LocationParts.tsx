/** The "where from" chip, the area picker, and the in-context location ask (C-LOC). */
import { useState } from "react";
import { View } from "react-native";
import { ConsentCard } from "@/src/shell/ConsentCard";
import { C_LOC, DPA_RIGHTS } from "@/src/shell/consents";
import { Button, Chip, ChipRow, Icon, Notice, Pressable, Sheet, Text, space, useTheme } from "@/src/ui";
import { AREA_CHOICES, useHubLocation } from "../hub/location";

/** Header chip: "Westlands ▾". Opens the picker. */
export function WhereChip({ testID = "where-chip" }: { testID?: string }) {
  const loc = useHubLocation();
  const [open, setOpen] = useState(false);
  const c = useTheme().colors;
  return (
    <>
      <Pressable role="button" feedback="dim" testID={testID} onPress={() => setOpen(true)} hitSlop={space[2]} aria-label={loc.label === "Near you" ? "Showing places near you. Change" : `Showing places for ${loc.label}. Change`}
        style={{ flexDirection: "row", alignItems: "center", gap: space[1], minHeight: space["cell-min"], alignSelf: "flex-start" }}>
        <Icon name="navigation-arrow" size={15} color={c["text-muted"]} />
        <Text variant="body" weight={600}>{loc.label}</Text>
        <Icon name="caret-down" size={13} color={c["text-muted"]} />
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
      <View style={{ gap: space[4], padding: space.gutter }}>
        {loc.shouldAsk ? (
          <LocationAsk compact />
        ) : loc.canUseDevice ? (
          <Button kind={s.kind === "device" ? "tinted" : "filled"} icon="navigation-arrow" loading={loc.busy} onPress={() => void loc.locateMe().then(onClose)} testID="use-my-location">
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
        <Text variant="headline" heading>Or pick an area</Text>
        <ChipRow label="Areas">
          {AREA_CHOICES.map((a) => (
            <Chip key={a.name} selected={picked === a.name} onPress={() => void loc.pickArea(picked === a.name ? null : a.name).then(onClose)}>{a.name}</Chip>
          ))}
        </ChipRow>
        <Text variant="footnote" color="text-muted">An area you pick stays on this phone. We never keep a history of where you've been.</Text>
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
    <View style={{ gap: space[2], paddingHorizontal: space.gutter }} testID="pick-area-hint">
      <Text variant="footnote" color="text-2">{s.reason === "declined" ? C_LOC.ifNo : "Location is off for Plansy on this phone. Pick an area instead."}</Text>
      <Button kind="tinted" size="sm" icon="map-pin" onPress={() => setOpen(true)}>Pick an area</Button>
      <WhereSheet open={open} onClose={() => setOpen(false)} />
    </View>
  );
}

/** C-LOC asked in context (F-1 step 5: the first time someone taps Near me or Right Now). */
export function LocationAsk({ compact }: { compact?: boolean }) {
  const loc = useHubLocation();
  const [answer, setAnswer] = useState<boolean | null>(null);
  return (
    <View style={{ gap: space[2] }} testID="location-ask">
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
      {compact ? null : <Text variant="footnote" color="text-muted">{DPA_RIGHTS}</Text>}
    </View>
  );
}
