import { describe, expect, it } from 'vitest';
import { classify, classifyText } from '../src/flows/scope-guard.js';
import { decodePayload, encodePayload, type Payload } from '../src/flows/payloads.js';

describe('scope guard', () => {
  it.each([
    ['STOP', 'stop'],
    ['stop.', 'stop'],
    ['Unsubscribe', 'stop'],
    ['acha', 'stop'],
    ['START', 'start'],
    ['hi', 'help'],
    ['Habari', 'help'],
    ['help', 'help'],
    ['JOIN K7Q2XD', 'join'],
    ['join k7q2xd please', 'join'],
    ["Can't make it tonight sorry", 'cant_make_it'],
    ['sitaweza leo', 'cant_make_it'],
    ['running late, 10 min', 'running_late'],
    ['maybe', 'vote_word'],
    ['vote', 'vote_word'],
    ['any rooftop bars open tonight?', 'find'],
    ['brunch spots in Kilimani', 'find'],
    ['nyama choma for 8 people', 'find'],
    ['who won the match last night', 'off_topic'],
    ['can you write my CV for a banking job', 'off_topic'],
    ['what is the capital of Peru', 'off_topic'],
    ['solve 2x+3=7', 'off_topic'],
    ['tell me a joke', 'off_topic'],
  ])('"%s" is %s', (text, kind) => {
    expect(classifyText(text).kind).toBe(kind);
  });
  it.each(['join tcplzj', 'Join: tcplzj', 'join code tcplzj please.'])('"%s" joins with the code in capitals', (text) => {
    expect(classifyText(text)).toEqual({ kind: 'join', code: 'TCPLZJ' });
  });
  it.each(['join dinner', 'join please', 'join brunch', 'can i join supper', 'join the crew', 'join plansy', 'join Sunday', 'join events', 'join tables', 'join member', 'join myself', 'join always', 'join baadae', 'join nakuru'])('"%s" is not a code', (text) => {
    expect(classifyText(text).kind).not.toBe('join');
  });
  it('reads the plan code from a pasted link', () => {
    expect(classifyText('https://plansy.example/p/K7Q2XD')).toEqual({ kind: 'join', code: 'K7Q2XD' });
  });
  it('"stop" inside a sentence is not an opt-out', () => {
    expect(classifyText("don't stop the music, any clubs tonight?").kind).toBe('find');
  });
  it('a tap with a known payload is a tap; an unknown one is stale', () => {
    expect(classify({ type: 'button', id: 'v1:vote:p1:x1:in', title: 'In' })).toEqual({ kind: 'tap', payload: { action: 'vote', planId: 'p1', pitchId: 'x1', vote: 'in' } });
    expect(classify({ type: 'button', id: 'v0:whatever', title: 'x' }).kind).toBe('stale_tap');
  });
  it('photos are posters; other files and media are not', () => {
    expect(classify({ type: 'image', mediaId: '1', mimeType: 'image/jpeg' }).kind).toBe('poster');
    expect(classify({ type: 'document', mediaId: '1', mimeType: 'image/png' }).kind).toBe('poster');
    expect(classify({ type: 'document', mediaId: '1', mimeType: 'application/pdf' }).kind).toBe('not_a_photo');
    expect(classify({ type: 'other', waType: 'audio' }).kind).toBe('unsupported');
  });
});

describe('payload ids', () => {
  const cases: Payload[] = [
    { action: 'join', planId: 'plan_1' },
    { action: 'out', planId: 'plan_1' },
    { action: 'back', planId: 'plan_1' },
    { action: 'votemenu', planId: 'plan_1' },
    { action: 'pick', planId: 'plan_1', pitchId: 'p-2' },
    { action: 'vote', planId: 'plan_1', pitchId: 'p-2', vote: 'maybe' },
    { action: 'late', planId: 'plan_1' },
    { action: 'bk', bookingId: 'bk_1', answer: 'alt' },
    { action: 'ctr', bookingId: 'bk_1', answer: 'accept' },
    { action: 'poster', answer: 'yes' },
    { action: 'stop' },
  ];
  it.each(cases.map((c) => [c.action, c] as const))('round-trips %s', (_, c) => {
    const id = encodePayload(c);
    expect(id.length).toBeLessThanOrEqual(256);
    expect(decodePayload(id)).toEqual(c);
  });
  it('rejects tampered or malformed ids', () => {
    for (const bad of ['v1:vote:p1:x1:love', 'v1:join:../../etc', 'v1:bk:b1:maybe', 'v2:join:p1', 'v1:join', 'v1:join:p1:extra', '']) {
      expect(decodePayload(bad)).toBeNull();
    }
  });
});
