"use client";
// Create account and sign in, built to prototype v3 (DECISIONS #48): phone number, the six-digit
// code, then for a new account a first name, the taste pick and three quick taps, then a stop that
// names what moved from this browser (saves, and plans kept without an account). /sign-in?mode=create is Create account (with the terms box);
// /sign-in is Sign in. An account the API has no terms answer for is asked once, right after the code.
// Google and Apple sign-in appear once the founder's credentials exist
// (plan/00 accounts #15). Consents at first use (DECISIONS #31): C-PER on the taste pick, C-SEN
// before any food need is saved, both with the exact docs/legal/07 words.
import { useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Button, Chip, ChipRow, Notice, PageSkeleton, Text, TextField } from "@tonightly/ui-web";
import { ApiCallError, formatPhone, inviteCodeComplete, normalisePhone, tidyInviteCode, type Client } from "@tonightly/contracts";
import { moveBrowserPlans } from "../kept/browserPlans";
import { keptPlanPassed, keptPlanTitle } from "../kept/lightKept";
import { useKeptPlans } from "../kept/useKept";
import { occasionLabel } from "../plan/words";
import { browserStore, moveBrowserSaves, useBrowserSaves } from "./browserKept";
import { AREAS, BUDGET_BANDS, C_PER, C_SEN, FOOD_NEEDS, MAX_AREAS, TASTES, TERMS_VERSION, afterCode, codeHelp, foodForm, foodSave, toggle, type FoodChip, type Step } from "./onboarding";
import { deviceId, errorText, useSession } from "./SessionProvider";
import { agreeToTerms, termsWait } from "./terms";
import { checkTerms } from "./termsCheck";
import { hasTerms, mustAskTerms, noteSignIn } from "./termsNote";
import "./sign-in.css";

/**
 * Only same-site paths: never send someone to another site after sign-in. Browsers drop tabs and
 * new lines inside URLs ("/\t/evil.example" is "//evil.example"), so anything but plain printable
 * text is refused, and the result is parsed and checked to stay on this origin.
 */
export function safeNext(raw: string | null): string {
  if (!raw || raw.length > 500 || !raw.startsWith("/") || raw.includes("\\")) return "/";
  for (let i = 0; i < raw.length; i++) {
    const c = raw.charCodeAt(i);
    if (c < 0x20 || c === 0x7f) return "/";
  }
  let u: URL;
  try {
    u = new URL(raw, "https://tonightly.invalid");
  } catch {
    return "/";
  }
  if (u.origin !== "https://tonightly.invalid" || u.pathname.startsWith("/sign-in") || u.pathname.startsWith("//")) return "/";
  return u.pathname + u.search + u.hash;
}

/** "Your 1 plan and 2 saves in this browser move to your account." */
export function moveLine(plans: number, saves: number): string {
  const count = (n: number, one: string) => (n > 0 ? `${n} ${one}${n === 1 ? "" : "s"}` : null);
  const what = [count(plans, "plan"), count(saves, "save")].filter(Boolean).join(" and ");
  return `Your ${what} in this browser move${plans + saves === 1 ? "s" : ""} to your account.`;
}

/**
 * After sign-in: what was kept in this browser goes into the account, plans first. Returns what moved, by name.
 * Anything that could not move stays in the browser, and Plans offers to add it again. `still`: see moveBrowserSaves.
 */
export async function moveEverything(api: Parameters<typeof moveBrowserSaves>[0], store = browserStore(), still: () => boolean = () => true): Promise<string[]> {
  const plans = await moveBrowserPlans(api, store).then((r) => r.moved, () => []);
  const saves = await moveBrowserSaves(api, store, still).catch(() => []);
  return [...plans.map((m) => `Plan: ${keptPlanTitle(m.plan, occasionLabel(m.plan.occasion))}`), ...saves];
}

/**
 * The session's client, for one account only (the phone's `accountClient`): work with several calls keeps it from start
 * to end. Once someone else is signed in, or nobody, nothing more is sent, and an answer that comes back late counts as a
 * failure, so nothing after it runs for the next person.
 */
