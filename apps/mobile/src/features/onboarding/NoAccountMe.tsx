import { Button, Card, Icon, radius, space, Text, useTheme } from "../me/kit";
import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useState } from "react";
import { View } from "react-native";
import { Screen } from "@/src/shell/Screen";
import { useShell } from "@/src/shell/Shell";
import { Pressable } from "@/src/ui";
import { phoneKindName, prunePhoneSaves, readPhoneSaves, type PhoneSave } from "./phoneKept";
import { prunePhonePlans, readPhonePlans } from "./phonePlans";

/**
 * Prototype v3 `no-account-me` (F4): no-account mode on the Me tab. What is kept on this phone,
 * clearly labelled, with Create account and Sign in; settings (appearance, low data) still work.
 *
 * What no-account mode allows: Today, Explore, search, place and event pages, saving to Want to go
 * on this phone, Tilly's entry, appearance and low data. What asks for an account (through Welcome,
 * which then reads as "Plan this with friends?"): starting or joining a plan in the app, votes,
 * Takes, following people, reports and bookings.
 */
export function NoAccountMe() {
  const router = useRouter();
  const c = useTheme().colors;
  const { api, kv } = useShell();
  const [saves, setSaves] = useState<PhoneSave[] | null>(null);
  const [plans, setPlans] = useState<number | null>(null);
  useFocusEffect(
    useCallback(() => {
      let live = true;
      void readPhoneSaves(kv).then((l) => live && setSaves(l));
      void readPhonePlans(kv).then((l) => live && setPlans(l.length));
      // Then drop what is no longer listed.
      void prunePhoneSaves(api, kv).then((l) => live && setSaves(l));
      void prunePhonePlans(api, kv);
      return () => {
        live = false;
      };
    }, [api, kv]),
  );
  const n = saves?.length ?? 0;
  return (
    <Screen testID="me-no-account">
      <Text variant="large-title" heading style={{ marginTop: space[1] }}>Me</Text>
      <View style={{ marginTop: space[4] }}>
        <Card style={{ padding: space[4] }}>
          <Text variant="headline">On this phone only</Text>
          <Text variant="footnote" color="muted" style={{ marginTop: space[1] }}>If you delete the app, these go too. Make an account to keep them and plan with friends.</Text>
          <View style={{ marginTop: space[3], gap: space[1] }}>
            <Button full onPress={() => router.push("/phone")} testID="me-create-account">Create account</Button>
            <Button full variant="ghost" onPress={() => router.push("/sign-in")} testID="me-sign-in">Sign in</Button>
          </View>
        </Card>
      </View>
      <Text variant="footnote" color="muted" weight={600} style={{ marginTop: space[6], marginBottom: space[2] }}>Kept on this phone</Text>
      <View style={{ borderRadius: radius.lg, backgroundColor: c.card, overflow: "hidden" }}>
        {plans ? <Row icon="calendar-check" title="Plans" value={String(plans)} testID="me-phone-plans" onPress={() => router.push("/plans")} /> : null}
        <Row icon="heart" title="Want to go" value={saves ? String(n) : "…"} testID="me-phone-saves" onPress={n > 0 ? () => router.push("/explore") : undefined} />
      </View>
      {saves && n > 0 ? (
        <View style={{ marginTop: space[2], gap: space[1] }}>
          {saves.slice(-5).reverse().map((s, i) => (
            <Text key={i} variant="footnote" color="text-2">{`· ${s.name ?? phoneKindName(s.target)}`}</Text>
          ))}
        </View>
      ) : (
        <Text variant="footnote" color="muted" style={{ marginTop: space[2] }}>Tap the heart on a place or event to keep it here.</Text>
      )}
      <Text variant="footnote" color="muted" weight={600} style={{ marginTop: space[6], marginBottom: space[2] }}>Settings</Text>
      <View style={{ borderRadius: radius.lg, backgroundColor: c.card, overflow: "hidden" }}>
        <Row icon="sliders-horizontal" title="Appearance, low data and privacy" testID="me-settings" onPress={() => router.push("/settings")} />
      </View>
    </Screen>
  );
}

function Row({ icon, title, value, onPress, testID }: { icon: "heart" | "sliders-horizontal" | "calendar-check"; title: string; value?: string; onPress?: () => void; testID?: string }) {
  const c = useTheme().colors;
  return (
    <Pressable role={onPress ? "button" : undefined} feedback="row" onPress={onPress} disabled={!onPress} testID={testID} aria-label={value ? `${title}, ${value}` : title}
      style={{ flexDirection: "row", alignItems: "center", gap: space[3], minHeight: space[12], paddingHorizontal: space[3] }}>
      <View style={{ width: space[8], height: space[8], borderRadius: radius.sm, backgroundColor: c["primary-soft"], alignItems: "center", justifyContent: "center" }}>
        <Icon name={icon} size={16} weight="fill" color={c["primary-text"]} />
      </View>
      <Text variant="body" style={{ flex: 1 }}>{title}</Text>
      {value ? <Text variant="body" color="muted">{value}</Text> : null}
      {onPress ? <Icon name="caret-right" size={16} color={c["text-muted"]} /> : null}
    </Pressable>
  );
}
