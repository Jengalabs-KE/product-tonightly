/** Which page a collection button opens once its action is done. Null: stay and refresh. */
export function pageAfter(result: unknown, to: { goTo?: string; offlineTo?: string }): string | null {
  const offline = (result as { unpublished?: unknown } | null | undefined)?.unpublished === true;
  return (offline ? to.offlineTo : undefined) ?? to.goTo ?? null;
}
