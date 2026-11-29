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

/** Bottom sheet. Esc and the scrim close it; focus moves in on open and back on close. */
export function Sheet({ open, title, onClose, children, inline }: SheetProps) {
  const titleId = useId();
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open || inline) return;
    const before = document.activeElement as HTMLElement | null;
    ref.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      before?.focus?.();
    };
  }, [open, inline, onClose]);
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
