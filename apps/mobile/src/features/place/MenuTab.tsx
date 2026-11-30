/** Screen 17: the menu, with "my allergies" and diet filters. */
import { Button, Card, Chip, Icon, Notice, Text, TextField, useTheme } from "@tonightly/ui-native";
import { useRouter } from "expo-router";
import { useMemo, useState } from "react";
import { ScrollView, View } from "react-native";
import { useApi, useSession } from "@/src/shell/Shell";
import { LoadError } from "../explore/components/Parts";
import type { MenuItem, MenuResponse } from "../explore/hub/routes";
import { agoText } from "../explore/hub/time";
import { useAsync, type Async } from "../explore/hub/useHub";
import { humanise, money } from "../explore/hub/words";
import { allergenKeys, allergenWord, bySection, dishSafety, filterMenu, matchKeys, type DishSafety } from "./menu";

export type MyAllergies = {
  allergies: string[];
  /** The person has a saved sensitive profile. */
  known: boolean;
  /** The answer came back (signed out counts as loaded, with none). */
  loaded: boolean;
  failed: boolean;
};

/** The person's own allergies and intolerances (only they see them). Empty when signed out or not shared. */
export function useMyAllergies(): MyAllergies {
  const api = useApi();
  const session = useSession();
  const signedIn = session.status === "signedIn";
  const r = useAsync(`sensitive:${signedIn ? session.user.id : "out"}`, () => (signedIn ? api.call("getMySensitive") : Promise.resolve({ sensitive: null })));
  const s = r.status === "ready" ? r.data.sensitive : null;
  return useMemo(() => ({
    allergies: s ? [...s.allergies, ...s.intolerances] : [],
    known: !!s,
    loaded: r.status === "ready" || r.status === "error",
    failed: r.status === "error",
  }), [s, r.status]);
}

const SAFETY: Record<DishSafety, { text: string; tone: "success" | "error" | "warning"; icon: "check-circle" | "warning-circle" | "warning" }> = {
  safe: { text: "Fits your allergies", tone: "success", icon: "check-circle" },
  contains: { text: "Contains", tone: "error", icon: "warning-circle" },
  may_contain: { text: "May contain", tone: "warning", icon: "warning" },
  unknown: { text: "Not confirmed for your allergies: ask staff", tone: "warning", icon: "warning" },
};

export function MenuTab({ menu, placeName, startSafeOnly, mine: me }: { menu: Async<MenuResponse | null> & { reload: () => void }; placeName: string; startSafeOnly?: boolean; mine: MyAllergies }) {
  const session = useSession();
  const router = useRouter();
  const [q, setQ] = useState("");
  const [mine, setMine] = useState(!!startSafeOnly);
  const [diets, setDiets] = useState<string[]>([]);
  const [hint, setHint] = useState(false);
  const { allergies } = me;
  const m = menu.status === "ready" ? menu.data?.menu ?? null : null;
  const filtering = mine && allergies.length > 0;
  const items = useMemo(() => (m ? filterMenu(m.items, { q, myAllergies: filtering, diets }, allergies) : []), [m, q, filtering, diets, allergies]);
  if (menu.status === "error") return <LoadError error={menu.error} onRetry={menu.reload} />;
  if (menu.status === "loading") return <Text variant="body" color="muted">Loading the menu…</Text>;
  if (menu.data === null) {
    return <Notice tone="plain" icon="info">{`Menus aren't on Plansy yet. Ask ${placeName} for theirs, and tell staff about any allergies.`}</Notice>;
  }
  if (!m) return <Notice tone="plain" icon="info">{`${placeName} hasn't shared a menu with us yet. Tell staff about any allergies.`}</Notice>;
  const toggleDiet = (d: string) => setDiets((x) => (x.includes(d) ? x.filter((y) => y !== d) : [...x, d]));
  const ago = (iso: string) => agoText(iso, new Date(), "").trim();
  const confirmed = m.confirmedByVenueAt ? `Menu confirmed by the venue ${ago(m.confirmedByVenueAt)}` : `Menu from the venue's ${m.source === "venue_site" ? "website" : "upload"}, read ${ago(m.fetchedAt)}`;
  const outside = allergies.filter((a) => allergenKeys(a).length === 0);
  return (
    <View style={{ gap: 12 }} testID="menu-tab">
      <Text variant="caption" color="muted">{confirmed}</Text>
      <TextField label="Search dishes" hideLabel icon="magnifying-glass" placeholder="Search dishes" value={q} onChangeText={setQ} />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} aria-label="Menu filters" style={{ marginHorizontal: -20 }} contentContainerStyle={{ paddingHorizontal: 20, gap: 8 }}>
        {/* While allergies load, the filter switches on and waits; it never shows "add your allergies" to someone who has them. */}
        <Chip selected={mine && (filtering || !me.loaded)} onPress={() => (!me.loaded ? setMine(!mine) : allergies.length ? setMine(!mine) : setHint(true))}>My allergies</Chip>
        {["vegetarian", "vegan", "halal"].map((d) => <Chip key={d} selected={diets.includes(d)} onPress={() => toggleDiet(d)}>{humanise(d)}</Chip>)}
      </ScrollView>
      {mine && !me.loaded ? <Text variant="body" color="muted">Loading your allergies…</Text> : null}
      {me.failed ? <Notice tone="error" icon="warning-circle">We couldn't load your allergies, so dishes aren't checked against them. Try again in a moment, and tell staff about any allergies.</Notice> : null}
      {filtering ? (
        <Notice tone="warning" icon="warning-circle">{`Showing dishes the venue confirmed free of ${allergies.map(allergenWord).join(", ")}. Always tell staff about allergies when you order.`}</Notice>
      ) : null}
      {filtering && outside.length ? (
        <Notice tone="warning" icon="warning">{`Venues can't confirm ${outside.join(", ")} on Plansy yet, so no dish is shown as safe for it. Ask staff.`}</Notice>
      ) : null}
      {(hint || (mine && me.loaded && !me.failed)) && !allergies.length ? (
        <View style={{ gap: 8 }}>
          <Notice tone="plain" icon="info">{me.known ? "You haven't saved any allergies. Add them in Settings and this filter hides dishes that aren't safe for you. Only you see them." : session.status === "signedIn" ? "Add your allergies in Settings to filter this menu. Only you see them." : "Sign in and add your allergies to filter this menu."}</Notice>
          <View style={{ alignSelf: "flex-start" }}>
            <Button size="sm" variant="secondary" onPress={() => router.push(session.status === "signedIn" ? "/settings" : "/welcome")}>{session.status === "signedIn" ? "Open Settings" : "Sign in"}</Button>
          </View>
        </View>
      ) : null}
      {mine && !me.loaded ? null : (
        <>
          {items.length === 0 ? <Text variant="body" color="text-2">No dishes match. Try fewer filters.</Text> : null}
          {bySection(items).map((s) => (
            <View key={s.section} style={{ gap: 8 }}>
              <Text variant="overline" color="muted" style={{ marginTop: 6 }}>{s.section}</Text>
              <Card flat>
                {s.items.map((d, i) => <Dish key={d.id} d={d} allergies={allergies} first={i === 0} />)}
              </Card>
            </View>
          ))}
        </>
      )}
    </View>
  );
}

