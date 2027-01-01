/** Screen 12: every filter, in a bottom sheet. Nothing applies until "Show results". */
import { useState, type ReactNode } from "react";
import { View } from "react-native";
import { Button, Chip, ChipRow, Sheet, Switch, Text, space } from "@/src/ui";
import { VIBE_TAGS } from "@tonightly/contracts";
import type { Filters } from "../hub/feeds";
import { AREA_CHOICES } from "../hub/location";
import { NEAR_KM, isOn, toggleQuick } from "./QuickChips";

export const CATEGORIES: Array<{ key: string; label: string }> = [
  { key: "food", label: "Food" },
  { key: "events", label: "Events" },
  { key: "hospitality", label: "Brunch and stays" },
  { key: "business", label: "Business" },
  { key: "family", label: "Family" },
  { key: "culture", label: "Culture" },
  { key: "drinks", label: "Drinks" },
  { key: "nightlife", label: "Nightlife" },
];

/** Shops, offices, clinics: left out of every list unless picked here. */
const EVERYDAY = { key: "other", label: "Everyday" };

const PRICES: Array<{ max: number; label: string }> = [
  { max: 100_000, label: "Under KSh 1,000" },
  { max: 250_000, label: "Under KSh 2,500" },
  { max: 500_000, label: "Under KSh 5,000" },
];

const DIETS = [
  { key: "vegetarian", label: "Vegetarian" },
  { key: "vegan", label: "Vegan" },
  { key: "halal", label: "Halal" },
];
/** Allergen chips. "Nut-free" covers both kinds of nut: a tree-nut allergy must never get peanut-free only. */
const ALLERGEN_FREE: Array<{ label: string; keys: string[] }> = [
  { label: "Nut-free dishes", keys: ["peanut", "tree_nut"] },
  { label: "Gluten-free dishes", keys: ["gluten"] },
];
const hasAll = (list: string[] | undefined, keys: string[]) => keys.every((k) => list?.includes(k));
const toggleAll = (list: string[] | undefined, keys: string[]) => {
  const next = hasAll(list, keys) ? (list ?? []).filter((x) => !keys.includes(x)) : [...new Set([...(list ?? []), ...keys])];
  return next.length ? next : undefined;
};

/** How many filters are on (for the button's count). */
export function filterCount(f: Filters): number {
  return (f.kinds?.length ? 1 : 0) + (f.categories?.length ?? 0) + (f.openNow ? 1 : 0) + (f.maxPriceMinor ? 1 : 0) + (f.diets?.length ?? 0)
    + (f.allergenFree?.length ? 1 : 0) + (f.bookable ? 1 : 0) + (f.minRating ? 1 : 0) + (f.areas?.length ?? 0)
    + (f.radiusKm ? 1 : 0) + (f.vibes?.length ?? 0);
}

const toggle = (list: string[] | undefined, key: string) => (list?.includes(key) ? list.filter((x) => x !== key) : [...(list ?? []), key]);

type SheetProps = { value: Filters; onClose: () => void; onApply: (f: Filters) => void; /** Opens the full search. Left out: no such row. */ onFullSearch?: () => void };

export function FiltersSheet({ open, ...rest }: SheetProps & { open: boolean }) {
  // Mounted only while open, so each opening starts from the filters in use.
  return open ? <FiltersBody {...rest} /> : null;
}

