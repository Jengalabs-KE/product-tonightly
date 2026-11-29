import { useId } from "react";

export const cx = (...c: Array<string | false | null | undefined>) => c.filter(Boolean).join(" ");

/** A stable id that is safe inside SVG url(#...) references. */
export function useSvgUid(): string {
  return useId().replace(/[^a-zA-Z0-9]/g, "");
}
