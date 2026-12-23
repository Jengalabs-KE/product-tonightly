// pt5: the picture a tester chooses from their phone, redrawn small. Drawing it again leaves the
// file's location and camera data behind. Loaded only when a tester asks to add one.
import { FEEDBACK_PICTURE_MAX, FEEDBACK_PICTURE_SIDE } from "@tonightly/contracts";
import { ImageManipulator, SaveFormat } from "expo-image-manipulator";
import { launchImageLibraryAsync } from "expo-image-picker";
import { phoneMedia } from "../takes/media";

/** The chosen picture as base64 JPEG that fits; null when they chose none; "unreadable" otherwise. */
export async function pickPicture(): Promise<string | null | "unreadable"> {
  let uri: string | null = null;
  try {
    // The system's own picker: it gives the app the one picture, and needs no library permission.
    const picked = await launchImageLibraryAsync({ mediaTypes: ["images"], exif: false, quality: 1 });
    if (picked.canceled || !picked.assets[0]) return null;
    uri = picked.assets[0].uri;
    const { width, height } = await ImageManipulator.manipulate(uri).renderAsync();
    for (const [part, compress] of [[1, 0.7], [0.8, 0.6], [0.65, 0.5], [0.5, 0.4]] as const) {
      const side = Math.round(Math.min(FEEDBACK_PICTURE_SIDE * part, Math.max(width, height)));
      const drawn = await ImageManipulator.manipulate(uri).resize(height >= width ? { height: side } : { width: side }).renderAsync();
      const out = await drawn.saveAsync({ format: SaveFormat.JPEG, compress, base64: true });
      void phoneMedia.discard(out.uri);
      if (out.base64 && out.base64.length <= FEEDBACK_PICTURE_MAX) return out.base64;
    }
    return "unreadable";
  } catch {
    return "unreadable";
  } finally {
    // The picker leaves a copy in the app's cache.
    if (uri) void phoneMedia.discard(uri);
  }
}
