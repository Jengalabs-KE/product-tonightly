import type { TemplateName } from '../templates/catalogue.js';

/** What the flows ask the sender to send. Built into Cloud API JSON by `toApiPayload`. */
export type OutboundMessage =
  | { type: 'text'; body: string; previewUrl?: boolean }
  | { type: 'buttons'; body: string; buttons: ReplyButton[]; header?: string; footer?: string }
  | { type: 'list'; body: string; buttonLabel: string; sections: ListSection[]; header?: string; footer?: string }
  | { type: 'template'; name: TemplateName; vars: string[]; buttonPayloads?: string[]; urlSuffixes?: string[] };

export interface ReplyButton {
  id: string;
  title: string;
}

export interface ListSection {
  title?: string;
  rows: Array<{ id: string; title: string; description?: string }>;
}

/** Cloud API limits for interactive messages (Meta docs, "Interactive messages"). */
export const LIMITS = {
  textBody: 4096,
  interactiveBody: 1024,
  header: 60,
  footer: 60,
  buttonTitle: 20,
  buttons: 3,
  id: 256,
  listButton: 20,
  listRows: 10,
  rowTitle: 24,
  rowDescription: 72,
  sectionTitle: 24,
} as const;

export class MessageValidationError extends Error {}

export function validateMessage(m: OutboundMessage): void {
  const fail = (why: string) => {
    throw new MessageValidationError(why);
  };
  const len = (s: string | undefined, max: number, what: string) => {
    if (s !== undefined && [...s].length > max) fail(`${what} is longer than ${max} characters: "${s}"`);
  };
  switch (m.type) {
    case 'text':
      if (!m.body.trim()) fail('empty text');
      len(m.body, LIMITS.textBody, 'text body');
      return;
    case 'buttons':
      len(m.body, LIMITS.interactiveBody, 'body');
      len(m.header, LIMITS.header, 'header');
      len(m.footer, LIMITS.footer, 'footer');
      if (m.buttons.length < 1 || m.buttons.length > LIMITS.buttons) fail('1 to 3 buttons allowed');
      for (const b of m.buttons) {
        len(b.title, LIMITS.buttonTitle, 'button title');
        len(b.id, LIMITS.id, 'button id');
      }
      if (new Set(m.buttons.map((b) => b.id)).size !== m.buttons.length) fail('button ids must be unique');
      return;
    case 'list': {
      len(m.body, LIMITS.interactiveBody, 'body');
      len(m.header, LIMITS.header, 'header');
      len(m.footer, LIMITS.footer, 'footer');
      len(m.buttonLabel, LIMITS.listButton, 'list button');
      const rows = m.sections.flatMap((s) => s.rows);
      if (rows.length < 1 || rows.length > LIMITS.listRows) fail('1 to 10 list rows allowed');
      if (m.sections.length > 1 && m.sections.some((s) => !s.title)) fail('every section needs a title when there are several');
      for (const s of m.sections) len(s.title, LIMITS.sectionTitle, 'section title');
      for (const r of rows) {
        len(r.title, LIMITS.rowTitle, 'row title');
        len(r.description, LIMITS.rowDescription, 'row description');
        len(r.id, LIMITS.id, 'row id');
      }
      if (new Set(rows.map((r) => r.id)).size !== rows.length) fail('row ids must be unique');
      return;
    }
    case 'template':
      return; // checked against the catalogue in templates/catalogue.ts
  }
}

/** Shortens a label to fit a limit, ending with an ellipsis. */
export function fit(text: string, max: number): string {
  const chars = [...text];
  return chars.length <= max ? text : chars.slice(0, max - 1).join('').trimEnd() + '…';
}
