"use client";
// pb6 web: Privacy and consents (prototype v3 `privacy`, Journey 27). Contacts, location and health facts, each with
// its real state. Off asks first, then records the withdrawal (the API deletes matches and food needs). On shows the
// consent words and records only a Yes; health facts go through the food-needs form, nothing ticked, with its own tick.
// The rules live in src/consumer/me/consentFlow.ts (tested there).
import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from "react";
import { Button, Chip, Notice, Text } from "@tonightly/ui-web";
import { IconTile, ListGroup, ListRow } from "@tonightly/ui-web/v2";
import { errorText, useSession } from "@/src/consumer/session/SessionProvider";
import { C_SEN, FOOD_NEEDS, sensitiveFromNeeds, toggle } from "@/src/consumer/session/onboarding";
import { ASK, CONSENT_ROWS, OFF, SURFACE, latestConsents, onAnswer, tapConsent, withdrawalBody, type ConsentKind, type ConsentRow } from "@/src/consumer/me/consentFlow";

type Panel = { mode: "off"; type: ConsentKind } | { mode: "ask"; type: "contacts" | "location" } | { mode: "food" } | null;

const TILE = { contacts: "users-three", location: "navigation-arrow", sensitive_profile: "fork-knife" } as const;

/**
 * One panel (turn off, turn on, food needs): announced as a dialog, focus moves to its title when it opens, Escape
 * closes it, and focus goes back to what was focused before (the switch).
 */
function Panel({ title, testId, onClose, children, form }: { title: string; testId: string; onClose: () => void; children: ReactNode; form?: () => void }) {
  const id = useId();
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    heading.current?.focus();
    return () => { before?.focus?.(); };
  }, []);
  const props = {
    role: "dialog", "aria-labelledby": id, className: "c-soft c-stack", style: { padding: "1rem" }, "data-testid": testId,
    onKeyDown: (e: React.KeyboardEvent) => { if (e.key === "Escape") onClose(); },
  } as const;
  const body = (
    <>
      <h2 id={id} ref={heading} tabIndex={-1} className="tn-t-title-3" style={{ margin: 0 }}>{title}</h2>
      {children}
    </>
  );
  return form ? <form {...props} onSubmit={(e) => { e.preventDefault(); form(); }}>{body}</form> : <div {...props}>{body}</div>;
}

