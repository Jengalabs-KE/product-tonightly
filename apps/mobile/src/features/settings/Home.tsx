/**
 * Settings (prototype "Settings and privacy"; docs/product/11 screens 44 and 45): account and
 * interests, notifications, language, low-data mode, privacy and permissions, your data, signed-in
 * phones, and Sign out. Every privacy right is two taps from here (docs/legal/07 rule 7).
 */
import { Button, Notice, space, Text, Toggle } from "../me/kit";
import { useRouter } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import { APP_VERSION } from "@/src/shell/config";
import { Screen } from "@/src/shell/Screen";
import { useSession, useShell } from "@/src/shell/Shell";
import { nav, type SettingsPage } from "../me/nav";
import { PageHeader, Row, Section } from "../me/ui";
import { CrewNotTold, useLeaving } from "./leaving";
import { setLowData, useLowData } from "./lowData";

/** `stillDeleting`: the session ended on the delete page and the account is still set to be deleted on this day. */
export function SettingsHome({ stillDeleting }: { stillDeleting?: string } = {}) {
  const router = useRouter();
  const session = useSession();
  const { session: store } = useShell();
  const lowData = useLowData();
  const [leaving, setLeaving] = useState(false);
  const me = session.status === "signedIn" ? session.user : null;
  const go = (p: SettingsPage) => () => router.push(nav.settings(p) as never);

  const signOut = async () => {
    setLeaving(true);
    await store.signOut();
    router.replace("/tonight");
  };
  const out = useLeaving(signOut);

  return (
    <Screen testID="settings">
      <PageHeader title="Settings" />
      {me?.deleteAt ? (
        <View style={{ marginBottom: space[4], gap: space[2] }} testID="deletion-pending-notice">
          <Notice tone="warning">{`Your account is set to be deleted on ${new Date(me.deleteAt).toLocaleDateString("en-KE", { weekday: "short", day: "numeric", month: "short", timeZone: "Africa/Nairobi" })}. Want to keep it?`}</Notice>
          <Button size="sm" onPress={go("delete")} testID="deletion-pending-open">Keep my account</Button>
        </View>
      ) : null}
      {me ? (
        <>
          <Section title="You">
            <Row icon="user-circle" label="Name and profile" detail={me.firstName ?? undefined} onPress={go("account")} testID="settings-account" />
            <Row icon="sparkle" label="Interests" detail="What you like, where you go out" onPress={go("interests")} testID="settings-interests" />
            <Row icon="map-pin" label="Spending and travel" detail="The most you'll spend, and where you can't go" onPress={go("limits")} last testID="settings-limits" />
          </Section>
          <Section title="App">
            <Row icon="bell" label="Notifications" detail="What we send, and when" onPress={go("notifications")} testID="settings-notifications" />
            <Row icon="compass" label="Language" detail="English" onPress={go("language")} />
            <View style={{ paddingVertical: space[2] }}>
              <Toggle checked={lowData} onChange={(v) => void setLowData(v)} label="Low-data mode" description="No photos in feeds; pictures load only when you open them." />
            </View>
          </Section>
          <Section title="Privacy">
            <Row icon="eyes" label="Who sees what" detail="Your visits, Takes and plans" onPress={go("privacy")} testID="settings-privacy" />
            <Row icon="hand-palm" label="Permissions" detail="Location, contacts, microphone and more" onPress={go("permissions")} testID="settings-permissions" />
            <Row icon="fork-knife" label="Allergies, diet and faith" detail="Only used to filter places" onPress={go("food")} testID="settings-food" />
            <Row icon="x" label="Blocked people" onPress={go("blocked")} />
            <Row icon="arrow-clockwise" label="Download my data" onPress={go("data")} testID="settings-data" />
            <Row icon="pencil-simple-line" label="Correct my details" detail="Your name and profile" onPress={go("account")} />
            <Row icon="device-mobile" label="Signed-in phones" detail="Sign out one, or everywhere" onPress={go("sessions")} testID="settings-sessions" />
            <Row icon="warning-circle" label="Delete my account" danger onPress={go("delete")} last testID="settings-delete" />
          </Section>

          <Text variant="caption" color="muted" style={{ marginTop: space[3] }}>
            We follow Kenya's Data Protection Act 2019. You can say no to any permission, change your mind here, get a copy of your data or delete it at any time.
          </Text>
          {out.asking ? <CrewNotTold onStay={out.stay} onLeave={() => void out.leave()} busy={leaving} /> : (
            <Button variant="secondary" full loading={leaving || out.checking} onPress={() => void out.leave()} style={{ marginTop: space[5] }} testID="sign-out">Sign out</Button>
          )}
        </>
      ) : (
        <>
          {stillDeleting ? (
            <View style={{ marginBottom: space[4] }} testID="still-deleting" role="alert">
              <Notice tone="error">{`You were signed out. Your account is still set to be deleted on ${stillDeleting}. Sign in to keep it.`}</Notice>
            </View>
          ) : null}
          <Section title="App">
            <View style={{ paddingVertical: space[2] }}>
              <Toggle checked={lowData} onChange={(v) => void setLowData(v)} label="Low-data mode" description="No photos in feeds; pictures load only when you open them." />
            </View>
          </Section>
          <Button full onPress={() => router.push("/welcome")} style={{ marginTop: space[5] }} testID="sign-in">Sign in</Button>
        </>
      )}
      <Text variant="caption" color="muted" style={{ marginTop: space[4], textAlign: "center" }}>{`Plansy ${APP_VERSION}`}</Text>
    </Screen>
  );
}
