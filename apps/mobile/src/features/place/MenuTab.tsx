/** Screen 17: the menu, with "my allergies" and diet filters. */
import { Button, Card, Chip, ChipRow, Icon, Notice, Text, TextField, useTheme } from "@tonightly/ui-native";
import { useRouter } from "expo-router";
import { useMemo, useState } from "react";
import { View } from "react-native";
import { useApi, useSession } from "@/src/shell/Shell";
import type { Async } from "../explore/hub/useHub";
import type { MenuResponse, MenuItem } from "../explore/hub/routes";
import { agoText } from "../explore/hub/time";
import { money } from "../explore/hub/words";
import { allergenWord, bySection, dishSafety, filterMenu, type DishSafety } from "./menu";
import { useAsync } from "../explore/hub/useHub";

/** The person's own allergies and intolerances (only they see them). Empty when signed out or not shared. */
export function useMyAllergies(): { allergies: string[]; known: boolean } {
  const api = useApi();
  const session = useSession();
  const signedIn = session.status === "signedIn";
  const r = useAsync(`sensitive:${signedIn}`, () => (signedIn ? api.call("getMySensitive") : Promise.resolve({ sensitive: null })));
  const s = r.data?.sensitive;
  return useMemo(() => ({ allergies: s ? [...s.allergies, ...s.intolerances] : [], known: !!s }), [s]);
}

const SAFETY: Record<DishSafety, { text: string; tone: "success" | "error" | "warning" | "muted"; icon: "check-circle" | "warning-circle" | "warning" | "info" }> = {
  safe: { text: "Fits your allergies", tone: "success", icon: "check-circle" },
  contains: { text: "Contains", tone: "error", icon: "warning-circle" },
  may_contain: { text: "May contain", tone: "warning", icon: "warning" },
  unknown: { text: "Allergens not confirmed by the venue", tone: "muted", icon: "info" },
};

export function MenuTab({ menu, placeName, startSafeOnly }: { menu: Async<MenuResponse | null>; placeName: string; startSafeOnly?: boolean }) {
  const { allergies, known } = useMyAllergies();
  const session = useSession();
  const router = useRouter();
  const [q, setQ] = useState("");
  const [mine, setMine] = useState(!!startSafeOnly);
  const [diets, setDiets] = useState<string[]>([]);
  const [hint, setHint] = useState(false);
  const m = menu.data?.menu ?? null;
  const items = useMemo(() => (m ? filterMenu(m.items, { q, myAllergies: mine, diets }, allergies) : []), [m, q, mine, diets, allergies]);
  if (menu.status === "loading" && !menu.data) return <Text variant="body" color="muted">Loading the menu…</Text>;
  if (menu.data === null) {
    return <Notice tone="plain" icon="info">{`Menus aren't on Plansy yet. Ask ${placeName} for theirs, and tell staff about any allergies.`}</Notice>;
  }
  if (!m) return <Notice tone="plain" icon="info">{`${placeName} hasn't shared a menu with us yet.`}</Notice>;
  const toggleDiet = (d: string) => setDiets((x) => (x.includes(d) ? x.filter((y) => y !== d) : [...x, d]));
  const ago = (iso: string) => agoText(iso, new Date(), "").trim();
  const confirmed = m.confirmedByVenueAt ? `Menu confirmed by the venue ${ago(m.confirmedByVenueAt)}` : `Menu from the venue's ${m.source === "venue_site" ? "website" : "upload"}, read ${ago(m.fetchedAt)}`;
  return (
    <View style={{ gap: 12 }} testID="menu-tab">
      <Text variant="caption" color="muted">{confirmed}</Text>
      <TextField label="Search dishes" hideLabel icon="magnifying-glass" placeholder="Search dishes" value={q} onChangeText={setQ} />
      <ChipRow scroll label="Menu filters">
        <Chip selected={mine} onPress={() => (allergies.length ? setMine(!mine) : setHint(true))}>My allergies</Chip>
        {["vegetarian", "vegan", "halal"].map((d) => <Chip key={d} selected={diets.includes(d)} onPress={() => toggleDiet(d)}>{d[0]!.toUpperCase() + d.slice(1)}</Chip>)}
      </ChipRow>
      {mine ? <Notice tone="warning" icon="warning-circle">{`Showing dishes the venue confirmed free of ${allergies.map(allergenWord).join(", ")}. Always tell staff about allergies when you order.`}</Notice> : null}
      {hint && !allergies.length ? (
        <View style={{ gap: 8 }}>
          <Notice tone="plain" icon="info">{known ? "You haven't saved any allergies. Add them in Settings and this filter hides dishes that aren't safe for you. Only you see them." : session.status === "signedIn" ? "Add your allergies in Settings to filter this menu. Only you see them." : "Sign in and add your allergies to filter this menu."}</Notice>
          <View style={{ alignSelf: "flex-start" }}>
            <Button size="sm" variant="secondary" onPress={() => router.push(session.status === "signedIn" ? "/settings" : "/welcome")}>{session.status === "signedIn" ? "Open Settings" : "Sign in"}</Button>
          </View>
        </View>
      ) : null}
      {items.length === 0 ? <Text variant="body" color="text-2">No dishes match. Try fewer filters.</Text> : null}
      {bySection(items).map((s) => (
        <View key={s.section} style={{ gap: 8 }}>
          <Text variant="overline" color="muted" style={{ marginTop: 6 }}>{s.section}</Text>
          <Card flat>
            {s.items.map((d, i) => <Dish key={d.id} d={d} allergies={allergies} first={i === 0} />)}
          </Card>
        </View>
      ))}
    </View>
  );
}

