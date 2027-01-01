"use client";
// pb6 web: Privacy and consents (prototype v3 `privacy`, Journey 27). Contacts, location, health facts and Tilly, each with
// its real state. Off asks first, then records the withdrawal (the API deletes matches and food needs). On shows the
// consent words and records only a Yes; health facts go through the food-needs form, which opens with what is saved ticked, with its own tick for the yes.
// The rules live in src/consumer/me/consentFlow.ts (tested there).
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { Button, Chip, Notice, Text } from "@tonightly/ui-web";
import { IconTile, ListGroup, ListRow } from "@tonightly/ui-web/v2";
import { errorText, useSession } from "@/src/consumer/session/SessionProvider";
import { C_SEN, foodChanges, foodFacts, foodForm, toggle, type FoodChip } from "@/src/consumer/session/onboarding";
import { ASK, CONSENT_ROWS, OFF, OPENS_SOON, SURFACE, TILLY_SINCE, TILLY_UNANSWERED, TILLY_UNSAVED, latestConsents, onAnswer, tapConsent, withdrawalBody, type AskKind, type ConsentKind } from "@/src/consumer/me/consentFlow";
import { notSaved, type GaveUp } from "@/src/consumer/me/tillyAnswer";
import { stateWords } from "@/src/consumer/me/parts";
import type { Answers } from "./useAnswers";

type Panel = { mode: "off"; type: ConsentKind } | { mode: "ask"; type: AskKind } | { mode: "food" } | null;

/** The food form: the chips and what was ticked when it opened, or why there is no form yet. */
type Food = { status: "loading" | "failed" } | { status: "ready"; chips: FoodChip[]; before: string[] };

const TILE = { contacts: "users-three", location: "navigation-arrow", sensitive_profile: "fork-knife", ai_assistant: "sparkle" } as const;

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

/** Said in place of the switches when the answers could not be loaded: never a switch with a guessed answer. */
function AnswersFailed({ answers }: { answers: Answers }) {
  const { state } = useSession();
  const leaving = state.status === "signed-in" && !!state.me.deleteAt;
  return (
    <div className="c-stack" style={{ gap: "0.625rem" }}>
      <Notice tone="error">{leaving ? "We can't show your answers while your account waits to be deleted. If you keep it, tap Try again." : "We couldn't load your answers, so we can't show what is on or off."}</Notice>
      <div><Button variant="secondary" size="sm" onClick={answers.retry}>Try again</Button></div>
    </div>
  );
}

