import { EmptyState, tokens } from "@tonightly/ui-native/v2";
import { useRouter } from "expo-router";
import { Appear } from "@/src/ui/motion";
import { Screen } from "./Screen";

/** The not-found screen's words (FIX-SPEC pdes03). */
export const NOT_FOUND = { title: "We can't find that page.", body: "It may have moved or been removed.", action: "Go to Today" } as const;

export function NotFoundScreen() {
  const router = useRouter();
  return (
    <Screen testID="not-found">
      <Appear style={{ marginTop: tokens.space[16] }}>
        <EmptyState icon="map-trifold" title={NOT_FOUND.title} body={NOT_FOUND.body} action={NOT_FOUND.action} onAction={() => router.replace("/tonight")} />
      </Appear>
    </Screen>
  );
}
