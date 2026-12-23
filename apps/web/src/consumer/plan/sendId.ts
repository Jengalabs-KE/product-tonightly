// The id a send goes with. The same words or plan sent again (the answer was lost) keep it, so the server
// makes nothing twice; anything changed gets a new one. Set the ref to null once it is answered.
export type SendRef = { current: { what: string; id: string } | null };

export function sendId(ref: SendRef, what: string): string {
  if (ref.current?.what !== what) ref.current = { what, id: crypto.randomUUID() };
  return ref.current.id;
}
