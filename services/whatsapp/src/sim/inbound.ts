import { signBody } from '../webhook/verify.js';

/**
 * Builds Cloud API webhook bodies the way Meta sends them, signed with the app secret,
 * so the simulator and tests go through the real receiver (signature check included).
 */
export interface InboundBuilderOptions {
  appSecret: string;
  phoneNumberId: string;
  displayNumber: string;
  businessAccountId: string;
  /** Message ids are wamid.<prefix><n>. Give each run its own prefix when the store outlives the run. */
  idPrefix?: string;
}

export class InboundBuilder {
  private seq = 0;
  private number: string;
  constructor(private readonly o: InboundBuilderOptions) {
    this.number = o.phoneNumberId;
  }

  /** Later messages arrive on this phone number id (for the venue number). */
  useNumber(phoneNumberId: string): this {
    this.number = phoneNumberId;
    return this;
  }

  private wrap(value: Record<string, unknown>): string {
    return JSON.stringify({
      object: 'whatsapp_business_account',
      entry: [
        {
          id: this.o.businessAccountId,
          changes: [{ field: 'messages', value: { messaging_product: 'whatsapp', metadata: { display_phone_number: this.o.displayNumber, phone_number_id: this.number }, ...value } }],
        },
      ],
    });
  }

  private message(from: string, at: Date, name: string | undefined, body: Record<string, unknown>): { raw: string; signature: string; id: string } {
    const id = `wamid.${this.o.idPrefix ?? 'SIM'}${String(++this.seq).padStart(4, '0')}`;
    const raw = this.wrap({
      contacts: [{ wa_id: from, profile: name ? { name } : {} }],
      messages: [{ from, id, timestamp: String(Math.floor(at.getTime() / 1000)), ...body }],
    });
    return { raw, signature: signBody(raw, this.o.appSecret), id };
  }

  text(from: string, text: string, at: Date, name?: string, replyTo?: string) {
    return this.message(from, at, name, { type: 'text', text: { body: text }, ...(replyTo ? { context: { from: this.o.displayNumber, id: replyTo } } : {}) });
  }

  /** A tap on an interactive reply button we sent. */
  button(from: string, id: string, title: string, at: Date, name?: string, replyTo?: string) {
    return this.message(from, at, name, { type: 'interactive', ...(replyTo ? { context: { from: this.o.displayNumber, id: replyTo } } : {}), interactive: { type: 'button_reply', button_reply: { id, title } } });
  }

  /** A tap on a quick-reply button of a template we sent. */
  templateButton(from: string, payload: string, text: string, at: Date, name?: string, replyTo?: string) {
    return this.message(from, at, name, { type: 'button', ...(replyTo ? { context: { from: this.o.displayNumber, id: replyTo } } : {}), button: { payload, text } });
  }

  listPick(from: string, id: string, title: string, at: Date, name?: string) {
    return this.message(from, at, name, { type: 'interactive', interactive: { type: 'list_reply', list_reply: { id, title } } });
  }

  image(from: string, mediaId: string, at: Date, opts: { caption?: string; forwarded?: boolean; mimeType?: string; name?: string } = {}) {
    return this.message(from, at, opts.name, {
      type: 'image',
      ...(opts.forwarded ? { context: { forwarded: true } } : {}),
      image: { id: mediaId, mime_type: opts.mimeType ?? 'image/jpeg', ...(opts.caption ? { caption: opts.caption } : {}) },
    });
  }

  status(messageId: string, recipient: string, status: 'sent' | 'delivered' | 'read' | 'failed', at: Date, extra: Record<string, unknown> = {}) {
    const raw = this.wrap({ statuses: [{ id: messageId, status, timestamp: String(Math.floor(at.getTime() / 1000)), recipient_id: recipient, ...extra }] });
    return { raw, signature: signBody(raw, this.o.appSecret) };
  }
}
