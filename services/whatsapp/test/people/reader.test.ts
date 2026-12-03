import { describe, expect, it } from 'vitest';
import { cleanPlaceName, readConsentAnswer, readFriendText, readOrganiserText, readStart } from '../../src/people/reader.js';
import { readWhen, resolveWhen } from '../../src/people/time.js';

const tz = 'Africa/Nairobi';
const NOW = new Date('2026-12-03T06:00:00Z'); // Thursday 9:00 in Nairobi

const when = (text: string, occasion = 'dinner') => {
  const r = resolveWhen(readWhen(text, NOW, tz, occasion), NOW, tz);
  return r.ok ? r.at.toISOString() : r.reason;
};

describe('days and clock times (English, Swahili, Sheng)', () => {
  it.each([
    ['Friday at 8', '2026-12-04T17:00:00.000Z'],
    ['friday 8pm', '2026-12-04T17:00:00.000Z'],
    ['fri 8:30pm', '2026-12-04T17:30:00.000Z'],
    ['tomorrow 20:00', '2026-12-04T17:00:00.000Z'],
    ['Saturday at 7', '2026-12-05T16:00:00.000Z'],
    ['sat 7pm', '2026-12-05T16:00:00.000Z'],
    ['Sunday 11am', '2026-12-06T08:00:00.000Z'],
    ['tonight at 9', '2026-12-03T18:00:00.000Z'],
    ['5 Dec 6pm', '2026-12-05T15:00:00.000Z'],
    ['December 7 at 7pm', '2026-12-07T16:00:00.000Z'],
    ['day after tomorrow 8pm', '2026-12-05T17:00:00.000Z'],
    ['Ijumaa saa mbili usiku', '2026-12-04T17:00:00.000Z'],
    ['kesho saa moja jioni', '2026-12-04T16:00:00.000Z'],
    ['Jumamosi saa tatu usiku', '2026-12-05T18:00:00.000Z'],
    ['Jumamosi saa saba mchana', '2026-12-05T10:00:00.000Z'],
    ['kesho saa nne asubuhi', '2026-12-04T07:00:00.000Z'],
    ['Jumapili saa sita mchana', '2026-12-06T09:00:00.000Z'],
    ['Ijumaa saa mbili na nusu usiku', '2026-12-04T17:30:00.000Z'],
    ['Ijumaa saa moja kasoro robo jioni', '2026-12-04T15:45:00.000Z'],
    ['Ijumaa saa 8', '2026-12-04T17:00:00.000Z'],
    ['leo usiku saa tatu', '2026-12-03T18:00:00.000Z'],
    ['wikendi saa mbili', '2026-12-05T17:00:00.000Z'],
    ['kesho kutwa saa mbili usiku', '2026-12-05T17:00:00.000Z'],
  ])('%s', (text, iso) => {
    expect(when(text)).toBe(iso);
  });

  it('a clock time with no day is today if it is still 45 minutes away, otherwise tomorrow', () => {
    expect(when('at 8pm')).toBe('2026-12-03T17:00:00.000Z');
    expect(when('at 9:30am')).toBe('2026-12-04T06:30:00.000Z');
  });

  it('morning occasions read a bare hour as morning, lunch as midday, the rest as evening', () => {
    expect(when('Saturday at 9', 'breakfast')).toBe('2026-12-05T06:00:00.000Z');
    expect(when('Saturday at 1', 'lunch')).toBe('2026-12-05T10:00:00.000Z');
    expect(when('Saturday at 9', 'drinks')).toBe('2026-12-05T18:00:00.000Z');
  });

  it('days that have gone are refused, not moved forward', () => {
    expect(when('yesterday at 8pm')).toBe('past');
    expect(when('jana saa mbili usiku')).toBe('past');
    expect(when('today at 9am')).toBe('past');
  });

  it('a day with no time asks for the time; nothing at all asks for either', () => {
    const r = resolveWhen(readWhen('Friday', NOW, tz), NOW, tz);
    expect(r).toMatchObject({ ok: false, reason: 'needs_time' });
    expect(resolveWhen(readWhen('dinner please', NOW, tz), NOW, tz)).toMatchObject({ ok: false, reason: 'needs_day_or_time' });
  });

  it('numbers that are not times are left alone (party size, money)', () => {
    expect(readWhen('dinner for 6 people', NOW, tz).minutes).toBeUndefined();
    expect(readWhen('about 2000 a head', NOW, tz).minutes).toBeUndefined();
    expect(readWhen('kwa 5 watu', NOW, tz).minutes).toBeUndefined();
  });
});