function Dish({ d, allergies, first }: { d: MenuItem; allergies: string[]; first: boolean }) {
  const c = useTheme().colors;
  const safety = allergies.length ? dishSafety(d, allergies) : null;
  const s = safety ? SAFETY[safety] : null;
  const color = s ? (s.tone === "success" ? c.success : s.tone === "error" ? c["error-strong"] : c.warning) : c["text-muted"];
  const contains = d.allergens.length ? `Contains ${d.allergens.map(allergenWord).join(", ")}` : null;
  // "May contain" is shown whoever wrote it (venue or menu reading), confirmed or not.
  const may = d.mayContain.length ? `May contain ${d.mayContain.map(allergenWord).join(", ")}` : null;
  const mineKeys = new Set(allergies.flatMap(matchKeys));
  const hit = (xs: string[]) => xs.filter((a) => matchKeys(a).some((k) => mineKeys.has(k))).map(allergenWord);
  const detail = safety === "contains" ? `${s!.text} ${hit(d.allergens).join(", ")}` : safety === "may_contain" ? `${s!.text} ${hit(d.mayContain).join(", ")}` : s?.text;
  return (
    <View style={{ paddingHorizontal: 14, paddingVertical: 12, borderTopWidth: first ? 0 : 1, borderTopColor: c.line, gap: 3 }}>
      <View style={{ flexDirection: "row", gap: 10 }}>
        <Text variant="label" style={{ flex: 1 }}>{d.name}</Text>
        {d.priceMinor !== null ? <Text variant="label">{money(d.priceMinor, d.currency)}</Text> : null}
      </View>
      {d.dietLabels.filter(Boolean).length ? <Text variant="caption" color="muted">{d.dietLabels.filter(Boolean).map(humanise).join(" · ")}</Text> : null}
      {contains || may ? <Text variant="caption" color="text-2">{[contains, may].filter(Boolean).join(". ")}</Text> : null}
      {!d.allergensConfirmed && !s ? <Text variant="caption" color="muted">Allergens not confirmed by the venue</Text> : null}
      {s ? (
        <View style={{ flexDirection: "row", alignItems: "center", gap: 5 }}>
          <Icon name={s.icon} size={14} weight="fill" color={color} />
          <Text variant="caption" weight={600} color="inherit" style={{ color, flex: 1 }}>{detail}</Text>
        </View>
      ) : null}
    </View>
  );
}
