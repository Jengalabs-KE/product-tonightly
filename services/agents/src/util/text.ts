/** Small text helpers shared by the agents. */

export function normalise(s: string): string {
  return s
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9&\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function formatKes(n: number): string {
  return `KES ${Math.round(n).toLocaleString('en-US')}`;
}

export function joinList(items: string[]): string {
  if (items.length <= 1) return items.join('');
  return `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`;
}

export function roundUsd(n: number): number {
  return Math.round(n * 1_000_000) / 1_000_000;
}
