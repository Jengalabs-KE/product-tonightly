import { useRouter } from "expo-router";
import { View } from "react-native";
import { Screen } from "./Screen";
import { Button, EmptyCopy, Notice, Text, space } from "./ui";

/**
 * The placeholder each flow starts from (plan/05: "each flow has a stub from day one"). The
 * workstream named here replaces it with the real screen in its own src/features/<flow>/ folder,
 * so nobody else edits the router.
 */
export function StubScreen({ title, owner, body, back }: { title: string; owner: string; body?: string; back?: boolean }) {
  const router = useRouter();
  return (
    <Screen testID={`stub-${owner}`}>
      <Text variant="title-1" heading style={{ marginTop: space[3] }}>{title}</Text>
      <View style={{ marginTop: space[5], gap: space[4] }}>
        <EmptyCopy kind="no-plans" title="Coming soon" body={body ?? "This screen is being built."} />
        <Notice tone="plain" icon="info">{`Built in ${owner}.`}</Notice>
        {back ? (
          <Button kind="plain" onPress={() => (router.canGoBack() ? router.back() : router.replace("/tonight"))}>Go back</Button>
        ) : null}
      </View>
    </Screen>
  );
}
