// Stub from B12. B17 owns this folder and replaces it with the real profile; keep a way to sign in and out.
import { Button, Notice, Text } from "@tonightly/ui-native";
import { useRouter } from "expo-router";
import { View } from "react-native";
import { Screen } from "@/src/shell/Screen";
import { useSession, useShell } from "@/src/shell/Shell";

export function MeScreen() {
  const router = useRouter();
  const session = useSession();
  const { session: store } = useShell();
  const signedIn = session.status === "signedIn";
  return (
    <Screen testID="me">
      <Text variant="title-1" heading style={{ marginTop: 10 }}>Me</Text>
      <View style={{ marginTop: 18, gap: 12 }}>
        {signedIn ? (
          <>
            <Text variant="body" color="text-2">{session.user.firstName ? `Signed in as ${session.user.firstName}.` : "You're signed in."}</Text>
            <Button variant="secondary" onPress={() => router.push("/settings")}>Settings and privacy</Button>
            <Button variant="ghost" onPress={() => void store.signOut()} testID="sign-out">Sign out</Button>
          </>
        ) : (
          <>
            <Text variant="body" color="text-2">Sign in to plan with friends, save places and write Takes.</Text>
            <Button onPress={() => router.push("/welcome")} testID="sign-in">Sign in</Button>
          </>
        )}
        <Notice tone="plain" icon="info">Your profile, Seen, Takes and settings are built in B17.</Notice>
      </View>
    </Screen>
  );
}