describe('a message that starts a plan', () => {
  it.each([
    ["start our planning session for dinner Friday at 8, take everyone's suggestions", 'dinner', true],
    ["let's plan lunch tomorrow", 'lunch', false],
    ['can we plan drinks on Saturday', 'drinks', false],
    ['help me organise a party', 'party', false],
    ["we're planning nyama choma Sunday", 'nyama choma', false],
    ['tupange dinner Ijumaa', 'dinner', false],
    ['nisaidie kupanga chakula cha mchana kesho', 'lunch', false],
    ['anzisha mpango wa vinywaji, kila mtu apendekeze', 'drinks', true],
    ['tuplan kuchoma wikendi', 'nyama choma', false],
    ['tuseti hangout Jumamosi', 'hangout', false],
    ['tuweke plan ya brunch Jumapili', 'brunch', false],
  ])('%s', (text, occasion, take) => {
    const r = readStart(text, NOW, tz);
    expect(r.kind).toBe('start');
    if (r.kind === 'start') {
      expect(r.occasion).toBe(occasion);
      expect(r.takeSuggestions).toBe(take);
    }
  });

  it.each(['JOIN K7Q2XD', 'what time is it', 'where is the nearest bank', 'I am in', 'Saffron Yard', 'happy birthday', 'asante sana', 'my plan is to sleep', 'ok'])('does not start a plan: %s', (text) => {
    expect(readStart(text, NOW, tz).kind).toBe('none');
  });

  it('"let Tilly pick" and "chagua wewe" are read', () => {
    expect((readStart('plan dinner Friday, let Tilly pick', NOW, tz) as { letTillyPick: boolean }).letTillyPick).toBe(true);
    expect((readStart('tupange dinner Ijumaa, chagua wewe', NOW, tz) as { letTillyPick: boolean }).letTillyPick).toBe(true);
    expect((readStart('plan dinner Friday', NOW, tz) as { letTillyPick: boolean }).letTillyPick).toBe(false);
  });

  it('a very long message is not a plan start', () => {
    expect(readStart(`plan dinner ${'x '.repeat(300)}`, NOW, tz).kind).toBe('none');
  });
});

describe('typed answers to the notice', () => {
  it.each([
    ['yes', 'yes'], ['Yes!', 'yes'], ['ok', 'yes'], ['okay', 'yes'], ["yes let's plan", 'yes'], ['ndio', 'yes'], ['ndiyo', 'yes'], ['sawa', 'yes'], ['poa', 'yes'], ['sure', 'yes'],
    ['no', 'no'], ['No thanks', 'no'], ['hapana', 'no'], ['sitaki', 'no'], ['nah', 'no'],
  ])('%s is %s', (text, answer) => {
    expect(readConsentAnswer(text)).toBe(answer);
  });

  it.each(['yes but only if Brian comes', 'no wait', 'niko ndani', 'maybe', 'what is this', 'yes please send me offers', ''])('is not an answer: %s', (text) => {
    expect(readConsentAnswer(text)).toBeUndefined();
  });
});

