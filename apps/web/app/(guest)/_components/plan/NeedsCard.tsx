"use client";

import { useState } from "react";
import { Button, Chip, ChipRow, Icon, Text } from "@tonightly/ui-web";
import { call } from "../../_lib/api";
import { errorText } from "../../_lib/errors";
import type { Needs } from "../../_lib/types";
import type { Track } from "./PlanHome";

/** Budget caps a head, in shillings. Stored in minor units (cents). */
export const BUDGETS = [1500, 2500, 4000] as const;
/** Place tags the Huddle engine can rule out for tonight. */
export const NOT_TONIGHT = [
  { tag: "club", label: "No clubs" },
  { tag: "alcohol", label: "No alcohol" },
  { tag: "loud", label: "Nothing too loud" },
] as const;

/** D19: private needs for this Plan. Nobody else sees them; the crew sees only the effect. */
export function NeedsCard({ planId, needs, track, onSaved }: { planId: string; needs: Needs | null; track: Track; onSaved: (n: Needs | null) => void }) {
  const [open, setOpen] = useState(false);
  const [cap, setCap] = useState<number | null>(needs?.budgetCapMinor ?? null);
  const [tags, setTags] = useState<string[]>(needs?.notTonight ?? []);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  const has = !!needs && (needs.budgetCapMinor !== null || needs.notTonight.length > 0);

  async function save() {
    setBusy(true);
    setError(null);
    setSaved(false);
    try {
      // Only the fields this page shows: a start area set in the app stays as it is.
      const r = await track(call("putNeeds", { params: { planId }, body: { budgetCapMinor: cap, currency: cap === null ? null : "KES", notTonight: tags } }));
      onSaved(r.needs);
      setSaved(true);
      setOpen(false);
      requestAnimationFrame(() => document.getElementById("g-needs-open")?.focus());
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  const toggle = (t: string) => setTags((v) => (v.includes(t) ? v.filter((x) => x !== t) : [...v, t]));

  return (
    <section className="g-card g-private" aria-labelledby="g-needs-title">
      <div className="g-row-between g-title-row">
        <div>
          <Text variant="overline" color="primary" as="p"><Icon name="eyes" size={13} /> Only you see this</Text>
          <Text variant="title-3" as="h2" id="g-needs-title">Anything we should know?</Text>
        </div>
        {!open ? (
          <Button size="sm" variant="secondary" id="g-needs-open" onClick={() => {
            // Start from what is saved now (it may have changed in the app since this page opened).
            setCap(needs?.budgetCapMinor ?? null);
            setTags(needs?.notTonight ?? []);
            setOpen(true);
          }}>{has ? "Change" : "Add"}</Button>
        ) : null}
      </div>
      <Text variant="caption" color="muted" as="p" className="g-gap-xs">
        A budget or a no-go for tonight. The crew never sees it. They only see that some places were left out to fit everyone.
      </Text>
      {!open && has ? (
        <Text variant="label" color="text-2" as="p" className="g-gap-sm">
          {[
            needs!.budgetCapMinor !== null ? `Up to KSh ${(needs!.budgetCapMinor / 100).toLocaleString("en-GB")} a head` : null,
            ...needs!.notTonight.map((t) => NOT_TONIGHT.find((n) => n.tag === t)?.label ?? `No ${t.replace(/_/g, " ")}`),
          ].filter(Boolean).join(" · ")}
        </Text>
      ) : null}
      <p className="tn-t-caption tn-c-success g-gap-xs" role="status">{saved && !open ? "Saved. Only you can see it." : ""}</p>
      {open ? (
        <div className="g-gap-md">
          <Text variant="label" as="h3">Budget a head</Text>
          <ChipRow label="Budget a head">
            {BUDGETS.map((b) => (
              <Chip key={b} selected={cap === b * 100} onClick={() => setCap(cap === b * 100 ? null : b * 100)}>Up to KSh {b.toLocaleString("en-GB")}</Chip>
            ))}
            <Chip selected={cap === null} onClick={() => setCap(null)}>No cap</Chip>
          </ChipRow>
          <Text variant="label" as="h3" className="g-gap-md">Not tonight</Text>
          <ChipRow label="Not tonight">
            {NOT_TONIGHT.map((n) => (
              <Chip key={n.tag} selected={tags.includes(n.tag)} onClick={() => toggle(n.tag)}>{n.label}</Chip>
            ))}
          </ChipRow>
          <div className="g-row g-gap-md">
            <Button size="sm" loading={busy} onClick={() => void save()}>Save privately</Button>
            <Button size="sm" variant="ghost" onClick={() => { requestAnimationFrame(() => document.getElementById("g-needs-open")?.focus()); setOpen(false); setCap(needs?.budgetCapMinor ?? null); setTags(needs?.notTonight ?? []); }}>Cancel</Button>
          </div>
        </div>
      ) : null}
      {error ? <p className="g-error" role="alert">{error}</p> : null}
    </section>
  );
}
