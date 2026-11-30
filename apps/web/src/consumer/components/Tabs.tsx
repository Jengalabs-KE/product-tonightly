"use client";
// Tabs over server-rendered panels: every panel is in the HTML (search engines read them all);
// only the chosen one shows. Uses the kit's segmented control.
import { useId, useState, type ReactNode } from "react";
import { SegmentedControl } from "@tonightly/ui-web";

export function Tabs({ label, tabs }: { label: string; tabs: Array<{ key: string; label: string; panel: ReactNode }> }) {
  const [active, setActive] = useState(tabs[0]?.key ?? "");
  const id = useId();
  return (
    <div>
      <SegmentedControl label={label} value={active} onChange={setActive} options={tabs.map((t) => ({ value: t.key, label: t.label }))} />
      {tabs.map((t) => (
        <div key={t.key} role="tabpanel" id={`${id}-${t.key}`} aria-label={t.label} hidden={t.key !== active} style={{ marginTop: "1.25rem" }}>
          {t.panel}
        </div>
      ))}
    </div>
  );
}
