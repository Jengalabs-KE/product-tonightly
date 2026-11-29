import { useEffect, useId, useRef, type ReactNode } from "react";
import { cx } from "../lib/util";
import { IconButton } from "./Button";
import { Text } from "./Text";

export type SheetProps = {
  open: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
  /** Render in place instead of over the page (gallery, previews). */
  inline?: boolean;
};

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select, textarea, [tabindex]:not([tabindex="-1"])';

/** Bottom sheet. Esc and the scrim close it; focus moves in on open, stays inside, and goes back on close. */
export function Sheet({ open, title, onClose, children, inline }: SheetProps) {
  const titleId = useId();
  const ref = useRef<HTMLDivElement>(null);
  // Keep the latest onClose without re-running the open/close effect (an inline arrow changes every render).
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(() => {
    if (!open || inline) return;
    const opener = document.activeElement as HTMLElement | null;
    ref.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") return closeRef.current();
      if (e.key !== "Tab" || !ref.current) return;
      const items = [...ref.current.querySelectorAll<HTMLElement>(FOCUSABLE)];
      if (!items.length) return;
      const first = items[0]!;
      const last = items[items.length - 1]!;
      if (e.shiftKey && (document.activeElement === first || document.activeElement === ref.current)) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      opener?.focus?.();
    };
  }, [open, inline]);
  if (!open) return null;
  return (
    <div className={cx("tn-scrim", inline && "tn-scrim-inline")} onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div ref={ref} className="tn-sheet" role="dialog" aria-modal={inline ? undefined : true} aria-labelledby={titleId} tabIndex={-1}>
        <div className="tn-sheet-grab" aria-hidden />
        <div className="tn-sheet-head">
          <Text variant="title-3" as="h2" id={titleId} className="tn-grow">{title}</Text>
          <IconButton icon="x" label="Close" onClick={onClose} />
        </div>
        {children}
      </div>
    </div>
  );
}