export function accountClient(api: Pick<Client, "call">, accountId: () => string | null, userId: string | null): Client {
  const check = () => {
    if (accountId() !== userId) throw new ApiCallError(401, "unauthorised", "You signed out before this was saved.");
  };
  return {
    async call(name, req) {
      check();
      const res = await api.call(name, req);
      check();
      return res;
    },
  };
}

/** The shape of a number is looked at here first, by the rule the API has (packages/contracts/src/phone.ts). */
export const WRONG_NUMBER = "That number doesn't look right. Check it and try again.";
const CODE_SECONDS = 300;
const SURFACE = "web.onboarding";

/** The answers the API has no place for yet (usual spend, start areas), kept in this browser until the sign-in ends:
 * SessionProvider.tsx removes them by this name. */
export const LOCAL_ANSWERS_KEY = "tonightly.web.answers";

/**
 * The form starts afresh whenever the account it was filled in for is gone (ended by the API, signed out here or in
 * another tab, or now someone else's): the next person must not see, or send as theirs, anything the last one typed
 * or picked. A new answer kept in the form needs nothing more for this.
 */
export function SignIn() {
  const { state } = useSession();
  const id = state.status === "signed-in" ? state.me.id : null;
  const [form, setForm] = useState({ id, round: 0 });
  if (form.id !== id) setForm({ id, round: form.id ? form.round + 1 : form.round });
  return <SignInForm key={form.round} />;
}

