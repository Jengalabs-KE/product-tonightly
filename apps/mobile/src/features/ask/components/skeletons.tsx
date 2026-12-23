/**
 * Loading shapes for Ask and Tilly: each holds the place where the thing will land, at about its size, so it does not
 * push in. Still, never a shimmer (design/MOTION.md). The words beside them ("Tilly is thinking…") are what a screen
 * reader hears; the blocks themselves are silent.
 */
import { Skeleton } from "@tonightly/ui-native/v2";
import { View, type DimensionValue } from "react-native";
import { Surface, TAP, radius, space } from "@/src/ui";

/** The big card's photo, and the rows' thumbnails. `OptionCard` draws with the same numbers. */
export const PICK_PHOTO = space[16] * 2 + space[6];
export const THUMB = space[16] + space[2];
export const THUMB_COMPACT = space[12] + space[2];

/** One line of text: a bar of `bar` height inside the line height of the words it stands for. */
function Line({ width, box = 18, bar = 12 }: { width: DimensionValue; box?: number; bar?: number }) {
  return (
    <View style={{ height: box, justifyContent: "center" }}>
      <Skeleton width={width as `${number}%`} height={bar} radius={space[1]} />
    </View>
  );
}

/** Where an answer's first card lands: the big pick on a results page, a row in a chat. */
export function OptionSkeleton({ big }: { big?: boolean }) {
  if (big) {
    return (
      <View testID="option-skeleton-pick" aria-hidden>
        <Surface>
          <Skeleton height={PICK_PHOTO} radius={0} />
          <View style={{ paddingHorizontal: space[4], paddingTop: space[3], paddingBottom: space[4], gap: space[2] }}>
            <Line width="60%" box={25} bar={18} />
            <Line width="45%" />
            <Line width="30%" />
            <Line width="85%" box={21} bar={14} />
            <View style={{ flexDirection: "row", gap: space[2], marginTop: space[2], alignItems: "center", minHeight: TAP }}>
              <View style={{ flex: 1 }}><Skeleton height={36} radius={radius.pill} /></View>
              <Skeleton width={space[16] + space[4]} height={36} radius={radius.pill} />
            </View>
          </View>
        </Surface>
      </View>
    );
  }
  return (
    <View testID="option-skeleton-row" aria-hidden>
      <Surface flat>
        <View style={{ flexDirection: "row", gap: space[3], padding: space[3], alignItems: "flex-start" }}>
          <Skeleton width={THUMB_COMPACT} height={THUMB_COMPACT} radius={radius.md} />
          <View style={{ flex: 1, gap: space[1] }}>
            <Line width="70%" box={22} bar={16} />
            <Line width="50%" />
            <Line width="30%" />
          </View>
        </View>
      </Surface>
    </View>
  );
}

/** Where a read link's answer lands: its title, three lines and the button. */
export function LinkAnswerSkeleton() {
  return (
    <View testID="link-skeleton" aria-hidden style={{ gap: space[2] }}>
      <Surface flat>
        <View style={{ padding: space[3], gap: space[1] }}>
          <Line width="70%" box={22} bar={16} />
          <Line width="40%" />
          <Line width="55%" />
          <Line width="45%" />
        </View>
      </Surface>
      <Skeleton width={space[16] * 2} height={36} radius={radius.pill} />
    </View>
  );
}

function FieldSkeleton({ label }: { label: DimensionValue }) {
  return (
    <View style={{ gap: space[1] }}>
      <Line width={label} />
      <Skeleton height={TAP} radius={radius.pill} />
    </View>
  );
}

/** Where the details read from a poster land: the fields to check, then the button. `thumb`: the sheet's picture row. */
export function PosterFormSkeleton({ thumb }: { thumb?: boolean }) {
  return (
    <View testID="poster-skeleton" aria-hidden style={{ gap: space[3] }}>
      {thumb ? (
        <View style={{ flexDirection: "row", gap: space[3], alignItems: "center" }}>
          <Skeleton width={THUMB} height={THUMB} radius={radius.md} />
          <View style={{ flex: 1, gap: space[1] }}>
            <Line width="70%" box={22} bar={16} />
            <Line width="50%" />
          </View>
        </View>
      ) : null}
      <FieldSkeleton label="25%" />
      <FieldSkeleton label="15%" />
      <FieldSkeleton label="40%" />
      <Skeleton height={50} radius={radius.pill} />
    </View>
  );
}
