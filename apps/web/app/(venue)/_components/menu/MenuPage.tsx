"use client";
/**
 * V5: menu upload, review of what we read, and allergens per dish.
 *
 * G4 (plan/03): only the venue marks allergens; a reading only adds "may contain" risks and nothing
 * here removes one that came from the menu text. A dish counts as confirmed only after the venue
 * ticks "Checked". All dishes confirmed earns the "Info verified" mark on the public page.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Badge, Button, Chip, CredentialMark, Icon, Notice, SegmentedControl, Text, TextField } from "@tonightly/ui-web";
import { ago, dayText } from "../../_lib/format";
import { errorStatus, errorText, isNotOpen } from "../../_lib/errors";
import { useUnsaved } from "../../_lib/leave";
import { ALLERGENS, DIETS, allergenLabel, checkDishes, fromMenuItem, mergeReading, menuCounts, toPublish, toggleAllergen, toggleDiet, toggleMayContain, type EditDish } from "../../_lib/menu";
import { useVenueSession } from "../../_lib/session";
import type { Menu, MenuDraft } from "../../_lib/types";
import { MENU_TYPES, fileProblem, putFile } from "../../_lib/upload";
import { useVenueArea } from "../VenueArea";
import { Check, Loading, OpensSoon, Section, Status } from "../ui";

type Load = { kind: "loading" } | { kind: "closed" } | { kind: "error"; text: string } | { kind: "ok" };
type Filter = "all" | "todo" | "done";

export function MenuPage() {
  const { venue } = useVenueSession();
  const { placeId, canEdit, reload } = useVenueArea();
  const [load, setLoad] = useState<Load>({ kind: "loading" });
  const [menu, setMenu] = useState<Menu | null>(null);
  const [draft, setDraft] = useState<MenuDraft | null>(null);
  const [dishes, setDishes] = useState<EditDish[]>([]);
  const [dirty, setDirty] = useState(false);
  const [filter, setFilter] = useState<Filter>("all");
  const [state, setState] = useState<{ kind: "idle" } | { kind: "saved"; text: string } | { kind: "error"; text: string }>({ kind: "idle" });
  const [busy, setBusy] = useState(false);
  const watching = useRef<string | null>(null);

  const adoptMenu = useCallback((m: Menu | null) => {
    setMenu(m);
    setDishes((m?.items ?? []).map(fromMenuItem));
    setDirty(false);
  }, []);

  const fetchMenu = useCallback(async () => {
    try {
      const r = await venue("getVenueMenu", { params: { placeId } });
      adoptMenu(r.menu);
      setDraft(r.draft);
      setLoad({ kind: "ok" });
    } catch (e) {
      setLoad(isNotOpen(e) ? { kind: "closed" } : { kind: "error", text: errorText(e) });
    }
  }, [venue, placeId, adoptMenu]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void fetchMenu();
  }, [fetchMenu]);

  // A reading in progress: ask again every 2 seconds.
  useEffect(() => {
    if (draft?.status !== "reading") return;
    const id = draft.id;
    watching.current = id;
    let inFlight = false;
    const t = setInterval(async () => {
      if (inFlight) return;
      inFlight = true;
      try {
        const r = await venue("getMenuExtraction", { params: { placeId, draftId: id } });
        // A late answer for a reading that was cancelled or replaced is ignored.
        if (watching.current === id) setDraft(r.draft);
      } catch (e) {
        if (watching.current !== id) return;
        if (errorStatus(e) === 404) {
          watching.current = null;
          setDraft(null);
          setState({ kind: "error", text: "That reading has gone (cancelled here or in another tab). Start again." });
        } else setState({ kind: "error", text: errorText(e) });
      } finally {
        inFlight = false;
      }
    }, 2000);
    return () => clearInterval(t);
  }, [draft?.status, draft?.id, venue, placeId]);

  // Leaving with unsaved allergen work loses it: ask first (tabs, reload and closing the page).
  useUnsaved("menu", dirty);

  const reviewing = draft?.status === "ready";
  /** The reading's dishes, keeping what the venue already confirmed for a dish of the same name. */
  const applyReading = useCallback(() => {
    if (!draft) return;
    setDishes(mergeReading(dishes, draft.items));
    setDirty(true);
    setFilter("all");
  }, [draft, dishes]);

  const usedDraft = useRef<string | null>(null);
  useEffect(() => {
    if (reviewing && draft && usedDraft.current !== draft.id) {
      usedDraft.current = draft.id;
      applyReading();
    }
  }, [reviewing, draft, applyReading]);

  const problems = useMemo(() => checkDishes(dishes), [dishes]);
  const counts = menuCounts(dishes);
  const shown = dishes.filter((d) => (filter === "todo" ? !d.confirmed : filter === "done" ? d.confirmed : true));

  async function publish() {
    if (problems.length) return setState({ kind: "error", text: problems[0]!.text });
    setBusy(true);
    setState({ kind: "idle" });
    try {
      const r = await venue("publishVenueMenu", { params: { placeId }, body: { items: toPublish(dishes), ...(reviewing && draft ? { fromDraftId: draft.id } : {}) } });
      adoptMenu(r.menu);
      setDraft(null);
      setState({ kind: "saved", text: "Menu saved. It's live on your page now." });
      void reload();
    } catch (e) {
      setState({ kind: "error", text: errorText(e) });
    } finally {
      setBusy(false);
    }
  }

  async function discard() {
    if (!draft) return;
    setBusy(true);
    try {
      const applied = draft.status === "ready";
      await venue("discardMenuExtraction", { params: { placeId, draftId: draft.id } });
      watching.current = null;
      setDraft(null);
      // Discarding a reading that was laid over the dishes goes back to the saved menu; cancelling
      // one still being read keeps whatever was being edited meanwhile.
      if (applied) adoptMenu(menu);
    } catch (e) {
      setState({ kind: "error", text: errorText(e) });
    } finally {
      setBusy(false);
    }
  }

  const update = (key: string, f: (d: EditDish) => EditDish) => {
    setDishes((ds) => ds.map((d) => (d.key === key ? f(d) : d)));
    setDirty(true);
  };

  if (load.kind === "loading") return <Loading label="Loading your menu" />;
  if (load.kind === "closed") return <OpensSoon what="Menu upload and allergens" />;
  if (load.kind === "error") return <Notice tone="error">{load.text}</Notice>;

  return (
    <div className="v-stack v-menu">
      <Section title="Menu and allergens"
        aside={counts.total ? <Text variant="label" color="primary">{counts.confirmed} of {counts.total} confirmed</Text> : null}
        intro={draft?.status === "reading" || draft?.status === "ready" ? "Checking a new reading. Your page keeps the saved menu until you save." : menu ? `Last saved ${ago(menu.updatedAt)}${menu.confirmedAt ? `; all allergens confirmed ${dayText(menu.confirmedAt)}` : ""}.` : "No menu yet. Upload one and we'll read the dishes for you to check."}>
        {counts.allDone && !dirty ? <CredentialMark pill>Info verified: every dish checked</CredentialMark> : counts.total ? (
          <Notice tone="dusk" icon="seal-check">Confirm all {counts.total} dishes to earn the <b>Info verified</b> mark on your page.</Notice>
        ) : null}
        <Notice tone="warning">Only allergens you confirm show as facts. Anything not confirmed shows as &quot;not confirmed&quot;, never as safe.</Notice>
      </Section>

      {canEdit ? <Upload draft={draft} setDraft={setDraft} busy={busy} onDiscard={() => void discard()} /> : null}

      {reviewing ? (
        <Notice tone="dusk" icon="sparkle">
          We read {draft!.items.length} dishes{draft!.readFrom.kind === "link" ? " from your link" : ""}. Check names and prices (outlined ones we weren&apos;t sure of), then each dish&apos;s allergens.
          {dishes.some((d) => d.notInReading) ? ` ${dishes.filter((d) => d.notInReading).length} saved dishes weren't in this reading: they stay unless you remove them.` : ""} Nothing changes on your page until you save.
        </Notice>
      ) : null}

      {dishes.length ? (
        <>
          <div className="v-menu-tools">
            <SegmentedControl label="Show dishes" value={filter} onChange={(v) => setFilter(v as Filter)}
              options={[{ value: "all", label: `All ${counts.total}` }, { value: "todo", label: `To check ${counts.total - counts.confirmed}` }, { value: "done", label: `Checked ${counts.confirmed}` }]} />
          </div>
          <ul className="v-dishes" aria-label="Dishes">
            {shown.map((d) => <Dish key={d.key} d={d} canEdit={canEdit} update={update} remove={() => { setDishes((ds) => ds.filter((x) => x.key !== d.key)); setDirty(true); }} />)}
          </ul>
          {shown.length === 0 ? <Text variant="body" color="text-2" as="p">{filter === "todo" ? "Every dish is checked." : "None checked yet."}</Text> : null}
        </>
      ) : null}

      {canEdit ? (
        <>
          <Button variant="secondary" size="sm" icon="plus" onClick={() => {
            const key = `new-${Date.now()}`;
            setDishes((ds) => [...ds, { key, name: "", section: ds.at(-1)?.section ?? "", price: "", dietLabels: [], allergens: [], mayContain: [], lockedMayContain: [], confirmed: false, confidence: null, note: null }]);
            setDirty(true);
            setFilter("all");
          }}>Add a dish</Button>
          {dirty || reviewing ? (
            <div className="v-sticky">
              <div className="v-sticky-in">
                <Text variant="caption" color={problems.length || state.kind === "error" ? "error" : "text-2"} as="span" className="tn-grow" >{problems.length ? problems[0]!.text : state.kind === "error" ? state.text : `${counts.confirmed} of ${counts.total} checked. Unchecked dishes show "not confirmed".`}</Text>
                <Button loading={busy} disabled={problems.length > 0} onClick={() => void publish()}>Save menu</Button>
              </div>
            </div>
          ) : null}
        </>
      ) : null}
      <Status state={state} />
    </div>
  );
}

