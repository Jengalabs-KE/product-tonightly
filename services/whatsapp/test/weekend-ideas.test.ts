import { describe, expect, it } from 'vitest';
import { crewLabel, ideaNames } from '../src/flows/notify.js';
import { createDemo, PEOPLE } from '../src/sim/demo.js';
import { renderTemplate, TEMPLATES } from '../src/templates/catalogue.js';

// Founder decision #14 (30 Nov 2026): Thursday ideas also on WhatsApp for people who opted in,
// as a marketing template that needs the marketing consent.
const A = PEOPLE.amani.phone;
const notice = { kind: 'weekend_ideas' as const, crewId: 'crew-1', crewName: 'Friday Crew', ideas: ['Hornbill Taproom', 'Salsa night', 'Saffron Yard'], round: 'notify-n1' };

describe('weekend ideas on WhatsApp', () => {
  it('is a marketing template that needs the marketing consent', () => {
    expect(TEMPLATES.weekend_ideas).toMatchObject({ category: 'marketing', needs: 'wa_marketing', essential: false });
  });

  it('goes out to a person with the marketing consent, once per round', async () => {
    const d = createDemo();
    d.gw.registerContact({ memberRef: 'user-1', phone: A, consent: ['wa_plan_updates', 'wa_marketing'], noticeVersion: 'app-v1' });
    const r = await d.gw.notifyMember('user-1', notice);
    expect(r.result.ok).toBe(true);
    const again = await d.gw.notifyMember('user-1', notice);
    expect(again.result).toMatchObject({ ok: false, reason: 'duplicate' });
  });

  it('is refused without the marketing consent (plan updates alone are not enough)', async () => {
    const d = createDemo();
    d.gw.registerContact({ memberRef: 'user-1', phone: A, consent: ['wa_plan_updates'], noticeVersion: 'app-v1' });
    const r = await d.gw.notifyMember('user-1', notice);
    expect(r.result).toMatchObject({ ok: false, reason: 'no_consent' });
  });

  it('is refused for a number that is not linked', async () => {
    const d = createDemo();
    expect((await d.gw.notifyMember('user-9', notice)).result).toMatchObject({ ok: false, reason: 'not_on_whatsapp' });
  });

  it('builds safe template values from idea titles and the Crew name', () => {
    expect(ideaNames(['Hornbill Taproom', 'Salsa night', 'Saffron Yard'])).toBe('Hornbill Taproom, Salsa night, Saffron Yard');
    expect(ideaNames(['Call 0712 345 678 now', '  *Rooftop*  bar! ', 'www.example.com night'])).toBe('Rooftop bar');
    expect(ideaNames([])).toBe('a few places');
    expect(ideaNames(['A very long name for a place in Westlands', 'Another long place name here'])).toBe('A very long name for a place in Westlands');
    expect(crewLabel('🎉 The Squad')).toBe('The Squad');
    expect(crewLabel('📞')).toBe('your crew');
    const text = renderTemplate('weekend_ideas', [crewLabel('The Squad'), ideaNames(['Hornbill Taproom', 'Salsa night']), 'https://plansy.example/app/crew/c1/new-plan']);
    expect(text).toContain('Ideas for this weekend with The Squad: Hornbill Taproom, Salsa night.');
  });
});
