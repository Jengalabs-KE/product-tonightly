/**
 * No invented places (doc 07, rule 4). Every option Tilly shows must trace back
 * to a tool result in this request: a database record, or a live find whose
 * source page or post was actually fetched and whose name appears in it.
 */

export class GroundingLedger {
  private recordIds = new Set<string>();
  private fetchedUrls = new Map<string, string>(); // url -> cleaned text

  addRecord(id: string): void {
    this.recordIds.add(id);
  }

  addFetched(url: string, cleanedText: string): void {
    this.fetchedUrls.set(url, cleanedText);
  }

  hasRecord(id: string): boolean {
    return this.recordIds.has(id);
  }

  /** A live find is grounded when its source was fetched and its name is in the cleaned text. */
  liveFindIsGrounded(name: string, sourceUrls: string[]): boolean {
    if (sourceUrls.length === 0) return false;
    const n = squash(name);
    return sourceUrls.every((u) => {
      const text = this.fetchedUrls.get(u);
      return text !== undefined && squash(text).includes(n);
    });
  }

  isGrounded(option: { refId: string; origin: 'database' | 'live'; title: string; sources: { url: string }[] }): boolean {
    if (option.origin === 'database') return this.hasRecord(option.refId);
    return this.liveFindIsGrounded(
      option.title,
      option.sources.map((s) => s.url),
    );
  }
}

function squash(s: string): string {
  return s.toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]/g, '');
}
