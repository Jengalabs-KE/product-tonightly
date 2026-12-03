/**
 * Ids on the buttons and list rows of this flow: "v1:pp:<action>:<session>[:<option>]". WhatsApp sends them
 * back unchanged. They are never trusted alone: the service checks that the session exists, that the
 * person is in it, and that organiser actions come from the organiser.
 */
export type PeopleTap =
  | { action: 'cy' | 'cn' | 'out' | 'back' | 'menu' | 'book' | 'walk' | 'other' | 'late' | 'lock' | 'tilly' | 'cancel'; sessionId: string }
  | { action: 'vote' | 'pick'; sessionId: string; optionId: string };

const ID = /^[A-Za-z0-9_-]{1,64}$/;
const PLAIN = new Set(['cy', 'cn', 'out', 'back', 'menu', 'book', 'walk', 'other', 'late', 'lock', 'tilly', 'cancel']);

export const PEOPLE_PREFIX = 'v1:pp:';

export function isPeopleTap(id: string): boolean {
  return id.startsWith(PEOPLE_PREFIX);
}

export function encodePeopleTap(t: PeopleTap): string {
  return 'optionId' in t ? `${PEOPLE_PREFIX}${t.action}:${t.sessionId}:${t.optionId}` : `${PEOPLE_PREFIX}${t.action}:${t.sessionId}`;
}

export function decodePeopleTap(id: string): PeopleTap | null {
  if (!id.startsWith(PEOPLE_PREFIX)) return null;
  const parts = id.slice(PEOPLE_PREFIX.length).split(':');
  const [action, sessionId, optionId] = parts;
  if (!action || !sessionId || !ID.test(sessionId)) return null;
  if (PLAIN.has(action)) return parts.length === 2 ? ({ action, sessionId } as PeopleTap) : null;
  if ((action === 'vote' || action === 'pick') && parts.length === 3 && optionId && ID.test(optionId)) return { action, sessionId, optionId };
  return null;
}
