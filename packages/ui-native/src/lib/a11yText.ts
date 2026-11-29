import { isValidElement, type ReactNode } from "react";

/**
 * Plain words for a React node, for the spoken label of a pressable card (a Pressable is one accessible
 * element on iOS and Android, so badges and freshness inside it are only heard if they are in its label).
 * Kit components that draw their words from props expose a static `a11yText(props)`.
 */
export function a11yText(node: ReactNode): string {
  if (node === null || node === undefined || typeof node === "boolean") return "";
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(a11yText).filter(Boolean).join(". ");
  if (isValidElement(node)) {
    const fn = (node.type as unknown as { a11yText?: (p: unknown) => string }).a11yText;
    const props = node.props as { children?: ReactNode };
    if (typeof node.type === "function" && typeof fn === "function") return fn(props);
    return a11yText(props.children);
  }
  return "";
}
