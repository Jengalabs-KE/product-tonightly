/**
 * M6-03: a card's photo carries its place's or event's tag, so it can grow into the photo on that page (SharedPhoto).
 * Only the card being touched carries it. A place can stand in two rows, and Today and Explore stay mounted together,
 * while one tag must mean one photo. The phone reads a tag only when a view is made, so the photo is made again when its
 * card is touched.
 */
import { useId, useSyncExternalStore, type ReactNode } from "react";
import { View, type StyleProp, type ViewStyle } from "react-native";
import { SharedPhoto, type SharedKind } from "@/src/ui/sharedPhoto";

let held: string | null = null;
const listeners = new Set<() => void>();
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => void listeners.delete(l);
};

/** `claim` on the first touch of a card; `claimed` is true on the one card, showing this thing, that was touched last. */
export function useCardPhoto(kind: SharedKind, id: string) {
  // The thing is part of the key: a list hands a used row to another card, which must not inherit the tag.
  const mine = `${useId()}:${kind}:${id}`;
  const claimed = useSyncExternalStore(subscribe, () => held === mine, () => false);
  const claim = () => {
    if (held === mine) return;
    held = mine;
    listeners.forEach((l) => l());
  };
  return { kind, id, claimed, claim };
}

export function CardPhoto({ photo, style, children }: { photo: ReturnType<typeof useCardPhoto>; style?: StyleProp<ViewStyle>; children: ReactNode }) {
  return photo.claimed ? <SharedPhoto kind={photo.kind} id={photo.id} style={style}>{children}</SharedPhoto> : <View style={style}>{children}</View>;
}
