/**
 * The vibe tags people put on their Takes (pt26, plan/17 T26), on the place page: only what the
 * place's live Takes carry (the API's `vibes`, most used first). Nothing when there are none.
 */
import { VIBE_TAGS } from "@tonightly/contracts";
import { View } from "react-native";
import { Tag, Text, space } from "@/src/ui";

const LABEL = new Map<string, string>(VIBE_TAGS.map((v) => [v.slug, v.label]));

/** The known vibe tags among `slugs`, in the order given, with their names. */
export function vibeNames(slugs: readonly string[] | null | undefined): string[] {
  return [...new Set(slugs ?? [])].flatMap((s) => {
    const label = LABEL.get(s);
    return label ? [label] : [];
  });
}

export function PlaceVibes({ vibes }: { vibes: readonly string[] | null | undefined }) {
  const names = vibeNames(vibes);
  if (!names.length) return null;
  return (
    <View style={{ gap: space[2] }} testID="place-vibes" role="group" aria-label="The vibe">
      <Text variant="headline" heading>The vibe</Text>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space[2] }}>
        {names.map((n) => <Tag key={n}>{n}</Tag>)}
      </View>
      <Text variant="footnote" color="text-muted">From people&apos;s Takes here.</Text>
    </View>
  );
}
