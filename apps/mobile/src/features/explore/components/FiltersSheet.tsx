/** Screen 12: every filter, in a bottom sheet. Nothing applies until "Show results". */
import { Button, Chip, ChipRow, Sheet, Text, Toggle } from "@tonightly/ui-native";
import { useState, type ReactNode } from "react";
import { View } from "react-native";
import type { Filters } from "../hub/feeds";
import { AREA_CHOICES } from "../hub/location";

export const CATEGORIES: Array<{ key: string; label: string }> = [
  { key: "food", label: "Food" },
  { key: "drinks", label: "Drinks" },
  { key: "nightlife", label: "Nightlife" },
  { key: "events", label: "Events" },
  { key: "hospitality", label: "Brunch and stays" },
  { key: "business", label: "Business" },
  { key: "family", label: "Family" },
  { key: "culture", label: "Culture" },
];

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
const ALLERGEN_FREE = [
  { key: "peanut", label: "Nut-free dishes" },
  { key: "gluten", label: "Gluten-free dishes" },
];

/** How many filters are on (for the button's count). */
export function filterCount(f: Filters): number {
  return (f.kinds?.length ? 1 : 0) + (f.categories?.length ?? 0) + (f.openNow ? 1 : 0) + (f.maxPriceMinor ? 1 : 0) + (f.diets?.length ?? 0)
    + (f.allergenFree?.length ?? 0) + (f.bookable ? 1 : 0) + (f.minRating ? 1 : 0) + (f.areas?.length ?? 0);
}

const toggle = (list: string[] | undefined, key: string) => (list?.includes(key) ? list.filter((x) => x !== key) : [...(list ?? []), key]);

export function FiltersSheet({ open, value, onClose, onApply }: { open: boolean; value: Filters; onClose: () => void; onApply: (f: Filters) => void }) {
  // Mounted only while open, so each opening starts from the filters in use.
  return open ? <FiltersBody value={value} onClose={onClose} onApply={onApply} /> : null;
}

function FiltersBody({ value, onClose, onApply }: { value: Filters; onClose: () => void; onApply: (f: Filters) => void }) {
  const [f, setF] = useState<Filters>(value);
  const kind = f.kinds?.length === 1 ? f.kinds[0] : "all";
  return (
    <Sheet open title="Filters" onClose={onClose}>
      <View style={{ gap: 18, paddingBottom: 8 }}>
        <Group title="Show">
          <ChipRow label="Show">
            {([["all", "Everything"], ["place", "Places"], ["event", "Events"]] as const).map(([k, label]) => (
              <Chip key={k} selected={kind === k} onPress={() => setF({ ...f, kinds: k === "all" ? undefined : [k] })}>{label}</Chip>
            ))}
          </ChipRow>
        </Group>
        <Group title="Kind of night">
          <ChipRow label="Kind of night">
            {CATEGORIES.map((c) => <Chip key={c.key} selected={!!f.categories?.includes(c.key)} onPress={() => setF({ ...f, categories: toggle(f.categories, c.key) })}>{c.label}</Chip>)}
          </ChipRow>
        </Group>
        <Group title="Area">
          <ChipRow label="Area">
            {AREA_CHOICES.map((a) => <Chip key={a.name} selected={!!f.areas?.includes(a.name)} onPress={() => setF({ ...f, areas: toggle(f.areas, a.name) })}>{a.name}</Chip>)}
          </ChipRow>
        </Group>
        <Group title="Price a head">
          <ChipRow label="Price a head">
            {PRICES.map((p) => <Chip key={p.max} selected={f.maxPriceMinor === p.max} onPress={() => setF({ ...f, maxPriceMinor: f.maxPriceMinor === p.max ? undefined : p.max })}>{p.label}</Chip>)}
          </ChipRow>
        </Group>
        <Group title="Food rules" hint="A diet chip shows places that confirmed it. Your saved allergies always apply.">
          <ChipRow label="Food rules">
            {DIETS.map((d) => <Chip key={d.key} selected={!!f.diets?.includes(d.key)} onPress={() => setF({ ...f, diets: toggle(f.diets, d.key) })}>{d.label}</Chip>)}
            {ALLERGEN_FREE.map((d) => <Chip key={d.key} selected={!!f.allergenFree?.includes(d.key)} onPress={() => setF({ ...f, allergenFree: toggle(f.allergenFree, d.key) })}>{d.label}</Chip>)}
          </ChipRow>
        </Group>
        <View style={{ gap: 4 }}>
          <Toggle checked={!!f.openNow} onChange={(v) => setF({ ...f, openNow: v || undefined })} label="Open now" description="Places with checked hours that are open right now." />
          <Toggle checked={!!f.bookable} onChange={(v) => setF({ ...f, bookable: v || undefined })} label="Takes bookings" />
          <Toggle checked={f.minRating === 4} onChange={(v) => setF({ ...f, minRating: v ? 4 : undefined })} label="Rated 4 or more on Plansy" />
        </View>
        <View style={{ flexDirection: "row", gap: 10 }}>
          <View style={{ flex: 1 }}><Button variant="ghost" full onPress={() => setF({})} testID="filters-clear">Clear all</Button></View>
          <View style={{ flex: 2 }}><Button full onPress={() => onApply(f)} testID="filters-apply">Show results</Button></View>
        </View>
      </View>
    </Sheet>
  );
}

function Group({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <View style={{ gap: 8 }}>
      <Text variant="label" heading>{title}</Text>
      {hint ? <Text variant="caption" color="muted">{hint}</Text> : null}
      {children}
    </View>
  );
}
