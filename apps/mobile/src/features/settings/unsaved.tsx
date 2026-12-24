/** Back on a page with changes not saved yet asks first, instead of dropping them without a word. */
import { Stack, useRouter } from "expo-router";
import { useCallback, useState, type ReactNode } from "react";
import { View } from "react-native";
import { useHardwareBack } from "../explore/v3/hardwareBack";
import { Button, Sheet, space, Text } from "../me/kit";

export function useUnsaved(dirty: boolean): { onBack: () => void; guard: ReactNode } {
  const router = useRouter();
  const [asking, setAsking] = useState(false);
  const goBack = () => (router.canGoBack() ? router.back() : router.replace("/me"));
  useHardwareBack(useCallback(() => {
    if (dirty) setAsking(true);
    return dirty;
  }, [dirty]));
  const guard = (
    <>
      {/* The iOS swipe would leave without asking, so it waits until nothing is unsaved. */}
      <Stack.Screen options={{ gestureEnabled: !dirty }} />
      <Sheet open={asking} title="Leave without saving?" onClose={() => setAsking(false)}>
        <View style={{ gap: space[3] }}>
          <Text variant="body" color="text-2">Your changes on this page will be lost.</Text>
          <Button full onPress={() => setAsking(false)}>Keep editing</Button>
          <Button variant="ghost" full testID="leave-unsaved" onPress={() => { setAsking(false); goBack(); }}>Leave without saving</Button>
        </View>
      </Sheet>
    </>
  );
  return { onBack: () => (dirty ? setAsking(true) : goBack()), guard };
}
