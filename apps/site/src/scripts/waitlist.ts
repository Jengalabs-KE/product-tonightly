// The waiting list form. Checks the two fields, hands them to joinWaitlist, and shows what happened.
import { STARTED_FIELD } from '../lib/forms/schema.ts';
import { joinWaitlist, type FieldErrors } from '../lib/waitlist.ts';

const form = document.querySelector<HTMLFormElement>('form[data-waitlist]');

if (form) {
  const button = form.querySelector<HTMLButtonElement>('button[type="submit"]')!;
  const status = form.querySelector<HTMLElement>('[role="status"]')!;
  const box = (name: string) => form.querySelector<HTMLElement>(`[data-field="${name}"]`)!;

  const clear = (field: HTMLElement) => {
    field.classList.remove('invalid');
    field.querySelector('input')?.removeAttribute('aria-invalid');
    const error = field.querySelector<HTMLElement>('.error');
    if (error) error.hidden = true;
  };

  const show = (errors: FieldErrors) => {
    let first: HTMLInputElement | null = null;
    for (const [name, message] of Object.entries(errors)) {
      const field = box(name);
      field.classList.add('invalid');
      const input = field.querySelector('input');
      input?.setAttribute('aria-invalid', 'true');
      const error = field.querySelector<HTMLElement>('.error');
      if (error) {
        error.textContent = message;
        error.hidden = false;
      }
      first ??= input;
    }
    first?.focus();
  };

  form.noValidate = true; // we show our own, plainer messages
  // The button starts disabled: without this script nothing may be sent.
  button.disabled = false;
  const started = form.elements.namedItem(STARTED_FIELD);
  if (started instanceof HTMLInputElement) started.value = String(Date.now());

  form.addEventListener('input', (e) => {
    const field = (e.target as HTMLElement).closest<HTMLElement>('[data-field].invalid');
    if (field) clear(field);
  });

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (button.getAttribute('aria-busy') === 'true') return;
    form.querySelectorAll<HTMLElement>('[data-field]').forEach(clear);
    status.textContent = '';

    button.setAttribute('aria-busy', 'true');
    const result = await joinWaitlist(Object.fromEntries(new FormData(form)));
    button.removeAttribute('aria-busy');

    if (!result.ok) {
      if (result.errors) show(result.errors);
      else status.textContent = "That didn't work. Try again in a moment.";
      return;
    }
    const success = form.closest('[data-form-box]')!.querySelector<HTMLElement>('[data-success]')!;
    form.hidden = true;
    success.hidden = false;
    success.querySelector<HTMLElement>('h3')?.focus();
  });
}
