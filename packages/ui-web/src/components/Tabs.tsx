import { useRef, type KeyboardEvent } from "react";
import { Icon, type IconName } from "./Icon";

export type TabItem = { key: string; label: string; icon: IconName; dot?: boolean };

/** The app's 5 tabs: Tonight, Explore, Plans, Seen, Me. Outline icons; filled and Dusk when active. */
export const MAIN_TABS: TabItem[] = [
  { key: "tonight", label: "Tonight", icon: "moon-stars" },
  { key: "explore", label: "Explore", icon: "compass" },
  { key: "plans", label: "Plans", icon: "users-three" },
  { key: "seen", label: "Seen", icon: "eyes" },
  { key: "me", label: "Me", icon: "user-circle" },
];

function useArrowKeys(count: number, active: number, select: (i: number) => void) {
  const refs = useRef<Array<HTMLButtonElement | null>>([]);
  const onKeyDown = (e: KeyboardEvent) => {
    const step = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    const to = e.key === "Home" ? 0 : e.key === "End" ? count - 1 : step ? (active + step + count) % count : -1;
    if (to < 0) return;
    e.preventDefault();
    select(to);
    refs.current[to]?.focus();
  };
  return { refs, onKeyDown };
}

export function TabBar({ items = MAIN_TABS, active, onChange, label = "Main" }: { items?: TabItem[]; active: string; onChange?: (key: string) => void; label?: string }) {
  const idx = Math.max(0, items.findIndex((t) => t.key === active));
  const { refs, onKeyDown } = useArrowKeys(items.length, idx, (i) => onChange?.(items[i]!.key));
  return (
    <nav className="tn-tabbar" aria-label={label}>
      <div role="tablist" aria-label={label} style={{ display: "contents" }} onKeyDown={onKeyDown}>
        {items.map((t, i) => {
          const on = t.key === active;
          return (
            <button key={t.key} ref={(el) => { refs.current[i] = el; }} type="button" role="tab" aria-selected={on} tabIndex={on ? 0 : -1}
              className="tn-tab" onClick={() => onChange?.(t.key)} aria-label={t.dot && !on ? `${t.label}, new activity` : t.label}>
              <Icon name={t.icon} weight={on ? "fill" : "regular"} size={26} />
              {t.dot && !on ? <span className="tn-tdot" aria-hidden /> : null}
              <span aria-hidden>{t.label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}

export function SegmentedControl({ options, value, onChange, label }: { options: Array<{ value: string; label: string }>; value: string; onChange?: (v: string) => void; label: string }) {
  const idx = Math.max(0, options.findIndex((o) => o.value === value));
  const { refs, onKeyDown } = useArrowKeys(options.length, idx, (i) => onChange?.(options[i]!.value));
  return (
    <div className="tn-seg" role="tablist" aria-label={label} onKeyDown={onKeyDown}>
      {options.map((o, i) => (
        <button key={o.value} ref={(el) => { refs.current[i] = el; }} type="button" role="tab" aria-selected={o.value === value}
          tabIndex={o.value === value ? 0 : -1} className="tn-seg-opt" onClick={() => onChange?.(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}
