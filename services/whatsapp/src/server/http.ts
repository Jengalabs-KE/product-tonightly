import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import { timingSafeEqual } from 'node:crypto';
import type { Gateway } from '../gateway.js';
import { RefusedError } from '../flows/venue.js';

/**
 * HTTP edge:
 *   GET  /healthz             liveness
 *   GET  /webhook             Meta's subscription check
 *   POST /webhook             Meta's webhook deliveries (raw body, signature checked)
 *   POST /internal/commands   commands from the agents service, Huddle engine and app
 *                             (Bearer INTERNAL_API_TOKEN; keep this route off the public internet)
 */
const MAX_BODY = 1024 * 1024;

export type Command =
  | { command: 'registerVenueOptIn'; args: Parameters<Gateway['registerVenueOptIn']>[0] }
  | { command: 'registerContact'; args: Parameters<Gateway['registerContact']>[0] }
  | { command: 'recordConsent'; args: Parameters<Gateway['recordConsent']>[0] }
  | { command: 'addToPlan'; args: { planId: string; memberRef: string; planEnd: string } }
  | { command: 'sendPlanInvite'; args: { planId: string; memberRef: string } }
  | { command: 'sendVoteReminders'; args: { planId: string; requestId?: string } }
  | { command: 'notifyItsOn'; args: { planId: string; slot: string } }
  | { command: 'sendPlanReminder'; args: { planId: string; placeName: string; slot: string; directionsLink: string } }
  | { command: 'requestBooking'; args: Record<string, unknown> }
  | { command: 'counterDecision'; args: { bookingId: string; memberRef: string; answer: 'accept' | 'decline'; offered: string } }
  | { command: 'sendSquareUp'; args: Parameters<Gateway['sendSquareUp']>[0] }
  | { command: 'sendTakePrompt'; args: Parameters<Gateway['sendTakePrompt']>[0] }
  | { command: 'forgetPerson'; args: { memberRef: string } }
  | { command: 'costReport'; args?: Record<string, never> };

const DATE_FIELDS = ['slot', 'windowStart', 'windowEnd', 'approvedAt'];

export async function runCommand(gw: Gateway, c: Command): Promise<unknown> {
  switch (c.command) {
    case 'registerVenueOptIn':
      return gw.registerVenueOptIn(c.args);
    case 'registerContact':
      return gw.registerContact(c.args);
    case 'recordConsent':
      return { ok: gw.recordConsent(c.args) };
    case 'addToPlan':
      return { ok: gw.addToPlan(c.args.planId, c.args.memberRef, date(c.args.planEnd)) };
    case 'sendPlanInvite':
      return gw.sendPlanInvite(c.args.planId, c.args.memberRef);
    case 'sendVoteReminders':
      return gw.sendVoteReminders(c.args.planId, c.args.requestId);
    case 'notifyItsOn':
      return gw.notifyItsOn(c.args.planId, date(c.args.slot));
    case 'sendPlanReminder':
      return gw.sendPlanReminder(c.args.planId, c.args.placeName, date(c.args.slot), c.args.directionsLink);
    case 'requestBooking': {
      const a: Record<string, unknown> = { ...c.args };
      for (const f of DATE_FIELDS) if (typeof a[f] === 'string') a[f] = date(a[f] as string);
      return gw.requestBooking(a as unknown as Parameters<Gateway['requestBooking']>[0]);
    }
    case 'counterDecision':
      return { result: await gw.counterDecision({ ...c.args, offered: date(c.args.offered) }) };
    case 'sendSquareUp':
      return gw.sendSquareUp(c.args);
    case 'sendTakePrompt':
      return gw.sendTakePrompt(c.args);
    case 'forgetPerson':
      return { ok: await gw.forgetPerson(c.args.memberRef) };
    case 'costReport':
      return gw.costReport();
    default:
      throw new BadRequest(`unknown command`);
  }
}

class BadRequest extends Error {}

function date(s: string): Date {
  const d = new Date(s);
  if (Number.isNaN(d.getTime())) throw new BadRequest(`bad date "${s}"`);
  return d;
}

function readBody(req: IncomingMessage): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let size = 0;
    req.on('data', (c: Buffer) => {
      size += c.length;
      if (size > MAX_BODY) {
        reject(new BadRequest('body too large'));
        req.destroy();
        return;
      }
      chunks.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

function send(res: ServerResponse, status: number, body: unknown, type = 'application/json'): void {
  res.writeHead(status, { 'content-type': type });
  res.end(type === 'application/json' ? JSON.stringify(body) : String(body));
}

function bearerOk(header: string | undefined, token: string): boolean {
  const want = Buffer.from(`Bearer ${token}`);
  const got = Buffer.from(header ?? '');
  return got.length === want.length && timingSafeEqual(got, want);
}

export function createHttpServer(gw: Gateway): Server {
  return createServer(async (req, res) => {
    try {
      const url = new URL(req.url ?? '/', 'http://localhost');
      if (req.method === 'GET' && url.pathname === '/healthz') return send(res, 200, { ok: true });
      if (url.pathname === '/webhook' && req.method === 'GET') {
        const r = gw.handleVerify(url.searchParams);
        return send(res, r.status, r.body, 'text/plain');
      }
      if (url.pathname === '/webhook' && req.method === 'POST') {
        const raw = await readBody(req);
        const sig = req.headers['x-hub-signature-256'];
        const r = await gw.handleWebhook(raw, Array.isArray(sig) ? sig[0] : sig);
        return send(res, r.status, { handled: r.handled, duplicates: r.duplicates, ignored: r.ignored });
      }
      if (url.pathname === '/internal/commands' && req.method === 'POST') {
        if (!bearerOk(req.headers.authorization, gw.cfg.internalApiToken)) return send(res, 401, { error: 'unauthorised' });
        const body = JSON.parse((await readBody(req)).toString()) as Command;
        return send(res, 200, { ok: true, result: await runCommand(gw, body) });
      }
      return send(res, 404, { error: 'not found' });
    } catch (e) {
      if (e instanceof BadRequest || e instanceof SyntaxError) return send(res, 400, { error: e.message });
      if (e instanceof RefusedError) return send(res, 409, { error: e.message });
      gw.ctx.logger.error('http.error', { error: (e as Error).message });
      return send(res, 500, { error: 'internal error' });
    }
  });
}
