import { redact } from '../privacy/redact.js';

export type LogLevel = 'debug' | 'info' | 'warn' | 'error';

export interface LogEntry {
  level: LogLevel;
  event: string;
  at: string;
  data?: Record<string, unknown>;
}

export interface Logger {
  debug(event: string, data?: Record<string, unknown>): void;
  info(event: string, data?: Record<string, unknown>): void;
  warn(event: string, data?: Record<string, unknown>): void;
  error(event: string, data?: Record<string, unknown>): void;
}

/** Every value is passed through `redact` so phone numbers never reach the logs. */
function scrub(value: unknown): unknown {
  if (typeof value === 'string') return redact(value);
  if (Array.isArray(value)) return value.map(scrub);
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value)) out[k] = scrub(v);
    return out;
  }
  return value;
}

export class MemoryLogger implements Logger {
  readonly entries: LogEntry[] = [];
  constructor(private readonly sink?: (entry: LogEntry) => void) {}
  private push(level: LogLevel, event: string, data?: Record<string, unknown>) {
    const entry: LogEntry = { level, event, at: new Date().toISOString() };
    if (data) entry.data = scrub(data) as Record<string, unknown>;
    this.entries.push(entry);
    this.sink?.(entry);
  }
  debug(event: string, data?: Record<string, unknown>) { this.push('debug', event, data); }
  info(event: string, data?: Record<string, unknown>) { this.push('info', event, data); }
  warn(event: string, data?: Record<string, unknown>) { this.push('warn', event, data); }
  error(event: string, data?: Record<string, unknown>) { this.push('error', event, data); }
}

export function consoleLogger(minLevel: LogLevel = 'info'): Logger {
  const order: LogLevel[] = ['debug', 'info', 'warn', 'error'];
  return new MemoryLogger((e) => {
    if (order.indexOf(e.level) >= order.indexOf(minLevel)) process.stdout.write(JSON.stringify(e) + '\n');
  });
}

export const silentLogger: Logger = { debug() {}, info() {}, warn() {}, error() {} };
