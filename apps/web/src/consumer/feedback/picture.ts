// pt5: the picture a tester chooses, redrawn small. Drawing it again leaves the file's camera and
// location data behind.
import { FEEDBACK_PICTURE_MAX, FEEDBACK_PICTURE_SIDE } from "@tonightly/contracts";

/** The picture as base64 JPEG that fits, or null when it can't be read or made small enough. */
export async function shrinkPicture(file: Blob): Promise<string | null> {
  let image: ImageBitmap;
  try {
    image = await createImageBitmap(file);
  } catch {
    return null;
  }
  try {
    for (const [side, quality] of [[1, 0.7], [0.8, 0.6], [0.65, 0.5], [0.5, 0.4]] as const) {
      const scale = Math.min(1, (FEEDBACK_PICTURE_SIDE * side) / Math.max(image.width, image.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(image.width * scale));
      canvas.height = Math.max(1, Math.round(image.height * scale));
      const paint = canvas.getContext("2d");
      if (!paint) return null;
      paint.drawImage(image, 0, 0, canvas.width, canvas.height);
      const base64 = canvas.toDataURL("image/jpeg", quality).split(",")[1] ?? "";
      if (base64 && base64.length <= FEEDBACK_PICTURE_MAX) return base64;
    }
    return null;
  } finally {
    image.close();
  }
}