function FiltersBody({ value, onClose, onApply, onFullSearch }: SheetProps) {
  const [f, setF] = useState<Filters>(value);
  const kind = f.kinds?.length === 1 ? f.kinds[0] : "all";
  return (
    <Sheet open title="Filters" onClose={onClose}>
      <View style={{ gap: space[5], padding: space.gutter }}>
        {/* The actions sit at the top: the sheet's own footer can't stick, and closing keeps nothing. */}
        <View style={{ flexDirection: "row", gap: space[3] }}>
          <View style={{ flex: 1 }}><Button kind="plain" size="sm" full onPress={() => setF({})} testID="filters-clear">Clear all</Button></View>
          <View style={{ flex: 2 }}><Button size="sm" full onPress={() => onApply(f)} testID="filters-apply">{`Show results${filterCount(f) ? ` (${filterCount(f)} filters)` : ""}`}</Button></View>
        </View>
        <Group title="Show">
          <ChipRow label="Show">
            {([["all", "Everything"], ["place", "Places"], ["event", "Events"]] as const).map(([k, label]) => (
              <Chip key={k} selected={kind === k} onPress={() => setF({ ...f, kinds: k === "all" ? undefined : [k] })}>{label}</Chip>
            ))}
          </ChipRow>
        </Group>
        <Group title="Kind of place">
          <ChipRow label="Kind of place">
            {[...CATEGORIES.filter((c) => c.key !== "events"), EVERYDAY].map((c) => <Chip key={c.key} selected={!!f.categories?.includes(c.key)} onPress={() => setF({ ...f, categories: toggle(f.categories, c.key) })}>{c.label}</Chip>)}
          </ChipRow>
        </Group>
        <Group title="Area">
          <ChipRow label="Area">
            {AREA_CHOICES.map((a) => <Chip key={a.name} selected={!!f.areas?.includes(a.name)} onPress={() => setF({ ...f, areas: toggle(f.areas, a.name) })}>{a.name}</Chip>)}
          </ChipRow>
        </Group>
        <Group title="How far">
          <ChipRow label="How far">
            <Chip selected={isOn(f, "near")} onPress={() => setF(toggleQuick(f, "near"))}>{`Within ${NEAR_KM} km`}</Chip>
          </ChipRow>
        </Group>
        <Group title="Feel">
          <ChipRow label="Feel">
            {VIBE_TAGS.map((v) => <Chip key={v.slug} selected={isOn(f, { vibe: v.slug })} onPress={() => setF(toggleQuick(f, { vibe: v.slug }))}>{v.label}</Chip>)}
          </ChipRow>
        </Group>
        <Group title="Price a head">
          <ChipRow label="Price a head">
            {PRICES.map((p) => <Chip key={p.max} selected={f.maxPriceMinor === p.max} onPress={() => setF({ ...f, maxPriceMinor: f.maxPriceMinor === p.max ? undefined : p.max })}>{p.label}</Chip>)}
          </ChipRow>
        </Group>
        <Group title="Food rules" hint="Shows only places that confirmed it. Allergen chips need a dish the venue confirmed free of it.">
          <ChipRow label="Food rules">
            {DIETS.map((d) => <Chip key={d.key} selected={!!f.diets?.includes(d.key)} onPress={() => setF({ ...f, diets: toggle(f.diets, d.key) })}>{d.label}</Chip>)}
            {ALLERGEN_FREE.map((d) => <Chip key={d.label} selected={hasAll(f.allergenFree, d.keys)} onPress={() => setF({ ...f, allergenFree: toggleAll(f.allergenFree, d.keys) })}>{d.label}</Chip>)}
          </ChipRow>
        </Group>
        <View style={{ gap: space[1] }}>
          <Switch checked={!!f.openNow} onChange={(v) => setF({ ...f, openNow: v || undefined })} label="Open now" description="By the hours we hold. A card says when nobody has checked them lately." />
          <Switch checked={!!f.bookable} onChange={(v) => setF({ ...f, bookable: v || undefined })} label="Takes bookings" />
          <Switch checked={f.minRating === 4} onChange={(v) => setF({ ...f, minRating: v ? 4 : undefined })} label="Rated 4 or more on Plansy" />
        </View>
        {onFullSearch ? <Button kind="plain" size="sm" icon="magnifying-glass" onPress={onFullSearch} testID="open-search">Search things to do, tags and group size</Button> : null}
      </View>
    </Sheet>
  );
}

function Group({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <View style={{ gap: space[2] }}>
      <Text variant="headline" heading>{title}</Text>
      {hint ? <Text variant="footnote" color="text-muted">{hint}</Text> : null}
      {children}
    </View>
  );
}