function Dish({ d, allergies, first }: { d: MenuItem; allergies: string[]; first: boolean }) {
  const c = useTheme().colors;
  const safety = allergies.length ? dishSafety(d, allergies) : null;
  const s = safety ? SAFETY[safety] : null;
  const color = s ? (s.tone === "success" ? c.success : s.tone === "error" ? c["error-strong"] : s.tone === "warning" ? c.warning : c["text-muted"]) : c["text-muted"];
  const contains = d.allergensConfirmed && d.allergens.length ? `Contains ${d.allergens.map(allergenWord).join(", ")}` : null;
  const may = d.allergensConfirmed && d.mayContain.length ? `May contain ${d.mayContain.map(allergenWord).join(", ")}` : null;
  return (
    <View style={{ paddingHorizontal: 14, paddingVertical: 12, borderTopWidth: first ? 0 : 1, borderTopColor: c.line, gap: 3 }}>
      <View style={{ flexDirection: "row", gap: 10 }}>
        <Text variant="label" style={{ flex: 1 }}>{d.name}</Text>
        {d.priceMinor !== null ? <Text variant="label">{money(d.priceMinor, d.currency)}</Text> : null}
      </View>
      {d.dietLabels.length ? <Text variant="caption" color="muted">{d.dietLabels.map((x) => x[0]!.toUpperCase() + x.slice(1)).join(" · ")}</Text> : null}
      {contains || may ? <Text variant="caption" color="text-2">{[contains, may].filter(Boolean).join(". ")}</Text> : null}
      {!d.allergensConfirmed && !s ? <Text variant="caption" color="muted">Allergens not confirmed by the venue</Text> : null}
      {s ? (
        <View style={{ flexDirection: "row", alignItems: "center", gap: 5 }}>
          <Icon name={s.icon} size={14} weight="fill" color={color} />
          <Text variant="caption" weight={600} color="inherit" style={{ color }}>{safety === "contains" || safety === "may_contain" ? `${s.text} ${d[safety === "contains" ? "allergens" : "mayContain"].filter((a) => allergies.map((x) => x.toLowerCase()).some((m) => allergenWord(m) === allergenWord(a))).map(allergenWord).join(", ")}` : s.text}</Text>
        </View>
      ) : null}
    </View>
  );
}
