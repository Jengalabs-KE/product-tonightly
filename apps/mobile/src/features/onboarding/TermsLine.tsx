import { Linking, View } from "react-native";
import { TERMS_URL } from "@/src/shell/config";
import { Pressable } from "@/src/ui";
import { space, TAP, Text } from "../me/kit";
import { Checkbox } from "./parts";
import { TERMS_BOX } from "./terms";

/** The unticked terms box with its link, for an account already signed in (Name.tsx, Agree.tsx). */
export function TermsLine({ agreed, onChange, above }: { agreed: boolean; onChange: (v: boolean) => void; above?: string }) {
  const termsUrl = TERMS_URL;
  return (
    <View style={{ gap: space[1] }} testID="terms-line">
      {above ? <Text variant="footnote" color="text-2">{above}</Text> : null}
      <Checkbox checked={agreed} onChange={onChange} label={TERMS_BOX} testID="terms-agree" />
      {termsUrl ? (
        <Pressable role="link" feedback="dim" hitSlop={8} style={{ minHeight: TAP, justifyContent: "center", alignSelf: "flex-start" }} onPress={() => void Linking.openURL(termsUrl).catch(() => undefined)}>
          <Text variant="caption" color="primary" weight={700}>Read the Terms of use</Text>
        </Pressable>
      ) : (
        <Text variant="caption" color="text-2">The Terms of use are not linked in this build.</Text>
      )}
    </View>
  );
}
