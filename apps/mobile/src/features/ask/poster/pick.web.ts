/** Choosing a poster in a browser: a file input, images only. */
import { checkImage, type PickResult } from "./pick.types";

export const canPick = true;

export function pickPoster(): Promise<PickResult> {
  return new Promise((resolve) => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = "image/jpeg,image/png,image/webp";
    input.setAttribute("data-testid", "poster-file");
    input.style.display = "none";
    let settled = false;
    const done = (r: PickResult) => {
      if (settled) return;
      settled = true;
      input.remove();
      resolve(r);
    };
    input.addEventListener("change", () => {
      const f = input.files?.[0];
      if (!f) return done({ kind: "cancelled" });
      const ok = checkImage(f.type, f.size);
      if (ok !== "ok") return done({ kind: ok });
      done({ kind: "picked", image: { uri: URL.createObjectURL(f), mimeType: f.type as "image/jpeg", bytes: f.size, name: f.name } });
    });
    input.addEventListener("cancel", () => done({ kind: "cancelled" }));
    document.body.appendChild(input);
    input.click();
  });
}
