// One-off generator for test/fixtures/webhooks/*.json. The shapes follow Meta's
// documented Cloud API webhook examples. All numbers are fake (+1 555 01xx range).
import { writeFileSync } from 'node:fs';
const dir = new URL('../test/fixtures/webhooks/', import.meta.url);
const T0 = 1796374800; // 2026-12-04T09:00:00Z, a Friday, 12:00 in Nairobi
const meta = { display_phone_number: '15550100000', phone_number_id: '100000000000001' };
const GUEST = '15550100001';
const GUEST2 = '15550100002';
const VENUE = '15550100900';
const wrap = (value) => ({
  object: 'whatsapp_business_account',
  entry: [{ id: '200000000000002', changes: [{ field: 'messages', value: { messaging_product: 'whatsapp', metadata: meta, ...value } }] }],
});
const contact = (wa_id, name) => ({ contacts: [{ wa_id, profile: { name } }] });
const msg = (from, id, dt, body) => ({ from, id: `wamid.${id}`, timestamp: String(T0 + dt), ...body });
const fixtures = {
  'text-join': wrap({ ...contact(GUEST, 'Amani Test'), messages: [msg(GUEST, 'IN001', 0, { type: 'text', text: { body: 'JOIN K7Q2XD' } })] }),
  'button-vote-in': wrap({
    ...contact(GUEST, 'Amani Test'),
    messages: [msg(GUEST, 'IN002', 60, { type: 'interactive', context: { from: meta.display_phone_number, id: 'wamid.OUT010' }, interactive: { type: 'button_reply', button_reply: { id: 'v1:vote:plan_demo:pitch_a:in', title: 'In' } } })],
  }),
  'list-pick-pitch': wrap({
    ...contact(GUEST, 'Amani Test'),
    messages: [msg(GUEST, 'IN003', 50, { type: 'interactive', interactive: { type: 'list_reply', list_reply: { id: 'v1:pick:plan_demo:pitch_a', title: 'Saffron Yard', description: 'Westlands · KSh 1,800' } } })],
  }),
  'template-button-cant-make-it': wrap({
    ...contact(GUEST2, 'Brian Test'),
    messages: [msg(GUEST2, 'IN004', 120, { type: 'button', context: { from: meta.display_phone_number, id: 'wamid.OUT011' }, button: { payload: 'v1:out:plan_demo', text: "Can't make it" } })],
  }),
  'venue-button-yes': wrap({
    ...contact(VENUE, 'Saffron Yard Test'),
    messages: [msg(VENUE, 'IN005', 600, { type: 'button', context: { from: meta.display_phone_number, id: 'wamid.OUT020' }, button: { payload: 'v1:bk:bk_demo:yes', text: 'Yes' } })],
  }),
  'venue-text-counter': wrap({
    ...contact(VENUE, 'Saffron Yard Test'),
    messages: [msg(VENUE, 'IN006', 700, { type: 'text', context: { from: meta.display_phone_number, id: 'wamid.OUT020' }, text: { body: 'Sorry we are full at 8, we can do 9:30pm' } })],
  }),
  'image-poster-forwarded': wrap({
    ...contact(GUEST, 'Amani Test'),
    messages: [msg(GUEST, 'IN007', 900, { type: 'image', context: { forwarded: true }, image: { id: '900000000000001', mime_type: 'image/jpeg', sha256: 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855', caption: 'Afro night Sat! Call 0700 000 000 for tables' } })],
  }),
  'text-stop': wrap({ ...contact(GUEST, 'Amani Test'), messages: [msg(GUEST, 'IN008', 1200, { type: 'text', text: { body: 'STOP' } })] }),
  'text-offtopic': wrap({ ...contact(GUEST, 'Amani Test'), messages: [msg(GUEST, 'IN009', 300, { type: 'text', text: { body: 'can you write my CV for a banking job' } })] }),
  'sticker-unsupported': wrap({ ...contact(GUEST, 'Amani Test'), messages: [msg(GUEST, 'IN010', 310, { type: 'sticker', sticker: { id: '900000000000002', mime_type: 'image/webp', animated: false } })] }),
  'status-delivered': wrap({
    statuses: [{
      id: 'wamid.OUT010', status: 'delivered', timestamp: String(T0 + 5), recipient_id: GUEST,
      conversation: { id: 'conv-1', origin: { type: 'utility' } },
      pricing: { billable: true, pricing_model: 'PMP', category: 'utility', type: 'regular' },
    }],
  }),
  'status-failed': wrap({
    statuses: [{
      id: 'wamid.OUT012', status: 'failed', timestamp: String(T0 + 8), recipient_id: GUEST2,
      errors: [{ code: 131047, title: 'Re-engagement message', message: 'Re-engagement message', error_data: { details: 'Message failed to send because more than 24 hours have passed since the customer last replied to this number.' } }],
    }],
  }),
  'batch-mixed': {
    object: 'whatsapp_business_account',
    entry: [
      { id: '200000000000002', changes: [
        { field: 'messages', value: { messaging_product: 'whatsapp', metadata: meta, ...contact(GUEST2, 'Brian Test'), messages: [msg(GUEST2, 'IN011', 30, { type: 'text', text: { body: 'join k7q2xd' } })] } },
        { field: 'messages', value: { messaging_product: 'whatsapp', metadata: meta, statuses: [
          { id: 'wamid.OUT010', status: 'sent', timestamp: String(T0 + 2), recipient_id: GUEST, pricing: { billable: true, pricing_model: 'PMP', category: 'utility', type: 'regular' } },
          { id: 'wamid.OUT010', status: 'read', timestamp: String(T0 + 40), recipient_id: GUEST },
        ] } },
        { field: 'account_update', value: { messaging_product: 'whatsapp', metadata: meta } },
      ] },
    ],
  },
};
for (const [name, body] of Object.entries(fixtures)) {
  writeFileSync(new URL(`${name}.json`, dir), JSON.stringify(body, null, 2) + '\n');
}
console.log(Object.keys(fixtures).length, 'fixtures written');