function Upload({ draft, setDraft, busy, onDiscard }: { draft: MenuDraft | null; setDraft: (d: MenuDraft) => void; busy: boolean; onDiscard: () => void }) {
  const { venue } = useVenueSession();
  const { placeId } = useVenueArea();
  const [link, setLink] = useState("");
  const [working, setWorking] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function start(body: { paths?: string[]; link?: string }) {
    setWorking(true);
    setError(null);
    try {
      const r = await venue("startMenuExtraction", { params: { placeId }, body });
      setDraft(r.draft);
      setLink("");
    } catch (e) {
      setError(errorText(e));
    } finally {
      setWorking(false);
    }
  }

  async function files(list: File[]) {
    const bad = list.map((f) => fileProblem(f, MENU_TYPES, 15)).find(Boolean);
    if (bad) return setError(bad);
    if (list.length > 6) return setError("Upload at most 6 pages.");
    setWorking(true);
    setError(null);
    try {
      const paths: string[] = [];
      for (const f of list) {
        const up = await venue("startVenueUpload", { params: { placeId }, body: { purpose: "menu", contentType: f.type, bytes: f.size } });
        paths.push(await putFile(up, f));
      }
      await start({ paths });
    } catch (e) {
      setError(errorText(e));
      setWorking(false);
    }
  }

  if (draft?.status === "reading") {
    return (
      <Section title="Reading your menu">
        <div className="v-waiting" role="status" aria-live="polite"><span className="tn-spinner tn-spinner-primary" aria-hidden /><Text variant="label">Reading the dishes and prices… usually under a minute.</Text></div>
        <Button variant="ghost" size="sm" disabled={busy} onClick={onDiscard}>Cancel</Button>
      </Section>
    );
  }
  if (draft?.status === "failed") {
    return (
      <Section title="We couldn't read that menu">
        <Notice tone="error">{draft.failure ?? "Try a clearer photo, a PDF, or add the dishes by hand."}</Notice>
        <Button variant="ghost" size="sm" disabled={busy} onClick={onDiscard}>Try again</Button>
      </Section>
    );
  }
  if (draft?.status === "ready") {
    return (
      <div className="v-row-between">
        <Badge tone="glow" icon="sparkle">Checking a new reading</Badge>
        <Button variant="ghost" size="sm" disabled={busy} onClick={onDiscard}>Discard this reading</Button>
      </div>
    );
  }
  return (
    <Section title="Add or replace your menu" intro="Photos (up to 6 pages) or a PDF, up to 15 MB each, or a link to the menu on your website. You check everything before it goes live.">
      <label className={`v-file${working ? " v-file-busy" : ""}`}>
        <input type="file" accept={MENU_TYPES.join(",")} multiple disabled={working} onChange={(e) => {
          const list = [...(e.target.files ?? [])];
          e.target.value = "";
          if (list.length) void files(list);
        }} />
        {working ? <span className="tn-spinner tn-spinner-primary" aria-hidden /> : <Icon name="plus" />}
        <span className="tn-t-label">{working ? "Uploading…" : "Upload photos or a PDF"}</span>
      </label>
      <form className="v-form v-find" onSubmit={(e) => { e.preventDefault(); if (!/^https:\/\//.test(link.trim())) return setError("Paste the full link, starting with https://"); void start({ link: link.trim() }); }}>
        <TextField label="Or paste a link to your menu" type="url" inputMode="url" placeholder="https://yourvenue.co.ke/menu" value={link} outline onChange={(e) => setLink(e.target.value)} />
        <Button type="submit" variant="secondary" disabled={working || !link.trim()}>Read it</Button>
      </form>
      {error ? <p className="tn-t-caption tn-c-error" role="alert">{error}</p> : null}
    </Section>
  );
}

function Dish({ d, canEdit, update, remove }: { d: EditDish; canEdit: boolean; update: (key: string, f: (d: EditDish) => EditDish) => void; remove: () => void }) {
  const unsure = d.confidence !== null && d.confidence < 0.8;
  const label = d.name || "New dish";
  return (
    <li className={`v-dish${d.confirmed ? " v-dish-done" : ""}${unsure ? " v-dish-unsure" : ""}`}>
      <fieldset className="v-fieldset" disabled={!canEdit} aria-label={label}>
        <div className="v-dish-head">
          <TextField label="Dish" value={d.name} outline maxLength={120} onChange={(e) => update(d.key, (x) => ({ ...x, name: e.target.value, confirmed: false }))} />
          <TextField label="KSh" inputMode="numeric" value={d.price} outline className="v-dish-price" onChange={(e) => update(d.key, (x) => ({ ...x, price: e.target.value }))} />
        </div>
        <TextField label="Section" value={d.section} outline placeholder="Mains" maxLength={60} className="v-dish-section" onChange={(e) => update(d.key, (x) => ({ ...x, section: e.target.value }))} />
        {d.notInReading ? <Notice tone="warning">Not in the new reading. Keep it if it&apos;s still on your menu, or remove it.</Notice> : null}
        {unsure ? <Text variant="caption" color="warning" as="p"><Icon name="warning" size={14} /> {d.note ?? "We weren't sure we read this one right. Check it."}</Text> : null}

        <div className="v-chipset">
          <Text variant="overline" color="muted" as="p" id={`c-${d.key}`}>Contains</Text>
          <div className="tn-chips" role="group" aria-labelledby={`c-${d.key}`}>
            {ALLERGENS.map((a) => (
              <Chip key={a.key} size="sm" selected={d.allergens.includes(a.key)} aria-pressed={d.allergens.includes(a.key)} onClick={() => update(d.key, (x) => toggleAllergen(x, a.key))}>{a.label}</Chip>
            ))}
          </div>
        </div>
        <div className="v-chipset">
          <Text variant="overline" color="muted" as="p" id={`m-${d.key}`}>May contain</Text>
          <div className="tn-chips" role="group" aria-labelledby={`m-${d.key}`}>
            {ALLERGENS.map((a) => {
              const locked = d.lockedMayContain.includes(a.key);
              const on = d.mayContain.includes(a.key) || locked;
              return (
                <Chip key={a.key} size="sm" variant={locked ? "soft" : "default"} selected={on} aria-pressed={on} aria-disabled={locked || undefined}
                  title={locked ? "Read from your menu. Only our team can remove it: ask on Help." : undefined}
                  onClick={() => update(d.key, (x) => toggleMayContain(x, a.key))}>
                  {a.label}{locked ? " (from menu)" : ""}
                </Chip>
              );
            })}
          </div>
          {d.lockedMayContain.length ? <Text variant="caption" color="muted" as="p">Read from your menu: {d.lockedMayContain.map(allergenLabel).join(", ").toLowerCase()}. If we read it wrong, ask us on Help (a dish&apos;s allergen info is wrong); only our team can remove it.</Text> : null}
        </div>
        <div className="v-chipset">
          <Text variant="overline" color="muted" as="p" id={`d-${d.key}`}>Diet</Text>
          <div className="tn-chips" role="group" aria-labelledby={`d-${d.key}`}>
            {DIETS.map((k) => (
              <Chip key={k.key} size="sm" selected={d.dietLabels.includes(k.key)} aria-pressed={d.dietLabels.includes(k.key)} onClick={() => update(d.key, (x) => toggleDiet(x, k.key))}>{k.label}</Chip>
            ))}
          </div>
        </div>
        <div className="v-dish-foot">
          <Check checked={d.confirmed} onChange={(v) => update(d.key, (x) => ({ ...x, confirmed: v }))}>
            Checked: I&apos;ve looked at every allergen for {label.toLowerCase() === "new dish" ? "this dish" : label}
          </Check>
          <Button variant="ghost" size="xs" onClick={remove} aria-label={`Remove ${label}`}>Remove</Button>
        </div>
      </fieldset>
    </li>
  );
}
