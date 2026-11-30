import { useEffect, useState } from "react";
import { Keyboard, Platform, View } from "react-native";

/**
 * Space under a sheet's last field while the iOS keyboard is up. The kit's Sheet is a Modal with no
 * keyboard handling (request to B10); without this the note field and Send sit under the keyboard.
 * Android resizes the window itself (checked on a device in the Mac check).
 */
export function KeyboardSpace() {
  const [h, setH] = useState(0);
  useEffect(() => {
    if (Platform.OS !== "ios") return;
    const show = Keyboard.addListener("keyboardWillShow", (e) => setH(e.endCoordinates.height));
    const hide = Keyboard.addListener("keyboardWillHide", () => setH(0));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);
  return h ? <View style={{ height: h }} /> : null;
}