describe('what a friend types', () => {
  it.each([
    ["I'm in", 'in'], ['count me in', 'in'], ['niko ndani', 'in'], ['nimo', 'in'], ['nitakuja', 'in'], ['tuko', 'in'],
    ["can't make it", 'out'], ['sorry cant make it', 'out'], ['siwezi kuja', 'out'], ['sitaweza', 'out'], ['nimeshindwa kuja', 'out'], ["I'm out", 'out'],
    ['running late', 'late'], ['nitachelewa', 'late'], ['nimechelewa kidogo', 'late'],
    ["who's coming", 'status'], ['nani wanakuja', 'status'], ['tuko wangapi', 'status'], ['how many', 'status'],
    ['hello', 'other'], ['thanks', 'other'], ['asante', 'other'], ['lol', 'other'], ['random sentence about nothing', 'other'], ['👍', 'other'],
  ])('%s is %s', (text, kind) => {
    expect(readFriendText(text).kind).toBe(kind);
  });

  it('a number is a pick from the list', () => {
    expect(readFriendText('2')).toEqual({ kind: 'number', n: 2 });
    expect(readFriendText('3.')).toEqual({ kind: 'number', n: 3 });
  });

  it.each([
    ['what about Mama Rocks', 'Mama Rocks'],
    ['twende Kilimani Bistro', 'Kilimani Bistro'],
    ['ongeza Mama Pima', 'Mama Pima'],
    ['add Cultiva', 'Cultiva'],
    ['try Talisman', 'Talisman'],
    ['that rooftop on Ngong Rd', 'Rooftop on Ngong Rd'],
    ['kwa Mama Rocks pale Westlands', 'Mama Rocks pale Westlands'],
    ["let's go to Java Karen", 'Java Karen'],
  ])('an idea: %s', (text, name) => {
    expect(readFriendText(text)).toEqual({ kind: 'idea', name: expect.stringContaining(name.split(' ')[0]!) });
  });

  it('a place name has no link, phone number or email, and keeps to plain letters', () => {
    expect(cleanPlaceName('Mama Rocks 0712 345 678')).toBe('Mama Rocks');
    expect(cleanPlaceName('Mama Rocks +254712345678 call now')).toBe('Mama Rocks Call Now');
    expect(cleanPlaceName('see https://evil.example/x Mama Rocks')).toBe('See Mama Rocks');
    expect(cleanPlaceName('mama@rocks.example Mama Rocks')).toBe('Mama Rocks');
    expect(cleanPlaceName('<b>Mama</b> {Rocks}')).toBe('b Mama b Rocks');
    expect(cleanPlaceName('Mama\nRocks‮')).toBe('Mama Rocks');
    expect(cleanPlaceName('x')).toBeUndefined();
    expect(cleanPlaceName('12345678901')).toBeUndefined();
    expect(cleanPlaceName('A'.repeat(80))!.length).toBeLessThanOrEqual(50);
  });
});

describe("what the organiser types", () => {
  const read = (t: string) => readOrganiserText(t, NOW, tz, 'dinner').kind;
  it.each([
    ['cancel', 'cancel'], ['cancel the plan', 'cancel'], ['ghairi', 'cancel'], ['futa mpango', 'cancel'], ['call it off', 'cancel'],
    ['lock now', 'lock_now'], ['lock it', 'lock_now'], ['close the vote', 'lock_now'], ['funga kura', 'lock_now'], ['maliza', 'lock_now'],
    ['book', 'book'], ['book it', 'book'], ['yes book', 'book'], ['weka booking tafadhali', 'book'], ['reserve a table', 'book'],
    ["we'll walk in", 'walk_in'], ['tutaenda tu', 'walk_in'], ['no booking needed', 'walk_in'], ['hatuhitaji booking', 'walk_in'],
    ['pick another', 'pick_another'], ['something else', 'pick_another'], ['chagua nyingine', 'pick_another'],
    ['let Tilly pick', 'tilly_pick'], ['chagua wewe', 'tilly_pick'],
    ['change time to 9pm', 'change_time'], ['move it to Saturday 7pm', 'change_time'], ['badilisha saa tatu usiku', 'change_time'],
    ["who's in", 'status'], ['add Mama Rocks', 'idea'],
  ])('%s is %s', (text, kind) => {
    expect(read(text)).toBe(kind);
  });

  it('"book" inside a longer sentence is not a Book command', () => {
    expect(read('I will book my own ticket to Mombasa')).not.toBe('book');
    expect(read('can you book')).toBe('other');
  });
});
