import type { WaInboundMessage, WaStatus, WebhookPayload } from './types.js';

/**
 * One inbound event in a form the flows can use. Raw text is kept only in memory
 * while the message is handled; it is never stored.
 */
export type InboundEvent =
  | {
      kind: 'message';
      messageId: string;
      from: string;
      at: Date;
      phoneNumberId: string;
      /**
       * First name from the WhatsApp profile, if shared. Used for "Hi Amani"; when the person joins a
       * plan it becomes their guest account's first name (only a plain name), as on the web guest page.
       */
      profileName?: string;
      forwarded: boolean;
      /** The id of our message this replies to, if any. */
      replyTo?: string;
      content: InboundContent;
    }
  | {
      kind: 'status';
      messageId: string;
      recipient: string;
      status: WaStatus['status'];
      at: Date;
      pricing?: WaStatus['pricing'];
      errorCodes: number[];
    };

export type InboundContent =
  | { type: 'text'; text: string }
  | { type: 'button'; id: string; title: string }
  | { type: 'list'; id: string; title: string }
  | { type: 'image'; mediaId: string; mimeType: string; sha256?: string; caption?: string }
  | { type: 'document'; mediaId: string; mimeType: string; filename?: string; caption?: string }
  | { type: 'other'; waType: string };

export class PayloadError extends Error {}

export function parseWebhook(payload: unknown): InboundEvent[] {
  if (!payload || typeof payload !== 'object') throw new PayloadError('payload is not an object');
  const p = payload as WebhookPayload;
  if (p.object !== 'whatsapp_business_account') throw new PayloadError(`unexpected object "${String(p.object)}"`);
  if (!Array.isArray(p.entry)) throw new PayloadError('entry missing');

  const events: InboundEvent[] = [];
  for (const entry of p.entry) {
    for (const change of entry.changes ?? []) {
      if (change.field !== 'messages') continue;
      const v = change.value;
      const names = new Map((v.contacts ?? []).map((c) => [c.wa_id, c.profile?.name]));
      for (const m of v.messages ?? []) {
        const name = names.get(m.from);
        events.push({
          kind: 'message',
          messageId: m.id,
          from: m.from,
          at: fromUnix(m.timestamp),
          phoneNumberId: v.metadata?.phone_number_id ?? '',
          ...(name ? { profileName: firstName(name) } : {}),
          forwarded: Boolean(m.context?.forwarded || m.context?.frequently_forwarded),
          ...(m.context?.id ? { replyTo: m.context.id } : {}),
          content: contentOf(m),
        });
      }
      for (const s of v.statuses ?? []) {
        events.push({
          kind: 'status',
          messageId: s.id,
          recipient: s.recipient_id,
          status: s.status,
          at: fromUnix(s.timestamp),
          ...(s.pricing ? { pricing: s.pricing } : {}),
          errorCodes: (s.errors ?? []).map((e) => e.code),
        });
      }
    }
  }
  return events;
}

function contentOf(m: WaInboundMessage): InboundContent {
  switch (m.type) {
    case 'text':
      return { type: 'text', text: String(m.text?.body ?? '') };
    case 'interactive': {
      const i = m.interactive;
      if (i.type === 'button_reply') return { type: 'button', id: i.button_reply.id, title: i.button_reply.title };
      if (i.type === 'list_reply') return { type: 'list', id: i.list_reply.id, title: i.list_reply.title };
      return { type: 'other', waType: 'interactive' };
    }
    case 'button':
      // Quick-reply button on a template message: the payload is the id we set.
      return { type: 'button', id: m.button.payload, title: m.button.text };
    case 'image':
      return {
        type: 'image',
        mediaId: m.image.id,
        mimeType: m.image.mime_type,
        ...(m.image.sha256 ? { sha256: m.image.sha256 } : {}),
        ...(m.image.caption ? { caption: m.image.caption } : {}),
      };
    case 'document':
      return {
        type: 'document',
        mediaId: m.document.id,
        mimeType: m.document.mime_type,
        ...(m.document.filename ? { filename: m.document.filename } : {}),
        ...(m.document.caption ? { caption: m.document.caption } : {}),
      };
    default:
      return { type: 'other', waType: m.type };
  }
}

function fromUnix(ts: string): Date {
  const n = Number(ts);
  return Number.isFinite(n) ? new Date(n * 1000) : new Date(NaN);
}

function firstName(name: string): string {
  return name.trim().split(/\s+/)[0]?.slice(0, 30) ?? '';
}
