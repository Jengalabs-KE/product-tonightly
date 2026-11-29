import { CATEGORY_LABELS, type CategoryCount } from "@tonightly/core";
import { colors, radius, space } from "@tonightly/tokens";
import { useEffect, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Moon } from "@/components/Moon";
import { api } from "@/lib/api";
import { fonts, useTheme } from "@/lib/theme";
import { BROWSE_CATEGORIES, countFor, formatCount, tonightLabel } from "@/lib/tonight";
import { NAIROBI_BBOX } from "@tonightly/core";

/** The "Tonight" home screen. */
export default function TonightScreen() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const [counts, setCounts] = useState<CategoryCount[] | null>(null);
  const [offline, setOffline] = useState(api === null);

  useEffect(() => {
    if (!api) return;
    let cancelled = false;
    api
      .categoryCounts(NAIROBI_BBOX)
      .then((c) => !cancelled && setCounts(c))
      .catch(() => !cancelled && setOffline(true));
    return () => {
      cancelled = true;
    };
  }, []);

  // Only the 10 categories; everyday places ("other") are not going-out picks.
  const total =
    counts?.filter((c) => c.category !== "other").reduce((sum, c) => sum + c.count, 0) ?? null;

  return (
    <ScrollView
      style={{ backgroundColor: theme.bg }}
      contentContainerStyle={{ paddingBottom: insets.bottom + space[8] }}
    >
      <View style={[styles.hero, { paddingTop: insets.top + space[6] }]}>
        <View style={styles.moon} pointerEvents="none">
          <Moon size={120} />
        </View>
        <Text style={styles.overline}>{tonightLabel(new Date())}</Text>
        <Text style={styles.headline} accessibilityRole="header">
          What are we doing tonight?
        </Text>
        <Text style={styles.lede}>Suggest a spot, vote with your crew, and we&apos;ll book it.</Text>
        <Pressable
          accessibilityRole="button"
          style={({ pressed }) => [styles.cta, pressed && styles.ctaPressed]}
          onPress={() => {}}
        >
          <Text style={styles.ctaText}>Start a plan</Text>
        </Pressable>
        <Pressable accessibilityRole="button" style={styles.ghost} onPress={() => {}}>
          <Text style={styles.ghostText}>Ask Tilly for ideas</Text>
        </Pressable>
      </View>

      <View style={styles.section}>
        <Text style={[styles.sectionTitle, { color: theme.text }]}>Browse Nairobi</Text>
        <Text style={[styles.sectionMeta, { color: theme["text-muted"] }]}>
          {offline
            ? "Places will show here once the database is running."
            : total === null
              ? "Counting places…"
              : `${formatCount(total)} places to go, all open data.`}
        </Text>
        <View style={styles.grid}>
          {BROWSE_CATEGORIES.map((c) => {
            const n = countFor(counts, c);
            return (
              <View
                key={c}
                style={[styles.tile, { backgroundColor: theme.surface, borderColor: theme.line }]}
              >
                <Text style={[styles.tileLabel, { color: theme.text }]}>{CATEGORY_LABELS[c]}</Text>
                <Text style={[styles.tileCount, { color: theme["text-muted"] }]}>
                  {n === null ? " " : `${formatCount(n)} places`}
                </Text>
              </View>
            );
          })}
        </View>
      </View>

      <View style={styles.section}>
        <Text style={[styles.sectionTitle, { color: theme.text }]}>Your plans</Text>
        <View style={[styles.empty, { backgroundColor: theme["surface-2"] }]}>
          <Text style={[styles.emptyTitle, { color: theme.text }]}>Nothing on tonight. Yet.</Text>
          <Text style={[styles.emptyBody, { color: theme["text-2"] }]}>
            Start a plan and pitch the first spot.
          </Text>
        </View>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  hero: {
    backgroundColor: colors.brand.night,
    paddingHorizontal: space.gutter,
    paddingBottom: space[8],
    borderBottomLeftRadius: radius.xl,
    borderBottomRightRadius: radius.xl,
    overflow: "hidden",
  },
  moon: { position: "absolute", right: -18, top: 24, opacity: 0.95 },
  overline: {
    fontFamily: fonts.bodyBold,
    fontSize: 11,
    lineHeight: 14,
    letterSpacing: 1.2,
    color: colors.brand["glow-300"],
    marginBottom: space[3],
  },
  headline: {
    fontFamily: fonts.display,
    fontSize: 36,
    lineHeight: 40,
    letterSpacing: -0.8,
    color: "#FFFFFF",
    maxWidth: 300,
  },
  lede: {
    fontFamily: fonts.bodyMedium,
    fontSize: 17,
    lineHeight: 24,
    color: "#D4CFDB",
    marginTop: space[3],
    maxWidth: 320,
  },
  cta: {
    marginTop: space[6],
    backgroundColor: colors.brand.glow,
    borderRadius: radius.pill,
    paddingVertical: 14,
    alignItems: "center",
    shadowColor: colors.brand.glow,
    shadowOpacity: 0.35,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 8 },
  },
  ctaPressed: { opacity: 0.85 },
  ctaText: { fontFamily: fonts.bodyBold, fontSize: 16, color: colors.neutral.ink },
  ghost: {
    marginTop: space[3],
    borderRadius: radius.pill,
    paddingVertical: 13,
    alignItems: "center",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.28)",
  },
  ghostText: { fontFamily: fonts.bodySemi, fontSize: 15, color: "#FFFFFF" },
  section: { paddingHorizontal: space.gutter, marginTop: space[8] },
  sectionTitle: { fontFamily: fonts.bodyBold, fontSize: 22, lineHeight: 28, letterSpacing: -0.3 },
  sectionMeta: { fontFamily: fonts.bodyMedium, fontSize: 13, marginTop: space[1] },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: space[3], marginTop: space[4] },
  tile: {
    width: "47%",
    flexGrow: 1,
    borderWidth: 1,
    borderRadius: radius.md,
    padding: space[4],
  },
  tileLabel: { fontFamily: fonts.bodyBold, fontSize: 16 },
  tileCount: { fontFamily: fonts.bodyMedium, fontSize: 13, marginTop: 2 },
  empty: { borderRadius: radius.lg, padding: space[5], marginTop: space[4] },
  emptyTitle: { fontFamily: fonts.displaySemi, fontSize: 20 },
  emptyBody: { fontFamily: fonts.body, fontSize: 15, marginTop: space[1] },
});
