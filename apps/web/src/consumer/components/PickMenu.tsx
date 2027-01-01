"use client";
// One button that opens a list to pick from: "All Nairobi" on Today, "Nairobi" on Explore, search and the map.
// A <details>, so it opens before (or without) the page's scripts. The scripts add what a menu needs: Escape and a
// tap elsewhere close it, and Escape puts the keyboard back on the button.
import { useEffect, useRef, type ReactNode } from "react";
import { Icon, type IconName } from "@tonightly/ui-web";

type PickMenuProps = {
  /** What is picked now: "Westlands". */
  label?: ReactNode;
  /** What is picked, for a screen reader: "Area". */
  name?: string;
  icon?: IconName;
  align?: "start" | "end";
  className?: string;
  /** A <summary> of the caller's own, in place of the chip. */
  button?: ReactNode;
  children: ReactNode;
};

export function PickMenu({ label, name, icon, align = "start", className, button, children }: PickMenuProps) {
  const box = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const close = (back: boolean) => {
      const d = box.current;
      if (!d?.open) return;
      d.open = false;
      if (back) d.querySelector("summary")?.focus();
    };
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") close(true); };
    const press = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) close(false); };
    // A list left with the Tab key closes behind it, so it never covers what the keyboard is on.
    const left = (e: FocusEvent) => { if (e.target instanceof Node && !box.current?.contains(e.target)) close(false); };
    document.addEventListener("keydown", key);
    document.addEventListener("pointerdown", press);
    document.addEventListener("focusin", left);
    return () => {
      document.removeEventListener("keydown", key);
      document.removeEventListener("pointerdown", press);
      document.removeEventListener("focusin", left);
    };
  }, []);
  return (
    <details ref={box} className={["c-pick", align === "end" && "c-pick-end", className].filter(Boolean).join(" ")}>
      {button ?? (
        <summary className="tn-chip tn-chip-sm">
          {icon ? <Icon name={icon} size={15} /> : null}
          <span className="tn-sr">{name}: </span>
          <span className="tn-ell">{label}</span>
          <Icon name="caret-right" size={13} />
        </summary>
      )}
      <div className="c-pick-list">{children}</div>
    </details>
  );
}
