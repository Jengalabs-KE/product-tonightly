import type { GatewayConfig } from '../config.js';
import type { ListSection, OutboundMessage, ReplyButton } from '../send/messages.js';
import { fit } from '../send/messages.js';
import { TEMPLATES, type TemplateName } from '../templates/catalogue.js';
import { formatDay, formatTime } from '../util/clock.js';
import { countedParticipants } from './huddle.js';
import { encodePeopleTap } from './payload.js';
import type { MessageKind, Participant, Session } from './types.js';

/**
 * The words of Tilly in this flow: fixed copy, no model. Every message is built from the plan and a
 * few short facts; none repeats what a person typed (so a name or a number someone sent cannot be
 * echoed to others, except a place idea after it was cleaned in reader.ts).
 *
 * The consent message is the C-WAC v1 wording of docs/legal/07-consent-wording.md, word for word. If the
 * words change, the version changes (NOTICE_VERSION) and people are asked again.
 */
export const NOTICE_VERSION = 'c-wac-v1';

export interface View {
  session: Session;
  to: Participant;
  cfg: GatewayConfig;
  vars?: Record<string, string | number> | undefined;
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export function organiserName(s: Session): string {
  return s.participants[s.organiser]?.firstName ?? 'Your organiser';
}

function whenOf(s: Session, tz: string): string {
  if (!s.startsAt) return 'time to be set';
  const d = new Date(s.startsAt);
  return `${formatDay(d, tz)} ${formatTime(d, tz)}`;
}

export function mapLink(place: string): string {
  return `https://maps.google.com/?q=${encodeURIComponent(`${place} Nairobi`)}`;
}

export function joinLink(cfg: GatewayConfig, s: Session): string {
  return `https://wa.me/${cfg.displayNumber}?text=${encodeURIComponent(`JOIN ${s.code}`)}`;
}

export function planLink(cfg: GatewayConfig, s: Session): string {
  return `${cfg.planLinkBase.replace(/\/$/, '')}/${s.code}`;
}

const btn = (action: 'cy' | 'cn' | 'out' | 'back' | 'book' | 'walk' | 'other' | 'late' | 'tilly' | 'cancel' | 'menu', s: Session, title: string): ReplyButton => ({
  id: encodePeopleTap({ action, sessionId: s.id }),
  title,
});

function winnerOf(s: Session) {
  return s.options.find((o) => o.id === s.winnerId);
}

function optionRows(s: Session, skipId?: string) {
  return s.options
    .filter((o) => o.id !== skipId)
    .slice(0, 9)
    .map((o) => ({
      id: encodePeopleTap({ action: 'vote', sessionId: s.id, optionId: o.id }),
      title: fit(o.name, 24),
      description: fit([o.area, o.pricePerHead ? `${o.pricePerHead} a head` : undefined, o.source === 'tilly' ? "Tilly's pick" : o.source === 'friend' ? 'A friend' : undefined].filter(Boolean).join(' · ') || 'Idea', 72),
    }));
}

function voteList(s: Session, body: string, withOut: boolean): OutboundMessage {
  const rows = optionRows(s);
  const sections: ListSection[] = [{ rows: withOut ? [...rows, { id: encodePeopleTap({ action: 'out', sessionId: s.id }), title: "Can't make it", description: 'Take me out of this plan' }] : rows }];
  return { type: 'list', body: fit(body, 1000), buttonLabel: 'See spots', sections };
}

const REASON: Record<string, string> = {
  most_picks: 'won',
  organiser_pick: 'leads: it was a tie and your pick broke it',
  best_fit: 'leads: it was a tie, so I went with the best fit',
  first_nobody_picked: 'is first on the list: nobody has picked yet',
  tilly_pick: "is my pick (the best fit)",
  organiser_chose: 'is your pick',
};

export function render(kind: MessageKind, v: View): OutboundMessage {
  const { session: s, to, cfg } = v;
  const tz = cfg.timeZone;
  const org = organiserName(s);
  const occ = s.occasion;
  const when = whenOf(s, tz);
  const w = winnerOf(s);
  const n = countedParticipants(s.participants).length;
  const isOrg = to.role === 'organiser';
  const time = s.startsAt ? formatTime(new Date(s.startsAt), tz) : '';
  const cutoff = s.cutoffAt ? formatTime(new Date(s.cutoffAt), tz) : '';
  // The start is near when the vote closes: nobody is asked, the pick is locked then (plan/12 K2).
  const atClose = s.cutoffAt && s.lockAt === s.cutoffAt ? 'lock the pick straight away, because it starts soon after' : 'ask you to confirm';
  const vars = v.vars ?? {};

  switch (kind) {
    case 'consent': {
      const second = isOrg ? 'I can plan this with you here and with your friends who join.' : 'I can run this plan with you here: who\'s in, the time, ideas, the vote, booking and reminders.';
      const body =
        `Hi, I'm Tilly, Plansy's assistant. I'm an AI.\n${second}\n` +
        'To do that, Plansy keeps what you send me in this chat for 30 days, and the plan for 12 months. Anything private you tell me, like a budget, is never shown to the group.\n' +
        `Plansy is for people aged 13 and over. If you're under 18, use it with a parent's or guardian's permission. More: ${cfg.appLinkBase.replace(/\/$/, '')}/privacy\n` +
        'OK to go ahead?';
      return {
        type: 'buttons',
        header: fit(isOrg ? `Your ${occ} plan` : `${org}'s ${occ}${s.startsAt ? ` · ${when}` : ''}`, 60),
        body,
        buttons: [btn('cy', s, "Yes, let's plan"), btn('cn', s, 'No, use the link')],
      };
    }
    case 'consent_no':
      return {
        type: 'text',
        body: isOrg
          ? `No problem. I won't message you again. You can plan in the app: ${cfg.appLinkBase}`
          : `No problem. You can still vote here without chatting: ${planLink(cfg, s)}. I won't message you again.`,
      };
    case 'need_time': {
      const past = vars.problem === 'past';
      return { type: 'text', body: `${past ? 'That time has already gone. ' : ''}What day and time? For example: Friday 8pm.` };
    }
    case 'started': {
      const ideas = s.takeSuggestions ? `Friends can add ideas until ${s.ideasCloseAt ? formatTime(new Date(s.ideasCloseAt), tz) : cutoff}. ` : '';
      return {
        type: 'buttons',
        body:
          `${cap(occ)}, ${when}. I'll send you the next message to forward to your crew. ${ideas}I'll count the votes at ${cutoff} and ${atClose}.\n\n` +
          "You can type 'who's in', 'lock now', 'change time to 9pm' or 'cancel' any time.",
        buttons: s.letTillyPick || !s.options.length ? [btn('cancel', s, 'Cancel plan')] : [btn('tilly', s, 'Let Tilly pick'), btn('cancel', s, 'Cancel plan')],
      };
    }
    case 'share':
      return {
        type: 'text',
        body: `${cap(occ)}, ${when}. ${s.takeSuggestions ? 'Add your ideas and vote' : 'Vote'} with Plansy's AI assistant, Tilly, on WhatsApp: ${joinLink(cfg, s)}`,
      };
    case 'welcome': {
      if (s.status === 'deciding') {
        return { type: 'buttons', body: `The vote for ${org}'s ${occ} has closed. ${org} is choosing now. I'll message you when it's on.`, buttons: [btn('out', s, "Can't make it")] };
      }
      const ask = s.letTillyPick ? "Here's Tilly's pick. " : s.takeSuggestions ? 'Pick a spot below, or send me a place idea. ' : 'Pick a spot below. ';
      if (!s.options.length) return { type: 'buttons', body: `You're in for ${org}'s ${occ}, ${when}. ${s.takeSuggestions ? 'Send me a place idea. ' : ''}I'll message you when it's on.`, buttons: [btn('out', s, "Can't make it")] };
      return voteList(s, `You're in for ${org}'s ${occ}, ${when}. ${ask}I'll count at ${cutoff} and message you the result.`, true);
    }
    case 'vote':
      return voteList(s, `Ideas are in for ${org}'s ${occ}. Pick one by ${cutoff}.`, true);
    case 'ack': {
      const what = String(vars.what ?? '');
      switch (what) {
        case 'out':
          return { type: 'buttons', body: "No worries, you're out. Tap below if that changes.", buttons: [btn('back', s, "I'm back in")] };
        case 'back':
          return { type: 'text', body: "You're back in." };
        case 'vote':
          return { type: 'text', body: `Got it: ${String(vars.place)}.` };
        case 'idea':
          return { type: 'text', body: `Added ${String(vars.place)} to the list and counted it as your pick.` };
        case 'closed':
          return { type: 'text', body: "Voting has closed. I'll message you with the result." };
        case 'ideas_closed':
          return { type: 'text', body: 'Ideas have closed. You can still pick from the list.' };
        case 'ideas_off':
          return { type: 'text', body: `${org} chose the spots, so I can't add more. Pick from the list.` };
        case 'too_many_ideas':
          return { type: 'text', body: "That's enough ideas from you for this plan. Pick from the list." };
        case 'too_many_options':
          return { type: 'text', body: 'The list is full. Pick from it.' };
        case 'cancelled':
          return { type: 'text', body: "Cancelled. I've told everyone who was in." };
        case 'tilly_pick':
          return { type: 'text', body: `OK. I'll pick the best fit at the cutoff and ${atClose}.` };
        case 'not_ready':
          return { type: 'text', body: `I'll ask you to book once the vote closes at ${cutoff}. Type 'lock now' to close it early.` };
        case 'time_changed':
          return { type: 'text', body: `Time changed to ${when}. I'll count the votes at ${cutoff}.` };
        default:
          return { type: 'text', body: 'Done.' };
      }
    }
    case 'decide': {
      const lockAt = s.lockAt ? formatTime(new Date(s.lockAt), tz) : '';
      if (!w) return { type: 'buttons', body: "Nobody has named a place yet. Type 'add' and a place, or cancel.", buttons: [btn('cancel', s, 'Cancel plan')] };
      const pick = Object.values(s.participants).filter((p) => p.vote === w.id && p.consent === 'yes' && p.rsvp === 'in' && !p.stopped).length;
      const lead = vars.changed ? `Switched to ${w.name}.` : `${w.name} ${REASON[s.winnerReason ?? 'most_picks']}${s.winnerReason === 'most_picks' ? `: ${pick} of ${n}` : ''}.`;
      return {
        type: 'buttons',
        body: `${lead} ${n} in. Book a table for ${n} at ${time}? If I don't hear from you I'll lock it at ${lockAt} and tell everyone.`,
        buttons: [btn('book', s, 'Book'), btn('other', s, 'Pick another'), btn('walk', s, "We'll walk in")],
      };
    }
    case 'pick_another':
      return voteListPick(s);
    case 'handoff':
      return {
        type: 'text',
        body: vars.failed
          ? `I couldn't hand ${w?.name ?? 'the place'} to booking just now. Reply 'book' to try again.`
          : `I've passed ${w?.name ?? 'the place'}, ${when}, for ${n} to booking. You'll approve the request before anything goes to the venue. I've told everyone it's on.`,
      };
    case 'walk_in':
      return { type: 'text', body: `Got it: walking in at ${w?.name ?? 'the place'}, ${when}. I've told everyone it's on.` };
    case 'its_on': {
      const lead = vars.changed ? 'Change of plan: ' : vars.late ? "You're in. It's on: " : "It's on: ";
      const body = `${lead}${w?.name ?? 'the place'}, ${when}, ${n} going.\nMap: ${mapLink(w?.name ?? occ)}`;
      if (isOrg && !s.handoff) {
        return { type: 'buttons', body: `${body}\n${vars.soon ? "It starts soon, so I locked it straight away." : 'I locked it because the time passed.'} Book a table?`, buttons: [btn('book', s, 'Book'), btn('walk', s, "We'll walk in")] };
      }
      return { type: 'buttons', body, buttons: [btn('out', s, "Can't make it")] };
    }
    case 'reminder':
      return { type: 'buttons', body: `Reminder: ${w?.name ?? 'the plan'} at ${time}, ${formatDay(new Date(s.startsAt!), tz)}.\nDirections: ${mapLink(w?.name ?? occ)}`, buttons: [btn('late', s, 'Running late'), btn('out', s, "Can't make it")] };
    case 'cancelled':
      return { type: 'text', body: `${org}'s ${occ} plan was called off. Thanks for being in.` };
    case 'status': {
      if (!isOrg) return { type: 'text', body: `${n} in so far for ${org}'s ${occ}, ${when}.` };
      const picks = s.options.map((o) => `${o.name} ${Object.values(s.participants).filter((p) => p.vote === o.id && p.consent === 'yes' && p.rsvp === 'in' && !p.stopped).length}`).join(', ');
      const waiting = Object.values(s.participants).filter((p) => p.consent === 'pending' && !p.stopped).length;
      return { type: 'text', body: `${n} in${waiting ? `, ${waiting} yet to answer` : ''}. Picks: ${picks || 'none yet'}.` };
    }
    case 'ended':
      return { type: 'text', body: vars.reason === 'full' ? 'That plan is full. Ask the organiser to start another one.' : `That plan has ended. You can start your own any time: send me a message like "plan dinner Friday at 8".` };
    case 'help':
      return { type: 'text', body: `I can help with this plan: pick a spot, send a place idea, or say you can't make it. For anything else, open the app: ${cfg.appLinkBase} Reply STOP to stop messages.` };
  }
}

function voteListPick(s: Session): OutboundMessage {
  const rows = s.options
    .filter((o) => o.id !== s.winnerId)
    .slice(0, 10)
    .map((o) => ({
      id: encodePeopleTap({ action: 'pick', sessionId: s.id, optionId: o.id }),
      title: fit(o.name, 24),
      description: fit([o.area, o.pricePerHead ? `${o.pricePerHead} a head` : undefined].filter(Boolean).join(' · ') || 'Idea', 72),
    }));
  if (!rows.length) return { type: 'text', body: "There is no other spot on the list. Type 'add' and a place name to add one." };
  return { type: 'list', body: 'Which one instead?', buttonLabel: 'See spots', sections: [{ rows }] };
}

/**
 * The approved template to use when the person's 24-hour window is closed. Only messages the plan
 * cannot do without go this way: "It's on", the reminder and the vote. Everything else waits for the person to write.
 */
export function templateFor(kind: MessageKind, v: View): { name: TemplateName; vars: string[]; buttonPayloads: string[] } | undefined {
  const { session: s, cfg } = v;
  const tz = cfg.timeZone;
  const w = winnerOf(s);
  const out = encodePeopleTap({ action: 'out', sessionId: s.id });
  if (kind === 'its_on' && w && s.startsAt) {
    const d = new Date(s.startsAt);
    return { name: 'its_on', vars: [w.name, formatDay(d, tz), formatTime(d, tz)], buttonPayloads: [out] };
  }
  if (kind === 'reminder' && w && s.startsAt) {
    const d = new Date(s.startsAt);
    return { name: 'plan_reminder', vars: [w.name, formatTime(d, tz), formatDay(d, tz), mapLink(w.name)], buttonPayloads: [encodePeopleTap({ action: 'late', sessionId: s.id }), out] };
  }
  // The organiser's decision needs a template of its own (Book, Pick another, We'll walk in). It is proposed in
  // people/README.md as `plan_decision`; until it is in the catalogue and approved, the prompt goes only inside the 24-hour window.
  if (kind === 'decide' && w && s.startsAt && 'plan_decision' in TEMPLATES) {
    const picks = Object.values(s.participants).filter((p) => p.vote === w.id && p.consent === 'yes' && p.rsvp === 'in').length;
    return {
      name: 'plan_decision' as TemplateName,
      vars: [cap(s.occasion), w.name, String(picks), String(countedParticipants(s.participants).length), s.lockAt ? formatTime(new Date(s.lockAt), tz) : ''],
      buttonPayloads: [encodePeopleTap({ action: 'book', sessionId: s.id }), encodePeopleTap({ action: 'other', sessionId: s.id }), encodePeopleTap({ action: 'walk', sessionId: s.id })],
    };
  }
  if (kind === 'vote' && s.cutoffAt) {
    const voted = Object.values(s.participants).filter((p) => p.vote && p.consent === 'yes' && p.rsvp === 'in').length;
    const inN = countedParticipants(s.participants).length;
    return { name: 'vote_reminder', vars: [String(voted), String(inN), cap(s.occasion), formatTime(new Date(s.cutoffAt), tz)], buttonPayloads: [encodePeopleTap({ action: 'menu', sessionId: s.id }), out] };
  }
  return undefined;
}
