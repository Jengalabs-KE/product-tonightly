"use client";
// pb6 web: Privacy and consents (prototype v3 `privacy`, Journey 27). Contacts, location and health facts, each with
// its real state. Off asks first, then records the withdrawal (the API deletes matches and food needs). On shows the
// consent words and records only a Yes; health facts go through the food-needs form, nothing ticked, with its own tick.
// The rules live in src/consumer/me/consentFlow.ts (tested there).
import { useCallback, useEffect, useState } from "react";
import { Button, Chip, Notice, Text } from "@tonightly/ui-web";
import { IconTile, ListGroup, ListRow } from "@tonightly/ui-web/v2";
import { errorText, useSession } from "@/src/consumer/session/SessionProvider";
import { C_SEN, FOOD_NEEDS, sensitiveFromNeeds, toggle } from "@/src/consumer/session/onboarding";
import { ASK, CONSENT_ROWS, OFF, SURFACE, latestConsents, onAnswer, tapConsent, withdrawalBody, type ConsentKind, type ConsentRow } from "@/src/consumer/me/consentFlow";

type Panel = { mode: "off"; type: ConsentKind } | { mode: "ask"; type: "contacts" | "location" } | { mode: "food" } | null;

const TILE = { contacts: "users-three", location: "navigation-arrow", sensitive_profile: "fork-knife" } as const;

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
    else if (a === "food") { setNeeds([]); setTick(false); setPanel({ mode: "food" }); }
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
  const saveFood = () => run(async () => {
    await api.call("recordConsent", { body: { type: C_SEN.type, granted: true, wordingVersion: C_SEN.version, surface: SURFACE } });
    if (needs.length) await api.call("putMySensitive", { body: sensitiveFromNeeds(needs) });
    return "Saved, with your yes.";
  });

  return (
    <section id="consents" className="c-stack" aria-label="Privacy and consents" data-testid="privacy-consents">
      {loadError && !rows ? <Notice tone="error">We couldn't load your consents. Reload the page to try again.</Notice> : (
        <ListGroup header="Privacy and consents" footer="Turn any of these off in one tap. Saying no never stops the rest of Plansy working." lead>
          {CONSENT_ROWS.map((r) => (
            <ListRow key={r.type} title={r.title} subtitle={r.line} lead={<IconTile icon={TILE[r.type]} />}
              toggle={{ checked: isOn(r.type), onChange: () => tap(r.type), disabled: busy || !rows }} />
          ))}
        </ListGroup>
      )}
      {note ? <Notice tone={note.tone}>{note.text}</Notice> : null}

      {panel?.mode === "off" ? (
        <div role="dialog" aria-label={OFF[panel.type].title} className="c-soft c-stack" style={{ padding: "1rem" }} data-testid={`turn-off-${panel.type}`}>
          <Text variant="title-3" as="h2">{OFF[panel.type].title}</Text>
          <Text variant="body" color="text-2" as="p">{OFF[panel.type].body}</Text>
          <div className="c-wrap-row" style={{ gap: "0.5rem" }}>
            <Button variant="danger" size="sm" loading={busy} onClick={() => void turnOff(panel.type)}>{OFF[panel.type].button}</Button>
            <Button variant="ghost" size="sm" disabled={busy} onClick={() => setPanel(null)}>Keep it on</Button>
          </div>
        </div>
      ) : null}

      {panel?.mode === "ask" ? (
        <div role="dialog" aria-label={ASK[panel.type].title} className="c-soft c-stack" style={{ padding: "1rem" }} data-testid={`ask-${panel.type}`}>
          <Text variant="title-3" as="h2">{ASK[panel.type].title}</Text>
          <Text variant="body" color="text-2" as="p">{ASK[panel.type].body}</Text>
          <div className="c-wrap-row" style={{ gap: "0.5rem" }}>
            <Button variant="secondary" size="sm" loading={busy} onClick={() => answer(panel.type, true)}>{ASK[panel.type].yes}</Button>
            <Button variant="secondary" size="sm" disabled={busy} onClick={() => answer(panel.type, false)}>{ASK[panel.type].no}</Button>
          </div>
        </div>
      ) : null}

      {panel?.mode === "food" ? (
        <form role="dialog" aria-label={C_SEN.title} className="c-soft c-stack" style={{ padding: "1rem" }} data-testid="health-on"
          onSubmit={(e) => { e.preventDefault(); if (tick) void saveFood(); }}>
          <Text variant="title-3" as="h2">{C_SEN.title}</Text>
          <Text variant="body" color="text-2" as="p">{C_SEN.body}</Text>
          <div className="c-wrap-row" role="group" aria-label="Food needs" style={{ gap: "0.5rem" }}>
            {FOOD_NEEDS.map((n) => <Chip key={n.key} selected={needs.includes(n.key)} onClick={() => setNeeds(toggle(needs, n.key))}>{n.label}</Chip>)}
          </div>
          <label className="c-wrap-row" style={{ gap: "0.5rem", minHeight: 44, alignItems: "center" }}>
            <input type="checkbox" checked={tick} onChange={(e) => setTick(e.target.checked)} /> {C_SEN.checkbox}
          </label>
          <div className="c-wrap-row" style={{ gap: "0.5rem" }}>
            <Button type="submit" size="sm" disabled={!tick} loading={busy}>{C_SEN.yes}</Button>
            <Button variant="ghost" size="sm" type="button" disabled={busy} onClick={() => { setPanel(null); setNote({ tone: "dusk", text: C_SEN.ifNo }); }}>{C_SEN.no}</Button>
          </div>
        </form>
      ) : null}
    </section>
  );
}
