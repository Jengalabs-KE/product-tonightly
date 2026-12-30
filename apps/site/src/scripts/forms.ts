// Sends the site forms. Checks fields in the browser first (same rules as the store), shows plain
// messages next to each field, then hands the entry to the store picked at build time.

import { HONEYPOT_FIELD, STARTED_FIELD, validate, type FormKind } from '../lib/forms/schema.ts';
import { pickStore, type SubmitResult } from '../lib/forms/store.ts';

const store = pickStore({
  PUBLIC_STORE: import.meta.env.PUBLIC_STORE,
  PUBLIC_SUPABASE_URL: import.meta.env.PUBLIC_SUPABASE_URL,
  PUBLIC_SUPABASE_ANON_KEY: import.meta.env.PUBLIC_SUPABASE_ANON_KEY,
  DEV: import.meta.env.DEV,
});

const MESSAGES: Record<Exclude<SubmitResult, { ok: true }>['error'], string> = {
  rate_limited: 'Too many tries from this connection. Wait a few minutes, then try again.',
  busy: 'Lots of people are sending this right now. Try again in a minute.',
  network: "We can't reach the internet. Check your connection and try again. Nothing was sent.",
  not_configured: 'Sign-ups open very soon. Nothing was sent, so please come back in a few days.',
  server: "That didn't work on our side. Try again in a moment.",
  invalid: "Some details didn't look right to us. Check them and try again.",
};

function fieldBox(form: HTMLFormElement, name: string) {
  return form.querySelector<HTMLElement>(`[data-field="${name}"]`);
}

function clearErrors(form: HTMLFormElement) {
  form.querySelectorAll<HTMLElement>('[data-field].invalid').forEach((box) => {
    box.classList.remove('invalid');
    box.querySelectorAll('[aria-invalid]').forEach((el) => el.removeAttribute('aria-invalid'));
    const err = box.querySelector<HTMLElement>('.error');
    if (err) { err.hidden = true; err.textContent = ''; }
  });
}

function showErrors(form: HTMLFormElement, errors: Record<string, string>) {
  let first: HTMLElement | null = null;
  for (const [name, message] of Object.entries(errors)) {
    const box = fieldBox(form, name);
    if (!box) continue;
    box.classList.add('invalid');
    box.querySelectorAll('input, select, textarea').forEach((el) => el.setAttribute('aria-invalid', 'true'));
    const err = box.querySelector<HTMLElement>('.error');
    if (err) { err.textContent = message; err.hidden = false; }
    first ??= box.querySelector<HTMLElement>('input, select, textarea');
  }
  first?.focus();
}

function setStatus(form: HTMLFormElement, text: string) {
  const status = form.querySelector<HTMLElement>('.form-status[role="status"]');
  if (!status) return;
  status.textContent = text; // the region stays in the page so screen readers announce changes
}

function showSuccess(form: HTMLFormElement, kind: FormKind, result: Extract<SubmitResult, { ok: true }>) {
  const box = form.closest<HTMLElement>('[data-form-box]');
  const success = box?.querySelector<HTMLElement>('[data-success]');
  if (!box || !success) return;

  if (kind === 'waitlist') {
    const code = result.referralCode;
    success.querySelectorAll<HTMLElement>('[data-when]').forEach((el) => {
      const when = el.dataset.when;
      el.hidden = !(
        (when === 'new' && !result.duplicate) ||
        (when === 'duplicate' && result.duplicate) ||
        (when === 'code' && code) ||
        (when === 'position' && result.position)
      );
    });
    if (code) {
      const link = `${location.origin}/?ref=${code}#join`;
      const text = `I'm on the Plansy waitlist. Join with my code ${code} to help me move up: ${link}`;
      success.querySelectorAll<HTMLElement>('[data-code]').forEach((el) => (el.textContent = code));
      const wa = success.querySelector<HTMLAnchorElement>('[data-share-whatsapp]');
      if (wa) wa.href = `https://wa.me/?text=${encodeURIComponent(text)}`;
      const copy = success.querySelector<HTMLButtonElement>('[data-copy]');
      copy?.addEventListener('click', async () => {
        try {
          await navigator.clipboard.writeText(link);
          copy.querySelector('.label')!.textContent = 'Link copied';
        } catch {
          copy.querySelector('.label')!.textContent = link;
        }
      });
    }
    if (result.position) success.querySelectorAll<HTMLElement>('[data-position]').forEach((el) => (el.textContent = String(result.position)));
  }

  form.hidden = true;
  success.hidden = false;
  success.querySelector<HTMLElement>('h3:not([hidden])')?.focus();
}

for (const form of document.querySelectorAll<HTMLFormElement>('form[data-form]')) {
  const kind = form.dataset.form as FormKind;
  form.noValidate = true; // we show our own, plainer messages
  // The button starts disabled when sending needs JavaScript; now it can be used.
  if (form.dataset.store !== 'none') form.querySelector<HTMLButtonElement>('button[type="submit"]')?.removeAttribute('disabled');
  const started = form.elements.namedItem(STARTED_FIELD);
  if (started instanceof HTMLInputElement) started.value = String(Date.now());

  if (kind === 'waitlist') {
    const ref = new URLSearchParams(location.search).get('ref');
    const input = form.elements.namedItem('referred_by');
    if (ref && input instanceof HTMLInputElement) input.value = ref.slice(0, 12);
  }

  // Leaving the waitlist is not about a listing, so the questions about one are put away.
  const request = form.elements.namedItem('request_type');
  if (kind === 'takedown' && request instanceof HTMLSelectElement) {
    const fit = () => {
      const leaving = request.value === 'remove_my_data';
      for (const name of ['subject', 'link', 'relation']) {
        const box = fieldBox(form, name);
        if (!box) continue;
        box.hidden = leaving;
        box.querySelectorAll<HTMLInputElement | HTMLSelectElement>('input, select').forEach((el) => (el.disabled = leaving));
      }
    };
    request.addEventListener('change', fit);
    fit(); // the browser may bring back an earlier choice
  }

  // Clear a field's error as soon as the person changes it.
  form.addEventListener('input', (e) => {
    const box = (e.target as HTMLElement).closest<HTMLElement>('[data-field].invalid');
    if (!box) return;
    box.classList.remove('invalid');
    box.querySelectorAll('[aria-invalid]').forEach((el) => el.removeAttribute('aria-invalid'));
    const err = box.querySelector<HTMLElement>('.error');
    if (err) err.hidden = true;
  });

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const button = form.querySelector<HTMLButtonElement>('button[type="submit"]');
    if (button?.getAttribute('aria-busy') === 'true') return;

    const raw: Record<string, unknown> = Object.fromEntries(new FormData(form));
    clearErrors(form);
    setStatus(form, '');

    // Bots fill the hidden field; skip the checks so they learn nothing.
    if (!raw[HONEYPOT_FIELD]) {
      const checked = validate(kind, raw);
      if (!checked.ok) {
        showErrors(form, checked.errors);
        return;
      }
    }

    button?.setAttribute('aria-busy', 'true');
    const result = await store.submit(kind, raw);
    button?.removeAttribute('aria-busy');

    if (result.ok) return showSuccess(form, kind, result);
    if (result.fieldErrors) {
      showErrors(form, result.fieldErrors);
      setStatus(form, 'Some details need a fix. Check the messages above.');
    } else setStatus(form, MESSAGES[result.error]);
  });
}
