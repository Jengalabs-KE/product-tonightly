/**
 * The subset of the WhatsApp Business Cloud API webhook payload this service reads.
 * Shape follows Meta's "messages" webhook field (object "whatsapp_business_account").
 */
export interface WebhookPayload {
  object: 'whatsapp_business_account' | string;
  entry: WebhookEntry[];
}

export interface WebhookEntry {
  id: string;
  changes: WebhookChange[];
}

export interface WebhookChange {
  field: 'messages' | string;
  value: WebhookValue;
}

export interface WebhookValue {
  messaging_product: 'whatsapp';
  metadata: { display_phone_number: string; phone_number_id: string };
  contacts?: Array<{ wa_id: string; profile?: { name?: string } }>;
  messages?: WaInboundMessage[];
  statuses?: WaStatus[];
  errors?: WaError[];
}

export interface WaError {
  code: number;
  title?: string;
  message?: string;
  error_data?: { details?: string };
}

export type WaInboundMessage =
  | (WaBase & { type: 'text'; text: { body: string } })
  | (WaBase & { type: 'interactive'; interactive: WaInteractiveReply })
  | (WaBase & { type: 'button'; button: { payload: string; text: string } })
  | (WaBase & { type: 'image'; image: WaMedia })
  | (WaBase & { type: 'document'; document: WaMedia & { filename?: string } })
  | (WaBase & { type: 'audio' | 'video' | 'sticker' | 'location' | 'contacts' | 'reaction' | 'unsupported' | 'system' | 'order'; [k: string]: unknown });

export interface WaBase {
  from: string;
  id: string;
  timestamp: string;
  context?: { from?: string; id?: string; forwarded?: boolean; frequently_forwarded?: boolean };
  referral?: { source_url?: string; source_type?: string; ctwa_clid?: string };
}

export interface WaMedia {
  id: string;
  mime_type: string;
  sha256?: string;
  caption?: string;
}

export type WaInteractiveReply =
  | { type: 'button_reply'; button_reply: { id: string; title: string } }
  | { type: 'list_reply'; list_reply: { id: string; title: string; description?: string } };

export interface WaStatus {
  id: string;
  status: 'sent' | 'delivered' | 'read' | 'failed' | 'deleted';
  timestamp: string;
  recipient_id: string;
  conversation?: { id: string; origin?: { type: string }; expiration_timestamp?: string };
  pricing?: { billable: boolean; pricing_model: string; category: string; type?: string };
  errors?: WaError[];
}