export function PrivacyConsents({ answers }: { answers: Answers }) {
  const { api } = useSession();
  const { status, rows, no, unsure, reload, record } = answers;
  const unsaved = no === "unsaved" || no === "since";
  const [panel, setPanel] = useState<Panel>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ tone: "success" | "error" | "dusk"; text: string; /** What was answered about Tilly, and nobody knew if it was saved. */ tilly?: boolean } | null>(null);
  const [food, setFood] = useState<Food>({ status: "loading" });
  const [needs, setNeeds] = useState<string[]>([]);
  // Only the newest opening of the food form may fill it.
  const opening = useRef(0);
  const [tick, setTick] = useState(false);

  const latest = latestConsents(rows);
  const isOn = (t: ConsentKind) => latest.get(t)?.granted === true && !(t === "ai_assistant" && no);
  // The answer is in the account after all, and the page found out by itself: the line that nobody knew goes.
  if (note?.tilly !== undefined && note.tilly === isOn("ai_assistant") && !unsaved) setNote(null);

  /** What is on now, then what it is for. Nothing is said about on or off until the answers are in. */
  const rowWords = (t: ConsentKind, line: string) => {
    if (status !== "ready") return OPENS_SOON[t] ?? line;
    // Tilly without an answer has a sentence of its own, which says more than "Not answered yet."
    // Neither is said while nobody knows if a yes from here was saved. A no that holds here counts, whatever the account says.
    if (t === "ai_assistant") {
      if (unsaved) return `${line} ${TILLY_UNSAVED}${no === "since" ? ` ${TILLY_SINCE}` : ""}`;
      if (no) return `${stateWords(false)} ${line}`;
      if (!latest.has(t)) return unsure ? line : `${line} ${TILLY_UNANSWERED}`;
    }
    // A part that is not open yet is not on: a yes to it is said as what it is, an answer.
    if (OPENS_SOON[t]) return `${isOn(t) ? "You said yes." : stateWords(latest.get(t)?.granted)} ${OPENS_SOON[t]}`;
    return `${stateWords(latest.get(t)?.granted)} ${line}`;
  };

  const tap = (t: ConsentKind) => {
    setNote(null);
    const a = tapConsent(t, isOn(t));
    if (a === "confirm-off") setPanel({ mode: "off", type: t });
    else if (a === "food") openFood();
    else if (!OPENS_SOON[t]) setPanel({ mode: "ask", type: t as AskKind });
  };

  /** Runs one change; whatever happens, reloads the real state so a retry never records twice. */
  const run = async (t: ConsentKind, fn: () => Promise<string | null>, granted = false) => {
    if (busy) return;
    setBusy(true);
    try {
      const done = await fn();
      setPanel(null);
      if (done) setNote({ tone: "success", text: done });
    } catch (e) {
      setPanel(null);
      const said = { tone: "error" as const, ...(t === "ai_assistant" ? { text: notSaved(e, errorText), tilly: granted } : { text: errorText(e) }) };
      setNote(said);
      // The reply comes after all: the switch shows the answer by then, and the line is not so any more.
      const end = (next: typeof said | null) => setNote((n) => n === said ? next : n);
      void (e as GaveUp).later?.then(() => end(null), (e: unknown) => end({ ...said, text: notSaved(e, errorText) }));
    } finally {
      await reload();
      setBusy(false);
    }
  };

  const turnOff = (t: ConsentKind) => run(t, async () => {
    await record(withdrawalBody(t, latest));
    return OFF[t].done;
  });
  const answer = (t: AskKind, yes: boolean) => {
    const body = onAnswer(t, yes);
    if (!body) {
      setPanel(null);
      setNote({ tone: "dusk", text: ASK[t].ifNo });
      return;
    }
    void run(t, async () => {
      await record(body);
      return yes ? null : ASK[t].ifNo;
    }, yes);
  };
  /**
   * Health facts on, or food needs edited: the yes is recorded first (only if not already on), then the needs.
   * If the needs fail to save, the panel stays open with the error, and Save tries again without a second yes.
   * The server replaces the lists it is sent, so what is saved is read again and only this person's changes are applied.
   */
  const saveFood = async () => {
    if (busy || food.status !== "ready") return;
    setBusy(true);
    try {
      if (!isOn("sensitive_profile")) {
        await record({ type: C_SEN.type, granted: true, wordingVersion: C_SEN.version, surface: SURFACE });
      }
      let changed = false;
      if (foodChanges(null, food.chips, food.before, needs)) {
        const { sensitive } = await api.call("getMySensitive");
        const body = foodChanges(sensitive, food.chips, food.before, needs);
        if (body) await api.call("putMySensitive", { body: { ...body, was: foodFacts(sensitive) } });
        changed = true;
      }
      setPanel(null);
      setNote(changed ? { tone: "success", text: "Saved, with your yes." }
        : healthOn ? { tone: "dusk", text: "Nothing changed. Your food needs are as they were." }
          : { tone: "success", text: "Health facts are on. You haven't added a food need yet." });
    } catch (e) {
      setNote({ tone: "error", text: errorText(e) });
    } finally {
      await reload();
      setBusy(false);
    }
  };
  const healthOn = isOn("sensitive_profile");
  const loadFood = () => {
    const mine = ++opening.current;
    setFood({ status: "loading" });
    api.call("getMySensitive").then(
      (r) => {
        if (mine !== opening.current) return;
        const { chips, on } = foodForm(r.sensitive);
        setFood({ status: "ready", chips, before: on });
        setNeeds(on);
      },
      () => { if (mine === opening.current) setFood({ status: "failed" }); },
    );
  };
  const openFood = () => { setNote(null); setTick(false); setPanel({ mode: "food" }); loadFood(); };

  return (
    <section id="consents" className="c-stack" aria-label="Privacy and consents" data-testid="privacy-consents">
      {status === "failed" ? (
        <>
          <AnswersFailed answers={answers} />
          {unsaved ? <Notice>{`Tilly, the AI helper: ${TILLY_UNSAVED}`}</Notice> : null}
        </>
      ) : (
        <ListGroup header="Privacy and consents" footer="Turn any of these off in one tap. Saying no never stops the rest of Plansy working." lead>
          {CONSENT_ROWS.map((r) => (
            <ListRow key={r.type} title={r.title} subtitle={rowWords(r.type, r.line)} lead={<IconTile icon={TILE[r.type]} />}
              toggle={status === "ready" ? { checked: isOn(r.type), onChange: () => tap(r.type), disabled: busy || (!!OPENS_SOON[r.type] && !isOn(r.type)) } : undefined} />
          ))}
          {status === "ready" && healthOn ? <ListRow title="Food needs" subtitle="Add or change what you saved" accessory="chevron" onClick={openFood} /> : null}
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
          {food.status === "ready" ? (
            <div className="c-wrap-row" role="group" aria-label="Food needs" style={{ gap: "0.5rem" }}>
              {food.chips.map((n) => <Chip key={n.key} selected={needs.includes(n.key)} onClick={() => setNeeds(toggle(needs, n.key))}>{n.label}</Chip>)}
            </div>
          ) : food.status === "loading" ? <div role="status"><Text variant="body" color="muted" as="p">Loading what you saved…</Text></div> : (
            <>
              <Notice tone="error">We couldn't load what you saved, so you can't change it yet. Nothing is lost.</Notice>
              <div><Button variant="secondary" size="sm" type="button" onClick={loadFood}>Try again</Button></div>
            </>
          )}
          {/* The separate C-SEN tick, only while health facts are off: once agreed, editing needs no second yes. */}
          {!healthOn ? (
            <label className="c-wrap-row" style={{ gap: "0.5rem", minHeight: 44, alignItems: "center" }}>
              <input type="checkbox" checked={tick} onChange={(e) => setTick(e.target.checked)} /> {C_SEN.checkbox}
            </label>
          ) : null}
          <div className="c-wrap-row" style={{ gap: "0.5rem" }}>
            <Button type="submit" size="sm" disabled={food.status !== "ready" || (!healthOn && !tick)} loading={busy}>{C_SEN.yes}</Button>
            <Button variant="ghost" size="sm" type="button" disabled={busy} onClick={() => { setPanel(null); if (!healthOn) setNote({ tone: "dusk", text: C_SEN.ifNo }); }}>{healthOn ? "Cancel" : C_SEN.no}</Button>
          </div>
        </Panel>
      ) : null}
    </section>
  );
}
