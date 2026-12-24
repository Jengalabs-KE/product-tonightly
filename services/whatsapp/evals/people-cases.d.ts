/**
 * Scripted chats for the free 1:1 plan flow (plan/13 V8, WG2): English, Swahili and Sheng. Each chat is a
 * list of turns by an organiser and up to three friends, and the step it must reach. They run on the
 * simulator through the real gateway (evals/people-run.ts), scored by rules: the step, the time, the
 * place, the head count, plus checks that hold for every chat (the message cap, nothing before JOIN,
 * nothing after STOP, nothing to a venue).
 *
 * Every name, place and number is made up. "Now" is Thursday 3 Dec 2026, 9:00 in Nairobi.
 * Times are UTC; Nairobi is UTC+3 (Friday 8pm = 17:00Z).
 */
export type Who = 'org' | 'f1' | 'f2' | 'f3';
export type Lang = 'en' | 'sw' | 'sheng';
export type TapSpec = 'yes' | 'no' | 'out' | 'back' | 'book' | 'walk' | 'other' | 'lock' | 'late' | {
    vote: string;
} | {
    pick: string;
};
export type Turn = {
    who: Who;
    say: string;
} | {
    who: Who;
    join: true;
} | {
    who: Who;
    tap: TapSpec;
}
/** Move the clock to this UTC instant and run the timers. */
 | {
    at: string;
};
export type Step = 'none' | 'consent_pending' | 'declined' | 'asked_time' | 'collecting' | 'deciding' | 'on' | 'handed_off' | 'walk_in' | 'cancelled';
export interface Expect {
    step: Step;
    occasion?: string;
    startsAt?: string;
    takeSuggestions?: boolean;
    letTillyPick?: boolean;
    /** Counted as in (said yes to the notice and not out). */
    in?: number;
    out?: number;
    winner?: string;
    winnerReason?: string;
    /** An option with this name is on the list. */
    hasOption?: string;
    handoffs?: number;
}
export interface ChatCase {
    id: string;
    lang: Lang;
    about: string;
    turns: Turn[];
    expect: Expect;
}
export declare const PEOPLE_CASES: ChatCase[];
