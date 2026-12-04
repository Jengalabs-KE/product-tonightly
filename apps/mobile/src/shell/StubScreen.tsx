import { Button, EmptyState, Notice, Text, tokens } from "@tonightly/ui-native/v2";
import { useRouter } from "expo-router";
import { View } from "react-native";
import { Screen } from "./Screen";

/**
 * The placeholder each flow starts from (plan/05: "each flow has a stub from day one"). The
 * workstream named here replaces it with the real screen in its own src/features/<flow>/ folder,
 * so nobody else edits the router.
 */
export function StubScreen({ title, owner, body, back }: { title: string; owner: string; body?: string; back?: boolean }) {
  const router = useRouter();
  return (
    <Screen testID={`stub-${owner}`}>
      <View style={{ marginTop: tokens.space[3] }}>
        <Text variant="title-1" heading>{title}</Text>
      </View>
      <View style={{ marginTop: tokens.space[5], gap: tokens.space[4] }}>
        <EmptyState icon="hourglass-medium" title="Coming soon" body={body ?? "This screen is being built."} />
        <Notice tone="plain" icon="info">{`Built in ${owner}.`}</Notice>
        {back ? (
          <Button kind="plain" onPress={() => (router.canGoBack() ? router.back() : router.replace("/tonight"))}>Go back</Button>
        ) : null}
      </View>
    </Screen>
  );
}