function SignInForm() {
  const { state, api, accountId, signedIn, setMe, signOut } = useSession();
  /** Whose answers this form saves. */
  const userId = state.status === "signed-in" ? state.me.id : null;
  const mine = accountClient(api, accountId, userId);
  const router = useRouter();
  const params = useSearchParams();
  const next = safeNext(params.get("next"));
  const create = params.get("mode") === "create";
  const [step, setStep] = useState<Step>("phone");
  const [phone, setPhone] = useState("");
  const [terms, setTerms] = useState(false);
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [tastes, setTastes] = useState<string[]>([]);
  const [budget, setBudget] = useState<string | null>(null);
  const [areas, setAreas] = useState<string[]>([]);
  const [personal, setPersonal] = useState<boolean | null>(null);
  const [needs, setNeeds] = useState<string[]>([]);
  /** What the account holds, read before the food step can be answered: a save replaces the lists there. */
  const [food, setFood] = useState<{ status: "loading" | "ready" | "failed"; chips: readonly FoodChip[] }>({ status: "loading", chips: [] });
  /** The food needs the person tapped. Only these change on the account. */
  const [tapped, setTapped] = useState<string[]>([]);
  const [pendingNeed, setPendingNeed] = useState<string | null>(null);
  const [foodYes, setFoodYes] = useState<boolean | null>(null);
  const [foodTick, setFoodTick] = useState(false);
  /** Sent, and still on this step: no answer came, so the account may hold it. Skip would leave it there unseen. */
  const [foodTried, setFoodTried] = useState(false);
  const [tasteTried, setTasteTried] = useState(false);
  const [moved, setMoved] = useState<string[]>([]);
  const [isNew, setIsNew] = useState(false);
  /** Signed in but left at the name step (a reload, a restart): whether the terms were accepted then. */
  const [resumed, setResumed] = useState<{ accepted: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [codeWrong, setCodeWrong] = useState(false);
  /** The test group (pt1): nothing was texted; the person types their own invite code. */
  const [invite, setInvite] = useState(false);
  const [resendAt, setResendAt] = useState(0);
  const [now, setNow] = useState(() => Date.now());
  const kept = useBrowserSaves().length;
  const allKeptPlans = useKeptPlans();
  // A plan whose time has passed stays here, so it is not promised a move.
  const keptPlans = allKeptPlans.filter((p) => !keptPlanPassed(p, new Date(now))).length;
  // Signing out clears the lot, passed plans too.
  const holds = kept + allKeptPlans.length > 0;
  const [asking, setAsking] = useState(false);

  // A signed-in account with no name goes back to the name step; anyone else signed in goes on.
  const unnamed = state.status === "signed-in" && !state.me.firstName && !state.me.deleteAt;
  // Signed in already when the page opened: the API is asked first whether it has a record of the terms (termsCheck.ts).
  const [checked, setChecked] = useState<string | null>(null);
  const checking = step === "phone" && state.status === "signed-in" && !state.me.deleteAt && checked !== userId && !hasTerms(state.me.id);
  useEffect(() => {
    if (!checking || !userId) return;
    let live = true;
    void checkTerms(api, userId, () => accountId() === userId).then(() => live && setChecked(userId));
    return () => {
      live = false;
    };
  }, [checking, userId, api, accountId]);
  if (unnamed && step === "phone" && !checking) {
    setResumed({ accepted: hasTerms(state.me.id) });
    setIsNew(true);
    setStep("name");
  }
  // No answer at the API: left at that step before, or just kept after waiting to be deleted (DataRights.tsx).
  if (step === "phone" && userId && !checking && !unnamed && state.me?.deleteAt == null && mustAskTerms(userId)) setStep("terms");
  useEffect(() => {
    if (state.status === "signed-in" && !unnamed && !checking && step === "phone") router.replace(next);
  }, [state.status, unnamed, checking, step, next, router]);
  const agreed = terms || (resumed?.accepted ?? false);
  // Create account ticked the box before the code; Sign in, or a resumed step with no record, asks here.
  const askTerms = resumed ? !resumed.accepted : !create;
  useEffect(() => {
    if (step !== "code") return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [step]);

  // One at a time, also before the buttons turn off: a second answer is never sent while the first is on its way.
  const running = useRef(false);
  const run = async (f: () => Promise<void>) => {
    if (running.current) return;
    running.current = true;
    setBusy(true);
    setError(null);
    try {
      await f();
    } catch (e) {
      setError(errorText(e));
    } finally {
      running.current = false;
      setBusy(false);
    }
  };

  // An error stands under its field, and the focus goes there: a screen reader then reads both.
  const page = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (error !== null) page.current?.querySelector<HTMLInputElement>("input[aria-invalid]")?.focus();
  }, [error]);

  /** The number as the API will read it, or null when it can not be one. */
  const read = normalisePhone(phone);
  const sendCode = () => run(async () => {
    setCodeWrong(false); // what comes now is about the new code
    if (!read) return setError(WRONG_NUMBER);
    const r = await api.call("otpStart", { body: { phone: phone.trim(), deviceId: deviceId() } });
    setResendAt(Date.now() + r.resendAfterSeconds * 1000);
    setInvite(r.codeKind === "invite");
    setStep("code");
  });

  /** A new code is not the one that was wrong. */
  const typeCode = (c: string) => {
    setCode(c);
    setCodeWrong(false);
    setError(null);
  };

  const verify = async () => {
    setBusy(true);
    setError(null);
    try {
      const s = await api.call("otpVerify", { body: { phone: phone.trim(), code: code.trim(), deviceId: deviceId(), platform: "web" } });
      noteSignIn(s); // first, so another tab that sees the sign-in sees this too
      signedIn(s);
      const theirs = accountClient(api, accountId, s.user.id);
      if (terms) agreeToTerms(s.user.deleteAt ? null : theirs, s.user.id, TERMS_VERSION);
      // A new account from Sign in has not accepted the terms yet, so nothing moves into it here.
      const held = !s.user.firstName && !terms;
      const still = () => accountId() === s.user.id;
      const names = s.user.deleteAt || held ? [] : await moveEverything(theirs, browserStore(), still);
      // They left while this was on its way: the page is the next person's now.
      if (!still()) return;
      setMoved(names);
      const to = afterCode(s.user, names.length);
      // Back while the account waits to be deleted: only the privacy page works, so go there to keep it.
      // No record at the API: asked once the account is kept, never before.
      if (to === "privacy") router.replace("/me/privacy#rights");
      else if (to === "name") {
        // Left at this step before, with a record at the API from another device: not asked again. Only when the API says
        // so: an older one says nothing, and then this step asks.
        if (!terms && hasTerms(s.user.id)) setResumed({ accepted: true });
        setIsNew(true);
        setStep("name");
      }
      // An account from before, with no answer at the API. One still on its way from this browser is not asked again.
      else if (s.askTerms && !terms && !termsWait(s.user.id)) setStep("terms");
      else if (to === "done") setStep("done");
      else router.replace(next);
    } catch (e) {
      // Only the server can say that of a code: with no answer about it, nobody looked at it.
      setCodeWrong(e instanceof ApiCallError && e.code.startsWith("code_"));
      // For a wrong code the page's own words say what the API's would, so only one of them shows.
      setError(!invite && e instanceof ApiCallError && e.code === "code_wrong" ? "" : errorText(e));
    } finally {
      setBusy(false);
    }
  };

  // Out of the name step without finishing it: signing out starts the form afresh (SignIn above).
  const anotherNumber = () => run(signOut);

  const saveName = () => run(async () => {
    if (!agreed) return;
    const me = await mine.call("updateMe", { body: { firstName: name.trim() } });
    setMe(me);
    if (terms && me.id) agreeToTerms(mine, me.id, TERMS_VERSION);
    // Whatever waited for the terms, or for the name, moves now. A second run must not empty the list.
    if (agreed) {
      const names = await moveEverything(mine, browserStore(), () => accountId() === userId);
      if (names.length > 0) setMoved(names);
    }
    setStep("taste");
  });

  /** The one ask of an account from before. */
  const saveTerms = () => {
    if (!terms || !userId) return;
    agreeToTerms(mine, userId, TERMS_VERSION);
    if (moved.length > 0) setStep("done");
    else router.replace(next);
  };

  const loadFood = async () => {
    setFood({ status: "loading", chips: [] });
    try {
      const { chips, on } = foodForm((await mine.call("getMySensitive")).sensitive ?? null);
      setFood({ status: "ready", chips });
      setNeeds(on);
      // Something is saved, so the yes was given before.
      if (on.length > 0) setFoodYes(true);
    } catch {
      setFood({ status: "failed", chips: [] });
    }
  };

  const saveTaste = () => run(async () => {
    keep(LOCAL_ANSWERS_KEY, { budget, areas });
    // Until the answer is here the account may hold it, so it can be changed only by sending the new one.
    if (personal !== null) setTasteTried(true);
    if (personal !== null) await mine.call("recordConsent", { body: { type: C_PER.type, granted: personal, wordingVersion: C_PER.version, surface: SURFACE } });
    // The tiles feed the suggestion engine's starting taste; the API uses them only after a C-PER yes.
    if (tastes.length > 0) await mine.call("putMyTaste", { body: { tiles: tastes } });
    setStep("needs");
    void loadFood();
  });

  const tapNeed = (key: string) => {
    if (needs.includes(key) || foodYes) {
      setTapped([...tapped, key]);
      return setNeeds(toggle(needs, key));
    }
    setPendingNeed(key);
    setFoodTick(false);
    setStep("food-consent");
  };

  const answerFood = (yes: boolean) => {
    if (yes && !foodTick) return setError("Tick the box first to save these, or tap Skip.");
    return run(async () => {
    await mine.call("recordConsent", { body: { type: C_SEN.type, granted: yes, wordingVersion: C_SEN.version, surface: SURFACE } });
    setFoodYes(yes);
    setNeeds(yes && pendingNeed ? [...needs, pendingNeed] : []);
    setTapped(yes && pendingNeed ? [...tapped, pendingNeed] : []);
    // A no clears what was saved, so only the usual chips are left.
    if (!yes) setFood({ status: "ready", chips: FOOD_NEEDS });
    setPendingNeed(null);
    setStep("needs");
    });
  };

  const saveNeeds = () => run(async () => {
    // Tried before with no answer: the account may hold food needs taken off since, so the full answer goes, also empty.
    if (foodYes && (tapped.length > 0 || foodTried)) {
      setFoodTried(true);
      const body = foodSave((await mine.call("getMySensitive")).sensitive ?? null, food.chips, needs, tapped);
      if (body) await mine.call("putMySensitive", { body });
    }
    setStep("done");
  });

  const shownPhone = read ? formatPhone(read) : phone;
  // Without `codeWrong` it is about a new code that did not come: too many asked for, or no connection.
  const codeError = codeWrong && error !== null ? ["That code didn't work.", error, invite ? null : codeHelp(CODE_SECONDS)].filter(Boolean).join(" ") : error || undefined;
  const wait = Math.max(0, Math.ceil((resendAt - now) / 1000));
  const first = state.status === "signed-in" ? state.me.firstName ?? name.trim() : name.trim();
  const termsBox = (
    <label className="c-check" data-testid="terms">
      <input type="checkbox" checked={terms} onChange={(e) => setTerms(e.target.checked)} />
      <span>I agree to the <a href="/terms" target="_blank" rel="noopener">terms of use</a>.</span>
    </label>
  );
  const leave = (
    <>
      {holds ? <Notice tone="plain">This also clears the plans and saves kept in this browser.</Notice> : null}
      {holds && asking ? (
        <>
          <Button variant="secondary" type="button" disabled={busy} onClick={() => void anotherNumber()}>Clear them and use another number</Button>
          <Plain disabled={busy} onClick={() => setAsking(false)}>Keep them</Plain>
        </>
      ) : (
        <Plain disabled={busy} onClick={() => (holds ? setAsking(true) : void anotherNumber())}>Use another number</Plain>
      )}
    </>
  );
  if (checking) return <div className="c-wrap c-narrow" style={{ maxWidth: 440, paddingTop: "2rem" }}><PageSkeleton /></div>;
  return (
    <div ref={page} className="c-wrap c-narrow c-signin" style={{ maxWidth: 440, paddingTop: "2rem" }}>
      {step === "phone" ? (
        <form className="c-form" data-step="phone" onSubmit={(e) => { e.preventDefault(); void sendCode(); }}>
          <div>
            <Text variant="title-1" as="h1">{create ? "Create your account" : "Welcome back"}</Text>
            <Text variant="body" color="text-2" as="p" style={{ marginTop: 4 }}>{create ? "Plan with friends, vote and book. We text you a six-digit code." : "Sign in with your number. We text you a six-digit code."}</Text>
          </div>
          <TextField label="Mobile number" name="phone" type="tel" inputMode="tel" autoComplete="tel" placeholder="0712 345 678" value={phone} onChange={(e) => { setPhone(e.target.value); setError(null); }} required minLength={9} maxLength={20} icon="device-mobile" error={error ?? undefined} />
          {create ? termsBox : null}
          {kept + keptPlans > 0 ? <Notice tone="plain">{moveLine(keptPlans, kept)}</Notice> : null}
          <Button type="submit" full loading={busy} disabled={phone.trim().length < 9 || (create && !terms)}>Send code</Button>
          <Text variant="caption" color="muted" as="p">We use your number to sign you in and to let friends add you to plans. We never show it to anyone. How we use it and your rights: <a href="/privacy" target="_blank" rel="noopener">privacy at a glance</a>.</Text>
          <Text variant="body" as="p" className="c-center">
            {create ? <>Have an account? <a href={`/sign-in?next=${encodeURIComponent(next)}`}>Sign in</a></> : <>New to Plansy? <a href={`/sign-in?mode=create&next=${encodeURIComponent(next)}`}>Create account</a></>}
          </Text>
          <Plain onClick={() => router.push(next)}>Look around first, no account</Plain>
        </form>
      ) : step === "code" ? (
        <form className="c-form" data-step="code" onSubmit={(e) => { e.preventDefault(); void verify(); }}>
          <div>
            <Text variant="title-1" as="h1">{invite ? "Enter your invite code" : "Enter the code"}</Text>
            <Text variant="body" color="text-2" as="p" style={{ marginTop: 4 }}>{invite
              ? `Plansy is open to a small test group. Your code came from the person who invited you, and works only with your own number (${shownPhone}). We don't text you one.`
              : `We sent six digits to ${shownPhone}. It works for ${Math.round(CODE_SECONDS / 60)} minutes.`}</Text>
          </div>
          {invite ? (
            <TextField autoFocus label="Invite code" name="invite" autoComplete="off" autoCapitalize="characters" spellCheck={false} placeholder="ABCDE-23456" value={code} onChange={(e) => typeCode(tidyInviteCode(e.target.value))} error={codeError} />
          ) : <TextField autoFocus label="Six-digit code" name="code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} value={code} onChange={(e) => typeCode(e.target.value.replace(/\D/g, ""))} error={codeError} />}
          <Button type="submit" full loading={busy} disabled={invite ? !inviteCodeComplete(code) : code.length !== 6}>{create ? "Create account" : "Sign in"}</Button>
          <div className="c-row-between">
            <button type="button" className="c-link-btn" onClick={() => { setStep("phone"); setCode(""); setError(null); setCodeWrong(false); }}>Change number</button>
            {invite ? null : <button type="button" className="c-link-btn" disabled={wait > 0 || busy} onClick={() => void sendCode()}>{wait > 0 ? `Send a new code in ${wait}s` : "Send a new code"}</button>}
          </div>
        </form>
      ) : step === "name" ? (
        <form className="c-form" data-step="name" onSubmit={(e) => { e.preventDefault(); void saveName(); }}>
          <div>
            <Text variant="title-1" as="h1">What should friends call you?</Text>
            <Text variant="body" color="text-2" as="p" style={{ marginTop: 4 }}>Your first name shows on plans you join.</Text>
          </div>
          <TextField label="First name" name="firstName" autoComplete="given-name" value={name} onChange={(e) => { setName(e.target.value); setError(null); }} maxLength={40} error={error ?? undefined} />
          {/* A new account made from Sign in hasn't seen the terms yet. */}
          {askTerms ? termsBox : null}
          <Button type="submit" full loading={busy} disabled={!name.trim() || !agreed}>Next</Button>
          {leave}
        </form>
      ) : step === "terms" ? (
        <form className="c-form" data-step="terms" onSubmit={(e) => { e.preventDefault(); saveTerms(); }}>
          <div>
            <Text variant="title-1" as="h1">{`Welcome back${first ? `, ${first}` : ""}.`}</Text>
            <Text variant="body" color="text-2" as="p" style={{ marginTop: 4 }}>One thing before you go on.</Text>
          </div>
          {termsBox}
          {error ? <Notice tone="error">{error}</Notice> : null}
          <Button type="submit" full loading={busy} disabled={!terms}>Next</Button>
          {leave}
        </form>
      ) : step === "taste" ? (
        <form className="c-form" data-step="taste" onSubmit={(e) => { e.preventDefault(); void saveTaste(); }}>
          <div>
            <Text variant="title-1" as="h1">What do you like?</Text>
            <Text variant="body" color="text-2" as="p" style={{ marginTop: 4 }}>Pick a few. It shapes your first suggestions.</Text>
          </div>
          <div className="c-grid-3" role="group" aria-label="Things you like">
            {TASTES.map((t) => (
              <Chip key={t.key} selected={tastes.includes(t.key)} disabled={busy} onClick={() => setTastes(toggle(tastes, t.key))}>{t.label}</Chip>
            ))}
          </div>
          <Text variant="title-3" as="h2">Usual spend each</Text>
          <ChipRow>
            {BUDGET_BANDS.map((b) => <Chip key={b.key} size="sm" selected={budget === b.key} onClick={() => setBudget(budget === b.key ? null : b.key)}>{b.label}</Chip>)}
          </ChipRow>
          <Text variant="title-3" as="h2">Where do you go out?</Text>
          <ChipRow>
            {AREAS.map((a) => <Chip key={a} size="sm" selected={areas.includes(a)} onClick={() => setAreas(toggle(areas, a, MAX_AREAS))}>{a}</Chip>)}
          </ChipRow>
          <section className="c-ask-card" data-testid="c-per" aria-label={C_PER.title}>
            <Text variant="title-3" as="h2">{C_PER.title}</Text>
            <Text variant="body" color="text-2" as="p">{C_PER.body}</Text>
            <ChipRow>
              <Chip selected={personal === true} disabled={busy} onClick={() => setPersonal(true)}>{C_PER.yes}</Chip>
              <Chip selected={personal === false} disabled={busy} onClick={() => setPersonal(false)}>{C_PER.no}</Chip>
            </ChipRow>
          </section>
          {error ? <Notice tone="error">{error}</Notice> : null}
          <Button type="submit" full loading={busy}>Next</Button>
          {tasteTried && !busy ? null : <Plain disabled={busy} onClick={() => setStep("done")}>Skip</Plain>}
        </form>
      ) : step === "needs" ? (
        <form className="c-form" data-step="needs" onSubmit={(e) => { e.preventDefault(); void saveNeeds(); }}>
          <div>
            <Text variant="title-1" as="h1">Any food needs?</Text>
            <Text variant="body" color="text-2" as="p" style={{ marginTop: 4 }}>Anything we should always filter for?</Text>
          </div>
          {food.status === "loading" ? <div role="status"><Text variant="body" color="muted" as="p">Checking your food needs…</Text></div> : null}
          {food.status === "failed" ? (
            <>
              <Notice tone="error">We couldn't check the food needs on your account, so you can't change them yet. Nothing is lost.</Notice>
              <div><Button variant="secondary" size="sm" type="button" onClick={() => void loadFood()}>Try again</Button></div>
            </>
          ) : null}
          <ChipRow>
            {food.chips.map((n) => <Chip key={n.key} selected={needs.includes(n.key)} disabled={busy} onClick={() => tapNeed(n.key)}>{n.label}</Chip>)}
          </ChipRow>
          {foodYes === true ? <Text variant="caption" color="muted" as="p">Saved only to filter places. Change it any time in Me, Privacy.</Text> : null}
          {foodYes === false ? <Text variant="caption" color="muted" as="p">{C_SEN.ifNo}</Text> : null}
          {error ? <Notice tone="error">{error}</Notice> : null}
          <Button type="submit" full loading={busy} disabled={food.status === "loading"}>Done</Button>
          {foodTried && !busy ? null : <Plain disabled={busy} onClick={() => setStep("done")}>Skip</Plain>}
        </form>
      ) : step === "food-consent" ? (
        <form className="c-form" data-step="food-consent" onSubmit={(e) => { e.preventDefault(); void answerFood(true); }}>
          <Text variant="title-1" as="h1">{C_SEN.title}</Text>
          <Text variant="body" color="text-2" as="p">{C_SEN.body}</Text>
          <label className="c-check">
            <input type="checkbox" checked={foodTick} onChange={(e) => setFoodTick(e.target.checked)} /> {C_SEN.checkbox}
          </label>
          {error ? <Notice tone="error">{error}</Notice> : null}
          {/* The two answers are equal (docs/legal/07 rule 3): the same size, colour and weight. */}
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(7.5rem, 1fr))", gap: "0.5rem" }}>
            <Button variant="secondary" type="submit" full disabled={busy}>{C_SEN.yes}</Button>
            <Button variant="secondary" type="button" full disabled={busy} onClick={() => void answerFood(false)}>{C_SEN.no}</Button>
          </div>
          {/* Without an answer: nothing is sent or kept. */}
          <Plain disabled={busy} onClick={() => { setPendingNeed(null); setError(null); setStep("needs"); }}>Back</Plain>
        </form>
      ) : (
        <div className="c-form" data-step="done">
          <Text variant="title-1" as="h1">{isNew ? `You're set${first ? `, ${first}` : ""}.` : `Welcome back${first ? `, ${first}` : ""}.`}</Text>
          {moved.length > 0 ? (
            <>
              <Text variant="body" color="text-2" as="p">{`Moved to your account from this browser:`}</Text>
              <ul className="c-list" data-testid="moved">{moved.map((m, i) => <li key={`${m}-${i}`}>{m}</li>)}</ul>
            </>
          ) : null}
          <Button full onClick={() => router.replace(next)}>{next === "/" ? "Go to Today" : "Go on"}</Button>
        </div>
      )}
      <noscript><Notice tone="warning">Sign-in needs JavaScript.</Notice></noscript>
    </div>
  );
}

/** Anything that is not the one main button of a page: plain words, 44 high. */
function Plain(p: { disabled?: boolean; onClick: () => void; children: string }) {
  return <button type="button" className="c-link-btn" style={{ alignSelf: "center" }} {...p} />;
}

function keep(key: string, value: unknown): void {
  try {
    browserStore()?.setItem(key, JSON.stringify(value));
  } catch {
    // Storage blocked: nothing kept.
  }
}
