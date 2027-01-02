/** Plans kept on this phone (plan/24 row PF27): the list, with Remove, and for someone signed in, Add to my account. */
import { keptPlanPassed, keptPlanTitle, type KeptPlan } from "@tonightly/contracts";
import { Card, Sheet, Text } from "@tonightly/ui-native";
import { Button } from "./Button";
import { useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { View } from "react-native";
import { useShell } from "@/src/shell/Shell";
import { prunePhonePlans, readPhonePlans, removePhonePlan } from "../../onboarding/phonePlans";
import { occasionLabel } from "../logic/rules";
import { dayText, minutesOf, rangeText } from "../logic/time";
import { SectionLabel } from "./parts";

export const keptTitle = (p: KeptPlan) => keptPlanTitle(p, occasionLabel(p.occasion));

/** "Fri 26 Dec, 7 – 11pm", with a note once the time has gone. */
export function keptWhen(p: KeptPlan, now: Date = new Date()): string {
  const when = `${dayText(p.planDate)}, ${rangeText(minutesOf(p.window.start, p.planDate), minutesOf(p.window.end, p.planDate))}`;
  return keptPlanPassed(p, now) ? `${when} · This time has passed` : when;
}

/** The kept plans, read again each time the screen is looked at, then without the names of listings that are gone. Null until read. */
export function usePhonePlans() {
  const { api, kv } = useShell();
  const [plans, setPlans] = useState<KeptPlan[] | null>(null);
  const reload = useCallback(() => readPhonePlans(kv).then(setPlans), [kv]);
  useFocusEffect(useCallback(() => {
    void reload().then(() => prunePhonePlans(api, kv)).then(setPlans);
  }, [api, kv, reload]));
  return { plans, reload };
}

export function KeptPlanList({ plans, header, onChange, onAdd, adding, now }: {
  plans: KeptPlan[]; header: string; onChange: () => unknown; onAdd?: (p: KeptPlan) => void; adding?: string | null; now?: Date;
}) {
  const { kv } = useShell();
  const [going, setGoing] = useState<KeptPlan | null>(null);
  const [at] = useState(() => now ?? new Date());
  if (plans.length === 0) return null;
  const remove = async () => {
    if (!going) return;
    await removePhonePlan(kv, going.id);
    setGoing(null);
    await onChange();
  };
  return (
    <View testID="kept-plans">
      <SectionLabel>{header}</SectionLabel>
      <View style={{ gap: 12 }}>
        {plans.map((p) => (
          <Card key={p.id} style={{ padding: 16 }}>
            <Text variant="title-3">{keptTitle(p)}</Text>
            <Text variant="caption" color="muted">{keptWhen(p, at)}</Text>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 10 }}>
              {onAdd && !keptPlanPassed(p, at) ? (
                <Button size="sm" variant="secondary" loading={adding === p.id} disabled={!!adding} onPress={() => onAdd(p)} testID={`kept-add-${p.id}`}>Add to my account</Button>
              ) : null}
              <Button size="sm" variant="ghost" onPress={() => setGoing(p)} testID={`kept-remove-${p.id}`}>Remove</Button>
            </View>
          </Card>
        ))}
      </View>
      <Sheet open={!!going} title="Remove from this phone" onClose={() => setGoing(null)}>
        <View style={{ gap: 12 }}>
          <Text variant="body" color="text-2">{`${going ? keptTitle(going) : ""}: it is only kept here, so it can't be brought back.`}</Text>
          <Button full variant="secondary" onPress={() => void remove()} testID="kept-remove-confirm">Remove</Button>
          <Button full variant="ghost" onPress={() => setGoing(null)}>Keep it</Button>
        </View>
      </Sheet>
    </View>
  );
}
