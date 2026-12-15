/**
 * pu1b (U1 `low-data`): what the one low-data switch (./lowData) does on a screen. A banner says it is
 * on, with Change to Me; photos load only when tapped; drawn art (small files) and every list, open
 * status and checked date still show. The words and the rule come from @tonightly/contracts.
 */
import { useState } from "react";
import { Pressable, View } from "react-native";
import { LOW_DATA_BANNER, showPhoto } from "@tonightly/contracts";
import { Notice, Photo, TAP, Text, space } from "@/src/ui";

export function LowDataBanner({ onChange }: { onChange: () => void }) {
  return (
    <View testID="low-data-banner">
      <Notice tone="info">
        <Text variant="footnote">{LOW_DATA_BANNER} </Text>
        <Pressable accessibilityRole="button" onPress={onChange} hitSlop={(TAP - 20) / 2} testID="low-data-change">
          <Text variant="footnote" color="primary">Change</Text>
        </Pressable>
      </Notice>
    </View>
  );
}

/** A hero photo that, with low data on, shows the kit's drawn fallback until tapped. */
export function LowDataPhoto({ lowData, uri, credit, alt, height, radius = 0, topScrim }: {
  lowData: boolean; uri: string | null; credit: string | null; alt: string; height: number; radius?: number; topScrim?: boolean;
}) {
  const [tapped, setTapped] = useState(false);
  const shown = showPhoto(lowData, tapped) && !!uri;
  const waiting = !!uri && !shown;
  // Waiting for a tap: say so, never "No photo yet" for a place that has one.
  const photo = (
    <Photo height={height} radius={radius} uri={shown ? uri : null} topScrim={shown && topScrim} alt={alt} quiet={waiting}>
      {waiting ? (
        <View style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, alignItems: "center", justifyContent: "center" }}>
          <Text variant="footnote" color="text-muted">Tap to load the photo</Text>
        </View>
      ) : null}
    </Photo>
  );
  return (
    <View>
      {uri && !shown ? (
        <Pressable accessibilityRole="button" accessibilityLabel="Load the photo" onPress={() => setTapped(true)} testID="low-data-photo">{photo}</Pressable>
      ) : photo}
      {shown && credit ? (
        <View style={{ paddingHorizontal: space.gutter, marginTop: space[1] }} testID="place-photo-credit">
          <Text variant="caption" color="text-muted">{credit}</Text>
        </View>
      ) : null}
    </View>
  );
}