export function PrivacyConsents() {
  const { api } = useSession();
  const [rows, setRows] = useState<ConsentRow[] | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [panel, setPanel] = useState<Panel>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ tone: "success" | "error" | "dusk"; text: string } | null>(null);
  const [needs, setNeeds] = useState<string[]>([]);
  const [tick, setTick] = useState(false);

  const reload = useCallback(async () => {
    try {
      setRows((await api.call("listConsents")).consents);
      setLoadError(false);
    } catch {
      setLoadError(true);
    }
  }, [api]);
  useEffect(() => {
    let gone = false;
    api.call("listConsents").then((r) => !gone && setRows(r.consents), () => !gone && setLoadError(true));
    return () => { gone = true; };
  }, [api]);

  const latest = latestConsents(rows ?? []);
  const isOn = (t: ConsentKind) => latest.get(t)?.granted === true;

  const tap = (t: ConsentKind) => {
    setNote(null);
    const a = tapConsent(t, isOn(t));
    if (a === "confirm-off") setPanel({ mode: "off", type: t });
    else if (a === "food") openFood();
    else setPanel({ mode: "ask", type: t as "contacts" | "location" });
  };

  /** Runs one change; whatever happens, reloads the real state so a retry never records twice. */
  const run = async (fn: () => Promise<string | null>) => {
    if (busy) return;
    setBusy(true);
    try {
      const done = await fn();
      setPanel(null);
      if (done) setNote({ tone: "success", text: done });
    } catch (e) {
      setPanel(null);
      setNote({ tone: "error", text: errorText(e) });
    } finally {
      await reload();
      setBusy(false);
    }
  };

  const turnOff = (t: ConsentKind) => run(async () => {
    await api.call("recordConsent", { body: withdrawalBody(t, latest) });
    return OFF[t].done;
  });
  const answer = (t: "contacts" | "location", yes: boolean) => {
    const body = onAnswer(t, yes);
    if (!body) {
      setPanel(null);
      setNote({ tone: "dusk", text: ASK[t].ifNo });
      return;
    }
    void run(async () => {
      await api.call("recordConsent", { body });
      return null;
    });
  };
  /**
   * Health facts on, or food needs edited: the yes is recorded first (only if not already on), then the needs.
   * If the needs fail to save, the panel stays open with the error, and Save tries again without a second yes.
   */
  const saveFood = async () => {
    if (busy) return;
    setBusy(true);
    try {
      if (!isOn("sensitive_profile")) {
        await api.call("recordConsent", { body: { type: C_SEN.type, granted: true, wordingVersion: C_SEN.version, surface: SURFACE } });
      }
      if (needs.length) await api.call("putMySensitive", { body: sensitiveFromNeeds(needs) });
      setPanel(null);
      setNote({ tone: "success", text: "Saved, with your yes." });
    } catch (e) {
      setNote({ tone: "error", text: errorText(e) });
    } finally {
      await reload();
      setBusy(false);
    }
  };
  const healthOn = isOn("sensitive_profile");
  const openFood = () => { setNote(null); setNeeds([]); setTick(false); setPanel({ mode: "food" }); };

  return (
    <section id="consents" className="c-stack" aria-label="Privacy and consents" data-testid="privacy-consents">
      {loadError && !rows ? <Notice tone="error">We couldn't load your consents. Reload the page to try again.</Notice> : (
        <ListGroup header="Privacy and consents" footer="Turn any of these off in one tap. Saying no never stops the rest of Plansy working." lead>
          {CONSENT_ROWS.map((r) => (
            <ListRow key={r.type} title={r.title} subtitle={r.line} lead={<IconTile icon={TILE[r.type]} />}
              toggle={{ checked: isOn(r.type), onChange: () => tap(r.type), disabled: busy || !rows }} />
          ))}
          {healthOn ? <ListRow title="Food needs" subtitle="Add or change what you saved" accessory="chevron" onClick={openFood} /> : null}
        </ListGroup>
      )}
      {note ? <Notice tone={note.tone}>{note.text}</Notice> : null}

      {panel?.mode === "off" ? (
        <Panel title={OFF[panel.type].title} testId={`turn-off-${panel.type}`} onClose={() => setPanel(null)}>
          <Text variant="body" color="text-2" as="p">{OFF[panel.type].body}</Text>
          <div className="c-wrap-row" style={{ gap: "0.5rem" }}>
            <Button variant="danger" size="sm" loading={busy} onClick={() => void turnOff(panel.type)}>{OFF[panel.type].button}</Button>
            <Button variant="ghost" size="sm" disabled={busy} onClick={() => setPanel(null)}>Keep it on</Button>
          </div>
        </Panel>
      ) : null}

      {panel?.mode === "ask" ? (
        <Panel title={ASK[panel.type].title} testId={`ask-${panel.type}`} onClose={() => setPanel(null)}>
          <Text variant="body" color="text-2" as="p">{ASK[panel.type].body}</Text>
          <div className="c-wrap-row" style={{ gap: "0.5rem" }}>
            <Button variant="secondary" size="sm" loading={busy} onClick={() => answer(panel.type, true)}>{ASK[panel.type].yes}</Button>
            <Button variant="secondary" size="sm" disabled={busy} onClick={() => answer(panel.type, false)}>{ASK[panel.type].no}</Button>
          </div>
        </Panel>
      ) : null}

      {panel?.mode === "food" ? (
        <Panel title={C_SEN.title} testId="health-on" onClose={() => setPanel(null)} form={() => { if (healthOn || tick) void saveFood(); }}>
          <Text variant="body" color="text-2" as="p">{C_SEN.body}</Text>
          <div className="c-wrap-row" role="group" aria-label="Food needs" style={{ gap: "0.5rem" }}>
            {FOOD_NEEDS.map((n) => <Chip key={n.key} selected={needs.includes(n.key)} onClick={() => setNeeds(toggle(needs, n.key))}>{n.label}</Chip>)}
          </div>
          {/* The separate C-SEN tick, only while health facts are off: once agreed, editing needs no second yes. */}
          {!healthOn ? (
            <label className="c-wrap-row" style={{ gap: "0.5rem", minHeight: 44, alignItems: "center" }}>
              <input type="checkbox" checked={tick} onChange={(e) => setTick(e.target.checked)} /> {C_SEN.checkbox}
            </label>
          ) : null}
          <div className="c-wrap-row" style={{ gap: "0.5rem" }}>
            <Button type="submit" size="sm" disabled={!healthOn && !tick} loading={busy}>{C_SEN.yes}</Button>
            <Button variant="ghost" size="sm" type="button" disabled={busy} onClick={() => { setPanel(null); if (!healthOn) setNote({ tone: "dusk", text: C_SEN.ifNo }); }}>{healthOn ? "Cancel" : C_SEN.no}</Button>
          </div>
        </Panel>
      ) : null}
    </section>
  );
}
